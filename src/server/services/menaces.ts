import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/src/types/database";
import type { IntrigueState } from "@/src/core/intrigues/progress";
import type { Destiny, IntrigueDensity } from "@/src/core/intrigues/settings";
import type { FaitProche } from "@/src/core/rules/tamisDuPresent";
import { demandeDeLaMenace, demandeurPresent, faitDeLaMenace, nomDeLaMenace, primeOfferte, queteDeLaPrime, queteDUnIndice, queteDUnProche } from "@/src/core/threats/contact";
import { genresPossibles } from "@/src/core/threats/creatures";
import { causesDeMenace, detruireLaSource, THREAT_KINDS, tuerSesCreatures, type EntreeDesMenaces, type InstantaneDesMenaces, type MenaceDuRattrapage, type ThreatEvent, type ThreatKind, type ThreatState, type ThreatStep } from "@/src/core/threats/threats";
import type { SocietePresente } from "@/src/core/worldgen/societe";
import type { SceneState } from "@/src/core/rules/scene";
import { sceneCalendarDate } from "@/src/core/rules/scene";
import type { HistorySummary } from "@/src/core/schemas/blocks/historySummary";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { zThreatBlockData } from "@/src/core/schemas/blocks/threat";
import type { MenaceSurLeTrajet } from "@/src/core/voyage/etat";
import { applyRegimeEffect, initialRegime, type RegimeAggregate, type RegimeValues, zRegimeBlockData } from "@/src/core/worldgen/regime";
import { getBlockById, listBlocksByTypesForEntities, listBlocksOfTypeForWorld, type BlockRow } from "@/src/server/repos/blocks";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { ecrireDansLaFrise, ecrireRegime, releveDuTour, weekOfDay, type Releve } from "@/src/server/services/effetsDIntrigue";
import { listMonstersForRuleset } from "@/src/server/services/encounters";
import { createEntity } from "@/src/server/services/entities";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { offrirQuete } from "@/src/server/services/soloQuests";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-240 (specs/intrigues.md §17) — Les menaces nées de l'histoire, côté
 * serveur. Les décisions vivent dans `src/core/threats/` ; ici on lit et on
 * écrit, et le moteur seul écrit (règle 9).
 *
 * Une menace vit sur une page réservée au MJ avec un bloc `threat`, comme une
 * intrigue (ADR 0127). Elle avance au rattrapage de sa ville (`intrigues.ts`,
 * `faireVivreLesIntrigues`), ses créatures se rencontrent sur les routes qui
 * touchent la ville ou à sa source, et chaque écriture faite pendant un tour
 * est relevée pour « Annuler ce tour ». Ce qui fait surgir ses créatures est
 * dans `rencontresDeMenace.ts` : le voyage lit les menaces d'ici, et les
 * rencontres passent par le combat, qui dépend du voyage (cycle d'import).
 */

export interface MenaceLue {
  block: BlockRow;
  state: ThreatState;
}

/** Les menaces lisibles parmi des blocs déjà lus. */
export function menacesDesBlocs(rows: readonly BlockRow[]): MenaceLue[] {
  return rows.flatMap((block) => {
    if (block.block_type !== "threat") return [];
    const parsed = zThreatBlockData.safeParse(block.data);
    if (parsed.success) return [{ block, state: parsed.data }];
    console.error("Menace illisible, laissée telle quelle", block.id);
    return [];
  });
}

/** Coût : une requête. */
export const lireLesMenaces = async (supabase: TypedClient, worldId: string): Promise<MenaceLue[]> => menacesDesBlocs(await listBlocksOfTypeForWorld(supabase, worldId, "threat"));

// ——— Le rattrapage ———

/** Ce qu'on lit de la carte gardée : sa graine, des noms et des liens, rien d'autre. */
const zCarteDesMenaces = z.object({
  world: z.object({
    seed: z.number().optional(),
    sites: z.array(z.object({ id: z.string(), name: z.string() })),
    links: z.array(z.object({ a: z.string(), b: z.string(), kind: z.string() })),
  }),
});

/** Ce que l'histoire a laissé, d'après la carte (bloc `generated_world`, déjà lu) et la chronique. */
export function instantaneDesMenaces(carte: unknown, resume: HistorySummary | null, chronique: readonly { id: string }[]): InstantaneDesMenaces | null {
  const lue = zCarteDesMenaces.safeParse(carte);
  if (!lue.success) return null;
  return { resume, sites: lue.data.world.sites, links: lue.data.world.links, chronique: chronique.map((e) => e.id), seed: lue.data.world.seed };
}

/** L'entrée des menaces dans le rattrapage d'une ville. Aucune lecture : tout est déjà lu. */
export function entreeDesMenaces(p: {
  city: { cityId: string; cityName: string };
  siteId: string | undefined;
  instantane: InstantaneDesMenaces | null;
  lues: readonly MenaceLue[];
  intrigues: readonly { id: string; state: IntrigueState }[];
  regime: RegimeValues;
  /** La société de la ville au présent, déjà lue avec son bloc. */
  societe: SocietePresente | undefined;
  density: IntrigueDensity;
}): EntreeDesMenaces {
  const ville = { cityId: p.city.cityId, siteId: p.siteId ?? null, name: p.city.cityName };
  return {
    ville,
    connues: p.lues.map((m) => m.state),
    ids: p.lues.map((m) => m.block.entity_id),
    causes: causesDeMenace(p.instantane, ville, p.intrigues),
    regime: p.regime,
    maison: p.societe?.institutions.find((x) => x.key === "adventurers_hall")?.force,
    // Le ruleset n'est lu que si une menace naît (`genresDuRuleset`) : c'est rare, et le catalogue des monstres est gros.
    possibles: new Set(THREAT_KINDS),
    density: p.density,
  };
}

/** Les fiches de monstre du ruleset de la partie. Coût : le catalogue des monstres, seulement quand une menace naît ou se rencontre. */
export async function fichesDeLaPartie(supabase: TypedClient, campaignId: string) {
  const campaign = await getCampaignById(supabase, campaignId);
  return campaign ? listMonstersForRuleset(supabase, campaign.ruleset_id, "fr") : [];
}

/** Les genres que le ruleset de la partie sait peupler. */
export async function genresDuRuleset(supabase: TypedClient, campaignId: string): Promise<Set<ThreatKind>> {
  return genresPossibles(await fichesDeLaPartie(supabase, campaignId));
}

export type EffetDeRegime = { week: number; aggregate: RegimeAggregate; delta: number };

/**
 * Écrit les menaces changées ou nées : le bloc, ou la page et son bloc, puis
 * leur fin dans la frise (réservée au MJ). Rend les pages des menaces nées
 * (identifiant provisoire → page) et les effets à appliquer au régime.
 *
 * Coût : une écriture par menace changée ; une page et un bloc à la naissance.
 */
export async function ecrireLesMenaces(
  supabase: TypedClient,
  p: {
    worldId: string;
    callerId: string;
    cityName: string;
    changees: readonly MenaceDuRattrapage[];
    lues: readonly MenaceLue[];
    /** Les intrigues nées dans le même passage : un culte abouti prend sa page. */
    fiches: ReadonlyMap<string, string>;
    /** Les habitants devenus pages. */
    pages: ReadonlyMap<string, string>;
    dateDe: (week: number) => ReturnType<typeof sceneCalendarDate>;
    releve?: Releve;
  }
): Promise<{ fiches: Map<string, string>; regime: EffetDeRegime[] }> {
  const fiches = new Map<string, string>();
  const regime: EffetDeRegime[] = [];
  for (const m of p.changees) {
    const state: ThreatState = {
      ...m.state,
      cause: { ...m.state.cause, id: p.fiches.get(m.state.cause.id) ?? m.state.cause.id },
      ...(m.state.petitionerId ? { petitionerId: p.pages.get(m.state.petitionerId) ?? m.state.petitionerId } : {}),
    };
    if (m.index !== null) {
      if (!(await ecrireLEtat(supabase, { callerId: p.callerId, block: p.lues[m.index]!.block, state, releve: p.releve }))) continue;
    } else {
      const entity = await createEntity(supabase, { worldId: p.worldId, createdBy: p.callerId, name: nomDeLaMenace(state, p.cityName), entityKind: "event", aliases: [] });
      if (p.releve) await p.releve.ecrire({ kind: "entity_created", entity_id: entity.id });
      const created = await createBlockWithData(supabase, { entityId: entity.id, blockType: "threat", label: "Menace", visibilityLevel: "gm", visibilityScopeId: null, createdBy: p.callerId, data: state });
      if (!created.ok) {
        console.error("Menace née sans son bloc, ses effets ne s'appliquent pas", entity.id);
        continue;
      }
      fiches.set(m.id, entity.id);
    }
    for (const ev of m.events) {
      regime.push(...ev.regime.map((r) => ({ ...r, week: ev.week })));
      await ecrireSaFin(supabase, { ...p, state, ev, date: p.dateDe(ev.week) });
    }
  }
  return { fiches, regime };
}

async function ecrireLEtat(supabase: TypedClient, p: { callerId: string; block: BlockRow; state: ThreatState; releve?: Releve }): Promise<boolean> {
  if (p.releve) await p.releve.ecrire({ kind: "block_before", block_id: p.block.id, data: p.block.data });
  const saved = await updateBlockContent(supabase, {
    id: p.block.id,
    expectedVersion: p.block.version,
    display: p.block.display,
    data: p.state,
    visibilityLevel: "gm",
    visibilityScopeId: null,
    changedBy: p.callerId,
  });
  if (!saved.ok) console.error("Menace non mise à jour, ses effets attendront", p.block.id, saved.reason);
  return saved.ok;
}

const FIN: Partial<Record<ThreatEvent["kind"], string>> = { lost: "le lieu est perdu", destroyed: "la source est détruite" };

async function ecrireSaFin(supabase: TypedClient, p: { worldId: string; callerId: string; cityName: string; state: ThreatState; ev: ThreatEvent; date: ReturnType<typeof sceneCalendarDate>; releve?: Releve }): Promise<void> {
  const fin = FIN[p.ev.kind];
  if (!fin) return;
  await ecrireDansLaFrise(supabase, { worldId: p.worldId, callerId: p.callerId, title: `${nomDeLaMenace(p.state, p.cityName)} : ${fin}`, summary: `Sa source : ${p.state.source.name}.`, date: p.date, releve: p.releve });
}

/**
 * Ce que les menaces de la ville donnent au tamis du présent (V4-222) : ce qui
 * s'en est vu cette semaine ou la précédente, la dernière aggravation de
 * chacune, et le proche d'une victime qui cherche de l'aide.
 */
export function faitsDesMenaces(changees: readonly MenaceDuRattrapage[], lues: readonly MenaceLue[], p: { villeId: string; jour: number; toWeek: number; destiny: Destiny }): FaitProche[] {
  const nouvelles = changees.flatMap((m) => {
    const aggravation = [...m.events].reverse().find((e) => e.kind === "stage_started");
    return m.events.filter((e) => e.week >= p.toWeek - 1 || e === aggravation).flatMap((e) => faitDeLaMenace(m.state, e, { villeId: p.villeId, jour: Math.min(p.jour, e.week * 7) }) ?? []);
  });
  const enCours = [...lues.map((m, index) => changees.find((c) => c.index === index)?.state ?? m.state), ...changees.filter((c) => c.index === null).map((c) => c.state)];
  return [...nouvelles, ...enCours.filter((s) => s.siteId === p.villeId).flatMap((s) => demandeDeLaMenace(s, p) ?? [])];
}

// ——— Un pas pendant un tour : la source détruite, les créatures tuées ———

/**
 * Écrit un pas d'une menace décidé pendant un tour, avec son effet sur le
 * régime de la ville et sa fin dans la frise ; tout est relevé.
 *
 * Coût : le bloc, puis le régime de la ville (une lecture, une écriture), le
 * nom de la ville et le calendrier.
 */
async function appliquerLePas(supabase: TypedClient, p: { campaignId: string; worldId: string; callerId: string; sessionId: string; block: BlockRow; pas: ThreatStep }): Promise<boolean> {
  if (p.pas.events.length === 0) return false;
  const releve = releveDuTour(supabase, { campaignId: p.campaignId, sessionId: p.sessionId, callerId: p.callerId });
  const { state, events } = p.pas;
  if (!(await ecrireLEtat(supabase, { callerId: p.callerId, block: p.block, state, releve }))) return false;
  const [blocs, villes, calendar] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [state.siteId], ["settlement", "regime"]),
    listEntitiesByIds(supabase, [state.siteId]),
    getCalendar(supabase, p.worldId),
  ]);
  const cityName = villes[0]?.name ?? "la ville";
  const row = blocs.find((b) => b.block_type === "regime") ?? null;
  const settlement = zSettlementBlockData.safeParse(blocs.find((b) => b.block_type === "settlement")?.data);
  const lu = row ? zRegimeBlockData.safeParse(row.data) : null;
  const depart = lu?.success ? lu.data : settlement.success ? initialRegime(settlement.data) : null;
  const effets = events.flatMap((ev) => ev.regime.map((r) => ({ ...r, week: ev.week })));
  // Un régime illisible n'est pas écrasé.
  if (depart && effets.length > 0 && (row === null || lu?.success)) {
    await ecrireRegime(supabase, { callerId: p.callerId, city: { cityId: state.siteId, regime: row }, regime: effets.reduce((r, e) => applyRegimeEffect(r, e.week, e.aggregate, e.delta), depart), releve });
  }
  for (const ev of events) await ecrireSaFin(supabase, { worldId: p.worldId, callerId: p.callerId, cityName, state, ev, date: sceneCalendarDate(ev.week * 7 + 1, calendar), releve });
  return true;
}

