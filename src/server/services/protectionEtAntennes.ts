import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { distance, type Point } from "@/src/core/rules/geometry";
import { paradeRetourneLeCoup, reactionLibreCeRound } from "@/src/core/rules/opportunite";
import {
  amulettesPortees,
  antennesReflexesDe,
  marqueDeProtection,
  protectionDe,
  protectionTenue,
} from "@/src/core/rules/declencheursDeMonstre";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import { depenserReaction, peutReagir, usageDe } from "@/src/server/services/reactionDuParticipant";
import { antennesSurLePj } from "@/src/server/services/rouilleSolo";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-184 — deux réactions de monstre au coup du personnage qui touche, en solo :
 * la Protection du gardien protecteur (+5 à la CA du porteur de son amulette) et
 * les Antennes réflexes de l'oxydeur (la rouille sur l'arme qui l'a frappé).
 */

const etatsDe = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);
const placeDe = (l: CombatParticipantRow): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
const ligneVisee = (lignes: readonly CombatParticipantRow[], targetId: string) =>
  targetId.startsWith("participant:") ? lignes.find((p) => p.id === targetId.slice("participant:".length)) : lignes.find((p) => p.entity_id !== null && `entity:${p.entity_id}` === targetId);

/**
 * Protection : le coup du personnage touche le porteur de l'amulette (marque `amulette:<gardien>`, posée à l'entrée en
 * combat) à portée du gardien ; le gardien, libre de réagir, lui donne +5 à la CA jusqu'au début de son prochain tour
 * (marque `protege_par:`). Comme la Parade, le moteur ne la joue que si elle fait rater ce coup. Une Protection déjà
 * tenue compte d'office. `null` : rien ne change.
 *
 * Coût : seulement quand une attaque du personnage touche, en combat ; la scène, le combat, ses lignes ; la fiche du
 * gardien quand la cible porte une amulette ; deux écritures si la Protection joue.
 */
export async function protectionDuGardien(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; targetId: string; total: number; naturel: number; critRange: number; ca: number }
): Promise<{ fait: string; ca: number } | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return null;
  const [combat, lignes] = await Promise.all([getCombatById(supabase, scene.activeCombatId), listCombatParticipants(supabase, scene.activeCombatId)]);
  if (!combat || combat.status !== "running") return null;
  const porteur = ligneVisee(lignes, params.targetId);
  if (!porteur) return null;
  const etats = etatsDe(porteur);
  const coup = { total: params.total, naturel: params.naturel, critRange: params.critRange, ca: params.ca };
  const tenue = protectionTenue(etats);
  if (tenue) {
    if (!paradeRetourneLeCoup({ ...coup, bonus: tenue.bonus })) return null;
    const gardien = lignes.find((l) => l.id === tenue.gardienId);
    return { fait: `La Protection ${gardien ? `de ${gardien.label} ` : ""}tient encore sur ${porteur.label} (+${tenue.bonus} à la CA, ${params.ca + tenue.bonus}) : le coup est arrêté.`, ca: params.ca + tenue.bonus };
  }
  const gardiens = amulettesPortees(etats).flatMap((id) => lignes.filter((l) => l.id === id && l.entity_id !== null && (l.hp_current ?? 0) > 0));
  if (gardiens.length === 0) return null;
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
  const fiches = await listBlocksByTypeForEntities(supabase, [...new Set(gardiens.map((g) => g.entity_id!))], "statblock");
  const zoneDe = (l: CombatParticipantRow) => scene.present?.find((x) => x.entityId === l.entity_id)?.zone ?? null;
  for (const gardien of gardiens) {
    const fiche = zStatblockBlockData.safeParse(fiches.find((b) => b.entity_id === gardien.entity_id)?.data);
    const profil = fiche.success ? protectionDe(fiche.data.reactions) : null;
    if (!profil || !peutReagir(gardien, scene, definitions) || !reactionLibreCeRound(usageDe(gardien), combat.round)) continue;
    const ici = placeDe(gardien);
    const la = placeDe(porteur);
    // Sans plan : le porteur dans la même zone que lui.
    const aPortee = ici && la ? distance(ici, la) <= profil.metres + 0.01 : zoneDe(gardien) !== null && zoneDe(gardien) === zoneDe(porteur);
    if (!aPortee || !paradeRetourneLeCoup({ ...coup, bonus: profil.bonus })) continue;
    await depenserReaction(supabase, gardien, combat, params.callerId);
    await updateCombatParticipant(supabase, porteur.id, { conditions: [...etats, marqueDeProtection(gardien.id, profil.bonus)] });
    const ca = params.ca + profil.bonus;
    return { fait: `${gardien.label} réagit (${profil.nom}) : ${porteur.label} gagne +${profil.bonus} à la CA (${ca}) jusqu'au prochain tour du gardien ; le coup est arrêté.`, ca };
  }
  return null;
}

/**
 * Antennes réflexes : le coup du personnage touche l'oxydeur ; libre de réagir, et le personnage à son contact (1,5 m
 * sur le plan ; sans plan, une attaque au corps à corps), il utilise ses Antennes, sur l'arme qui l'a frappé si elle
 * est de métal, sinon sur l'armure. Le coup porte quand même. `null` : il ne réagit pas.
 *
 * Coût : seulement quand une attaque du personnage touche, en combat ; la scène, le combat, ses lignes, la fiche de la
 * cible ; puis comme `antennesSurLePj`, et une écriture de la réaction.
 */
export async function antennesReflexes(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    locale: Locale;
    targetId: string;
    pcEntityId: string;
    rulesetId: string | null;
    itemId: string | null;
    saveMod: number;
    corpsACorps: boolean;
  }
): Promise<string | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return null;
  const [combat, lignes] = await Promise.all([getCombatById(supabase, scene.activeCombatId), listCombatParticipants(supabase, scene.activeCombatId)]);
  if (!combat || combat.status !== "running") return null;
  const oxydeur = ligneVisee(lignes, params.targetId);
  const pj = lignes.find((l) => l.entity_id === params.pcEntityId);
  if (!oxydeur?.entity_id || !pj) return null;
  const bloc = (await listBlocksByTypeForEntities(supabase, [oxydeur.entity_id], "statblock"))[0];
  const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  const reflexe = fiche?.success ? antennesReflexesDe(fiche.data.reactions, fiche.data.actions) : null;
  if (!reflexe) return null;
  const ici = placeDe(oxydeur);
  const la = placeDe(pj);
  const auContact = ici && la ? distance(ici, la) <= 1.5 + 0.01 : params.corpsACorps;
  if (!auContact) return null;
  if (!peutReagir(oxydeur, scene, await definitionsDEtatsDeLaCampagne(supabase, params.campaignId)) || !reactionLibreCeRound(usageDe(oxydeur), combat.round)) return null;
  const r = await antennesSurLePj(supabase, {
    entityId: params.pcEntityId,
    campaignId: params.campaignId,
    ligneId: pj.id,
    rulesetId: params.rulesetId,
    locale: params.locale,
    callerId: params.callerId,
    qui: `${oxydeur.label} réagit (${reflexe.nom})`,
    nom: reflexe.antennes.nom,
    dd: reflexe.antennes.dd,
    saveMod: params.saveMod,
    prefere: params.itemId,
  });
  // Rien de métal à ronger : il garde sa réaction.
  if (!r) return null;
  await depenserReaction(supabase, oxydeur, combat, params.callerId);
  return r.phrase;
}
