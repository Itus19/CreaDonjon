import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { SeededRng } from "@/src/core/dice/rng";
import type { ParagrapheDescription } from "@/src/core/entities/descriptionPersonnage";
import { idDeNaissance, personneChoisie, type Berceau, type NaissanceChoisie } from "@/src/core/rules/naissanceChoisie";
import type { JeuDeNaissance } from "@/src/core/rules/naitre";
import { zSpellcastingBlockData, type SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { sortsEnseignes, type SortDuMonde } from "@/src/core/worldgen/sortsDeLaVille";
import { terreDeNaissance, TOUTE_LA_MEMOIRE, type TerreDeNaissance } from "@/src/core/worldgen/terreDeNaissance";
import { listBlocksByTypeForEntities, listSettlementNames } from "@/src/server/repos/blocks";
import { getEntityById } from "@/src/server/repos/entities";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { createCharacterFromWizard, overwriteCharacterFromWizard } from "@/src/server/services/characterCreator";
import { reclamerEtCreerFiche, type ReclamerAvecFicheResult } from "@/src/server/services/choixPersonnage";
import { listCampaigns } from "@/src/server/services/campaigns";
import { jeuDeNaissance } from "@/src/server/services/competencesDuRuleset";
import { especesANaitre, faireNaitre } from "@/src/server/services/personnagesNes";
import { departDeLaPartie } from "@/src/server/services/personnagesTires";
import { getCalendar } from "@/src/server/services/worlds";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-26 (`specs/regles-sans-classes.md` §5) — l'écran où l'on choisit sa
 * naissance, dans une partie sans classes. Le navigateur refait les calculs
 * pour dire ce qui reste ; ici on les refait avant d'écrire, et rien de ce
 * qu'il envoie n'est un niveau.
 *
 * Coût (docs/QUOTAS.md) : à l'ouverture, les règles (gardées cinq minutes),
 * les espèces, le calendrier et le nom de quarante villes au plus ; une petite
 * lecture par ville choisie ; à la création, celles du tirage au sort.
 */
export interface NaissanceProposee extends Omit<Berceau, "terre" | "jeu"> {
  jeu: JeuDeNaissance;
  campaignId: string;
  villes: { id: string; name: string; population: number }[];
}
const VILLES_PROPOSEES = 40;

/** Ce que l'écran propose ; `null` quand les règles du monde ont des classes : l'assistant ordinaire s'ouvre. */
export async function naissanceProposee(supabase: TypedClient, p: { worldId: string; campaignId: string | null }): Promise<NaissanceProposee | null> {
  if (!p.campaignId) return null;
  const lu = await berceauDe(supabase, { worldId: p.worldId, campaignId: p.campaignId });
  if (!lu) return null;
  const { jeu, especes, reglages, graine, annee } = lu;
  return {
    especes,
    reglages,
    graine,
    annee,
    jeu: { competences: jeu.competences, dons: jeu.dons, origines: jeu.origines },
    campaignId: p.campaignId,
    villes: await listSettlementNames(supabase, p.worldId, VILLES_PROPOSEES),
  };
}

/** La même, pour l'outil du MJ, qui ne connaît que le monde. */
export const naissanceDuMonde = async (supabase: TypedClient, worldId: string): Promise<NaissanceProposee | null> => naissanceProposee(supabase, { worldId, campaignId: (await listCampaigns(supabase, worldId))[0]?.id ?? null });

async function berceauDe(supabase: TypedClient, p: { worldId: string; campaignId: string }) {
  const rulesetId = await getWorldDefaultRulesetId(supabase, p.worldId);
  const jeu = rulesetId ? await jeuDeNaissance(supabase, rulesetId) : null;
  if (!rulesetId || !jeu) return null;
  const [especes, depart, calendrier] = await Promise.all([especesANaitre(supabase, { rulesetId, jeu }), departDeLaPartie(supabase, p.campaignId), getCalendar(supabase, p.worldId)]);
  return { rulesetId, jeu, especes, ...depart, annee: calendrier.currentDate?.year ?? null };
}

/** Ce que la page d'une ville dit d'une naissance ; `null` : ville d'un autre monde, ou que cette personne ne lit pas. */
export async function terreDeLaVille(supabase: TypedClient, p: { worldId: string; villeId: string; canalisation: Berceau["reglages"]["channeling"] }): Promise<{ nom: string; terre: TerreDeNaissance; /** V5-38 : ce qu'on y enseigne. */ sorts: readonly SortDuMonde[] } | null> {
  const [page, blocs] = await Promise.all([getEntityById(supabase, p.villeId), listBlocksByTypeForEntities(supabase, [p.villeId], "settlement")]);
  if (!page || page.world_id !== p.worldId || !blocs[0]) return null;
  const lu = zSettlementBlockData.safeParse(blocs[0].data);
  if (!lu.success) {
    console.error("Page de ville mal formée : aucune naissance ne s'y choisit", p.villeId, lu.error.issues[0]?.message);
    return null;
  }
  return { nom: page.name, terre: terreDeNaissance(lu.data, TOUTE_LA_MEMOIRE, p.canalisation), sorts: sortsEnseignes(lu.data).sorts };
}

/** La même lecture, pour le navigateur qui ne connaît que le monde : le réglage de la magie se relit ici. */
export async function terrePourLEcran(supabase: TypedClient, p: { worldId: string; campaignId: string; villeId: string }): Promise<TerreDeNaissance | null> {
  const { reglages } = await departDeLaPartie(supabase, p.campaignId);
  return (await terreDeLaVille(supabase, { ...p, canalisation: reglages.channeling }))?.terre ?? null;
}

export type CreationResult = { ok: true; entityId: string } | { ok: false; refus: string[] } | Extract<ReclamerAvecFicheResult, { ok: false }>;

/** Les sorts d'un compagnon qui reprend, et ceux de sa naissance choisie ; un bloc illisible laisse la place aux nouveaux. */
function avecSesSorts(bloc: unknown, appris: SpellcastingBlockData | undefined): SpellcastingBlockData | undefined {
  const siens = bloc === undefined ? null : zSpellcastingBlockData.safeParse(bloc);
  if (siens && !siens.success) console.error("Bloc d'incantation mal formé, remplacé", siens.error.issues[0]?.message);
  if (!siens?.success) return appris;
  const cles = new Set(siens.data.known.map((k) => (k.ref.kind === "rule" ? k.ref.key : "")));
  return { ...siens.data, known: [...siens.data.known, ...(appris?.known ?? []).filter((k) => k.ref.kind !== "rule" || !cles.has(k.ref.key))] };
}

/** Refait la naissance, et écrit la fiche si rien ne s'y oppose. `ouvert` : un personnage ouvert sans fiche, réclamé à cette occasion. */
export async function creerNaissanceChoisie(
  supabase: TypedClient,
  ctx: { worldId: string; worldSlug: string; campaignId: string; locale: Locale; userId: string },
  p: { naissance: NaissanceChoisie; foi?: string | undefined; description: readonly ParagrapheDescription[]; reclamer: boolean; ouvert?: { entityId: string; version: number } | undefined; /** Une page du wiki dont on remplace le personnage, sac et sorts compris. */ remplace?: { entityId: string; version: number } | undefined },
): Promise<CreationResult> {
  const lu = await berceauDe(supabase, ctx);
  if (!lu) return { ok: false, refus: ["Les règles de ce monde ont des classes : elles se créent par l'assistant ordinaire."] };
  const { rulesetId, jeu, ...reste } = lu;
  const lieu = p.naissance.ville ? await terreDeLaVille(supabase, { worldId: ctx.worldId, villeId: p.naissance.ville, canalisation: reste.reglages.channeling }) : null;
  if (p.naissance.ville && !lieu) return { ok: false, refus: ["Cette ville ne se lit plus : choisissez-en une autre."] };
  const ne = personneChoisie(p.naissance, { ...reste, jeu, terre: lieu?.terre ?? null }, lieu?.nom ?? null);
  if ("refus" in ne) return { ok: false, refus: ne.refus };

  const rng = new SeededRng(deriveSeed(reste.graine, idDeNaissance(reste.graine, p.naissance), "choix"));
  return faireNaitre<Exclude<CreationResult, { ok: true }>>(supabase, ctx, { rulesetId, jeu, rng, sorts: lieu?.sorts }, ne.personne, async (f) => {
    if (p.ouvert) {
      // Un compagnon qui reprend garde les affaires et les sorts qu'il a déjà.
      const [affaires, siens] = await Promise.all([listBlocksByTypeForEntities(supabase, [p.ouvert.entityId], "inventory"), listBlocksByTypeForEntities(supabase, [p.ouvert.entityId], "spellcasting")]);
      const r = await reclamerEtCreerFiche(supabase, {
        campaignId: ctx.campaignId,
        userId: ctx.userId,
        entityId: p.ouvert.entityId,
        expectedVersion: p.ouvert.version,
        name: f.name,
        character: f.character,
        inventory: affaires.length > 0 ? undefined : f.inventory,
        spellcasting: avecSesSorts(siens[0]?.data, f.spellcasting),
        ...(p.foi !== undefined ? { faith: p.foi } : {}),
      });
      return r.ok ? { ok: true, entityId: p.ouvert.entityId } : r;
    }
    if (p.remplace) {
      const r = await overwriteCharacterFromWizard(supabase, {
        entityId: p.remplace.entityId, expectedVersion: p.remplace.version, changedBy: ctx.userId,
        name: f.name, character: f.character, inventory: f.inventory, spellcasting: f.spellcasting,
        ...(p.foi !== undefined ? { faith: p.foi } : {}),
      });
      return r.ok ? { ok: true, entityId: p.remplace.entityId } : { ok: false, reason: r.reason === "system_kind" ? "forbidden" : r.reason };
    }
    const cree = await createCharacterFromWizard(supabase, {
      worldId: ctx.worldId,
      createdBy: ctx.userId,
      name: f.name,
      character: f.character,
      inventory: f.inventory,
      spellcasting: f.spellcasting,
      ...(p.reclamer ? { claimInCampaignId: ctx.campaignId } : {}),
      description: [...p.description, { text: f.description, concealedDc: null }],
      ...(p.foi !== undefined ? { faith: p.foi } : {}),
    });
    return { ok: true, entityId: cree.id };
  });
}