/** La quête née d'une menace est réussie : sa source est détruite. Coût : une lecture, puis `appliquerLePas`. */
export async function detruireMenaceDeQuete(supabase: TypedClient, p: { campaignId: string; worldId: string; callerId: string; questBlockId: string; sessionId: string }): Promise<boolean> {
  const m = (await lireLesMenaces(supabase, p.worldId)).find((x) => x.state.questBlockId === p.questBlockId);
  if (!m) return false;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return false;
  return appliquerLePas(supabase, { ...p, block: m.block, pas: detruireLaSource(m.state, weekOfDay(scene.time.day)) });
}

/** V4-354 — une autre compagnie en a détruit la source. Même coût. */
export async function detruireLaMenace(supabase: TypedClient, p: { campaignId: string; worldId: string; callerId: string; sessionId: string; seed: number; jour: number }): Promise<boolean> {
  const m = (await lireLesMenaces(supabase, p.worldId)).find((x) => x.state.seed === p.seed && x.state.status === "active");
  return m ? appliquerLePas(supabase, { ...p, block: m.block, pas: detruireLaSource(m.state, weekOfDay(p.jour)) }) : false;
}

/**
 * Un combat gagné contre les créatures d'une menace (`scene.menace`) : à sa
 * source, elle est détruite ; ailleurs, elle recule d'une étape. Il faut en
 * avoir tué : une troupe en fuite reviendra. La scène oublie la rencontre.
 *
 * Coût : rien sans menace dans la scène ; sinon la scène, le bloc, puis
 * `appliquerLePas`.
 */
