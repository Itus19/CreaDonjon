import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { rouille } from "@/src/core/butin/objetAssemble";
import type { Database } from "@/src/types/database";
import { objetDeMetal } from "@/src/core/rules/metal";
import { corrosionApres, objetVisParLesAntennes, type ObjetRongeable } from "@/src/core/rules/declencheursDeMonstre";
import { resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { serverRng } from "@/src/server/services/rng";
import { updateCombatParticipant } from "@/src/server/repos/combats";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { loadInventory, writeInventory, type LoadedInventory } from "@/src/server/services/sacEcriture";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-184 — les Antennes de l'oxydeur sur le sac du personnage : l'objet de métal non magique qu'il porte (armure) ou
 * tient (arme), visé ; la rouille s'écrit sur la ligne du sac (`corrosion`), un fait de jeu que la fiche relit
 * (`characterActions.ts`) ; l'objet détruit quitte le sac.
 *
 * Coût : une lecture du sac et des noms de ses règles ; une écriture du sac quand la sauvegarde est ratée.
 */
export async function objetsRongeablesDe(supabase: TypedClient, entityId: string, rulesetId: string | null, locale: Locale): Promise<{ sac: LoadedInventory; objets: ObjetRongeable[] } | null> {
  const sac = await loadInventory(supabase, entityId);
  if (!sac) return null;
  // Portés ou tenus (équipés) ; un objet magique (fiche posée, `magic`) n'est pas visé, ni ce qui n'est pas de métal, ni (V4-401) une matière qui ne rouille pas.
  const lignes = sac.data.items.flatMap((i) => {
    if (i.equipped !== true || i.magic || !rouille(i) || !("ref" in i) || i.ref.kind !== "rule") return [];
    const metal = objetDeMetal(i.ref.key);
    return metal ? [{ i, key: i.ref.key, metal }] : [];
  });
  if (lignes.length === 0) return { sac, objets: [] };
  const noms = rulesetId ? await resolveRuleNames(supabase, rulesetId, locale, lignes.map((l) => l.key)) : new Map<string, string>();
  return {
    sac,
    objets: lignes.map(({ i, key, metal }) => ({
      id: i.id,
      label: noms.get(key) ?? key,
      genre: metal.genre,
      ...(metal.genre === "armure" ? { base: metal.base } : {}),
      corrosion: i.corrosion ?? 0,
    })),
  };
}

/**
 * La rouille d'un objet ratée à la sauvegarde : −1 de plus, ou l'objet détruit (retiré du sac). Rend la phrase du
 * journal, ou `null` si le sac a changé entre-temps (conflit de version : rien n'est écrit).
 */
export async function rongerLObjet(supabase: TypedClient, p: { sac: LoadedInventory; objet: ObjetRongeable; callerId: string }): Promise<{ phrase: string; detruit: boolean } | null> {
  const apres = corrosionApres(p.objet);
  const items = apres.detruit ? p.sac.data.items.filter((i) => i.id !== p.objet.id) : p.sac.data.items.map((i) => (i.id === p.objet.id ? { ...i, corrosion: apres.corrosion } : i));
  const ecrit = await writeInventory(supabase, p.sac, { ...p.sac.data, items }, p.callerId);
  if ("error" in ecrit) {
    console.error("Rouille de l'objet non écrite", p.objet.id, ecrit.error);
    return null;
  }
  p.sac.version = ecrit.block.version;
  p.sac.data = ecrit.block.data;
  if (apres.detruit) return { phrase: `${p.objet.label} tombe en rouille : détruite.`, detruit: true };
  return { phrase: `${p.objet.label} rouille (${p.objet.genre === "armure" ? `−${apres.corrosion} à la CA qu'elle offre` : `−${apres.corrosion} aux jets d'attaque`}).`, detruit: false };
}

/**
 * Les Antennes sur le personnage, une fois : l'objet visé (`objetVisParLesAntennes`), sa sauvegarde (d20 du serveur,
 * le modificateur et l'issue selon ses états donnés par l'appelant), et la rouille sur une sauvegarde ratée. Quand son
 * armure rouille, la CA de sa ligne de combat est relue sur sa fiche. `null` : rien de métal à viser.
 *
 * Coût : une lecture du sac ; sur un échec, une écriture du sac, et pour une armure une relecture de la fiche et une
 * écriture de la ligne.
 */
export async function antennesSurLePj(
  supabase: TypedClient,
  p: {
    entityId: string;
    campaignId: string;
    ligneId: string;
    rulesetId: string | null;
    locale: Locale;
    callerId: string;
    qui: string;
    nom: string;
    dd: number;
    saveMod: number;
    issue?: "fail" | "advantage" | "disadvantage" | "normal" | null;
    prefere?: string | null;
  }
): Promise<{ phrase: string; ac?: number } | null> {
  const sacLu = await objetsRongeablesDe(supabase, p.entityId, p.rulesetId, p.locale);
  const objet = sacLu ? objetVisParLesAntennes(sacLu.objets, p.prefere) : null;
  if (!sacLu || !objet) return null;
  const jet = resoudreJetPnj(p.saveMod, p.dd, serverRng, p.issue ?? null);
  const lu = jet.automatique ? "ratée d'office" : `${jet.reussi ? "réussie" : "ratée"} (${jet.total}, dé : ${jet.naturel}, contre DD ${p.dd})`;
  const debut = `${p.qui} : ${p.nom} sur ${objet.label}, sauvegarde de Dextérité ${lu}`;
  if (jet.reussi) return { phrase: `${debut}.` };
  const rouille = await rongerLObjet(supabase, { sac: sacLu.sac, objet, callerId: p.callerId });
  if (!rouille) return { phrase: `${debut}.` };
  if (objet.genre !== "armure") return { phrase: `${debut} : ${rouille.phrase}` };
  const fiche = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  const ac = fiche?.sheet.ac.value;
  if (ac !== undefined) await updateCombatParticipant(supabase, p.ligneId, { ac });
  return { phrase: `${debut} : ${rouille.phrase}${ac !== undefined ? ` CA ${ac}.` : ""}`, ...(ac !== undefined ? { ac } : {}) };
}