export async function apresLeCombatDeLaMenace(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; scene: SceneState; gagne: boolean; morts: ReadonlySet<string> }
): Promise<string[]> {
  const rencontre = p.scene.menace;
  // Un autre combat, pendant que les créatures d'une rencontre passée courent encore : il ne la concerne pas.
  if (!rencontre || !rencontre.creatures.some((id) => p.morts.has(id))) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (scene?.menace) {
    const { menace: _finie, ...reste } = scene;
    void _finie;
    await putSceneState(supabase, { campaignId: p.campaignId, state: reste, updatedBy: p.callerId });
  }
  if (!p.gagne) return [];
  const [block, campaign] = await Promise.all([getBlockById(supabase, rencontre.blockId), getCampaignById(supabase, p.campaignId)]);
  const [m] = block ? menacesDesBlocs([block]) : [];
  if (!m || !campaign?.world_id) return [];
  const week = weekOfDay((scene ?? p.scene).time.day);
  const pas = rencontre.aLaSource ? detruireLaSource(m.state, week) : tuerSesCreatures(m.state, week);
  const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
  if (!(await appliquerLePas(supabase, { campaignId: p.campaignId, worldId: campaign.world_id, callerId: p.callerId, sessionId, block: m.block, pas }))) return [];
  return [rencontre.aLaSource ? "Plus rien ne défend ce lieu : la source de la menace est détruite." : "Ces créatures ne reviendront pas : la menace recule, mais sa source tient encore."];
}

// ——— Les quêtes ———

type OffreDeMenace = { worldId: string; campaignId: string; sessionId: string; sessionEventId: string; callerId: string; playerEntityId: string };

const noterLaQuete = (supabase: TypedClient, p: { campaignId: string; sessionId: string; callerId: string }, m: MenaceLue, questBlockId: string) =>
  ecrireLEtat(supabase, { callerId: p.callerId, block: m.block, state: { ...m.state, questBlockId }, releve: releveDuTour(supabase, p) });

/** V4-353 — la quête qu'un tableau vient d'offrir contre cette menace. Coût : une lecture, une écriture. */
export async function lierLaMenace(supabase: TypedClient, p: { worldId: string; campaignId: string; sessionId: string; callerId: string; seed: number; questBlockId: string }): Promise<void> {
  const m = await menaceSansQuete(supabase, p.worldId, p.seed);
  if (m) await noterLaQuete(supabase, p, m, p.questBlockId);
}

async function offrirEtNoter(supabase: TypedClient, p: OffreDeMenace, m: MenaceLue, offre: Parameters<typeof offrirQuete>[1]["offre"], nomDuDonneur?: string): Promise<{ title: string; etapes: string[] } | null> {
  const res = await offrirQuete(supabase, { ...p, offre, ...(nomDuDonneur ? { nomDuDonneur } : {}) });
  if (!res.ok) {
    console.warn(`Offre de quête de menace refusée par le moteur (${res.raison})`);
    return null;
  }
  await noterLaQuete(supabase, p, m, res.blockId);
  return { title: res.title, etapes: res.etapes };
}

/** Les indices d'une menace que le personnage vient de découvrir ouvrent une offre de quête, comme ceux d'une intrigue. */
export async function ouvrirQuetesDeMenace(supabase: TypedClient, p: OffreDeMenace & { clues: readonly { seed: number; text: string }[] }): Promise<{ title: string }[]> {
  if (p.clues.length === 0) return [];
  const menaces = await lireLesMenaces(supabase, p.worldId);
  const out: { title: string }[] = [];
  const faites = new Set<number>();
  for (const clue of p.clues) {
    const m = menaces.find((x) => x.state.seed === clue.seed && x.state.status === "active" && !x.state.questBlockId);
    if (!m || faites.has(clue.seed)) continue;
    const [city] = await listEntitiesByIds(supabase, [m.state.siteId]);
    const posee = await offrirEtNoter(supabase, p, m, { kind: "annonce", quete: queteDUnIndice(clue.text, city?.name ?? "la ville", clue.seed) });
    if (!posee) continue;
    faites.add(clue.seed);
    out.push({ title: posee.title });
  }
  return out;
}

type OffreLue = { donneur: string | null; title: string; etapes: string[] };

/**
 * Un proche de victime présent demande de l'aide : une offre par tour au plus.
 *
 * Coût : rien quand personne ne demande ; sinon une lecture, puis l'offre.
 */
export async function demanderDeLAideContreUneMenace(
  supabase: TypedClient,
  p: OffreDeMenace & { destiny: Destiny; menaces: readonly ThreatState[]; presents: readonly { id: string; name: string }[] }
): Promise<OffreLue | null> {
  const demandeur = demandeurPresent(p.menaces, p.presents, p.destiny);
  const m = demandeur ? await menaceSansQuete(supabase, p.worldId, demandeur.seed) : null;
  if (!demandeur || !m) return null;
  const posee = await offrirEtNoter(supabase, p, m, { kind: "nouvelle", quete: queteDUnProche(demandeur.npcId, demandeur.npcName, demandeur.seed) }, demandeur.npcName);
  return posee && { donneur: demandeur.npcName, ...posee };
}

/** V4-24 — La prime de la ville où l'on se trouve, lue sur une affiche. Même coût. */
export async function lireLaPrime(supabase: TypedClient, p: OffreDeMenace & { menaces: readonly ThreatState[]; cityId: string | null }): Promise<OffreLue | null> {
  const prime = primeOfferte(p.menaces, p.cityId);
  const m = prime ? await menaceSansQuete(supabase, p.worldId, prime.seed) : null;
  if (!prime || !m) return null;
  const [city] = await listEntitiesByIds(supabase, [m.state.siteId]);
  const posee = await offrirEtNoter(supabase, p, m, { kind: "annonce", quete: queteDeLaPrime(city?.name ?? "la ville", prime.seed) });
  return posee && { donneur: null, ...posee };
}

async function menaceSansQuete(supabase: TypedClient, worldId: string, seed: number): Promise<MenaceLue | null> {
  const m = (await lireLesMenaces(supabase, worldId)).find((x) => x.state.seed === seed);
  return m && m.state.status === "active" && !m.state.questBlockId ? m : null;
}

// ——— Les rencontres ———

/**
 * Les menaces qui rôdent sur les routes : chacune tient les tronçons qui
 * touchent sa ville ou sa source. Une ville sans carte n'a pas de route.
 *
 * Coût : une lecture, seulement à un tour de route.
 */
export async function menacesSurLesRoutes(supabase: TypedClient, p: { worldId: string; places: readonly { siteId: string; entity: { id: string } }[] }): Promise<MenaceSurLeTrajet[]> {
  return (await lireLesMenaces(supabase, p.worldId))
    .filter((m) => m.state.status !== "destroyed")
    .map((m) => {
      const ville = p.places.find((x) => x.entity.id === m.state.siteId)?.siteId;
      return { blockId: m.block.id, stage: m.state.stage, siteIds: [...new Set([ville, m.state.source.siteId].filter((x): x is string => typeof x === "string"))] };
    })
    .filter((m) => m.siteIds.length > 0)
    .slice(0, 20);
}
