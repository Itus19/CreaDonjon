import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { archetypesOfSheets } from "@/src/core/intrigues/pool";
import type { WorldviewPoleKey } from "@/src/core/psyche/keys";
import { aEntendu, bavardageDe, jugementDuHautFait, reputationQuiPrecede, souvenirDuOuiDire } from "@/src/core/reputation/rencontre";
import { facetteDeRumeur, rumeursDuPorteur, type HautFaitConnu, type RumeurDuPorteur } from "@/src/core/reputation/rumeur";
import { presentsIci } from "@/src/core/rules/scenePresence";
import type { SceneState } from "@/src/core/rules/scene";
import { zInfoboxBlockData, type InfoboxEntry } from "@/src/core/schemas/blocks/infobox";
import { zPersonalityBlockData, type PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { zWorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import { distanceEnSauts } from "@/src/core/worldgen/cityWeeks";
import { settlementForGame } from "@/src/core/worldgen/gameSeed";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { insertNpcKnowledge, listNpcKnowledge } from "@/src/server/repos/npcKnowledge";
import { listPcDeeds } from "@/src/server/repos/pcDeeds";
import { listPartOfRelationsForWorld, listRelationsOfTypeFromSources } from "@/src/server/repos/relations";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { addAttitudeEvent } from "@/src/server/services/psyche";
import { readGameSeed } from "@/src/server/services/tableSettings";

type TypedClient = SupabaseClient<Database>;
type Edges = { source_entity_id: string; target_entity_id: string }[];

interface ReserveDeRumeurs {
  faits: HautFaitConnu[];
  cityId: string | null;
  population: number;
  edges: Edges;
  seed: number;
  /** La victime de chaque haut fait : elle ne l'apprend pas par ouï-dire. */
  victimes: Map<string, string | null>;
  /** Les rumeurs de la ville où l'on est (sans faction). */
  ville: RumeurDuPorteur[];
  porteur: (factionId: string | null) => RumeurDuPorteur[];
}

/**
 * V3.2-167 (ADR 0136, specs/reputation.md §3) — Ce qui se dit du personnage
 * là où il se trouve : ses hauts faits, chacun rattaché à la ville de son lieu,
 * passés au calcul pur de `rumeur.ts`. Rien n'est stocké (règle 16).
 *
 * Coût : les hauts faits de la partie (une lecture, et rien d'autre quand il
 * n'y en a pas), le nom du personnage, l'arbre des lieux si l'appelant ne l'a
 * pas déjà, les blocs « Ville » des lieux concernés, la graine de la partie.
 */
export async function lireLaReserveDeRumeurs(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; pcEntityId: string; locationId: string | null; hour: number; edges?: Edges }
): Promise<ReserveDeRumeurs | null> {
  const deeds = await listPcDeeds(supabase, { campaignId: p.campaignId, subjectEntityId: p.pcEntityId });
  if (deeds.length === 0) return null;
  const [edges, [pc], seed] = await Promise.all([
    p.edges ? Promise.resolve(p.edges) : listPartOfRelationsForWorld(supabase, p.worldId),
    listEntitiesByIds(supabase, [p.pcEntityId]),
    readGameSeed(supabase, p.campaignId),
  ]);
  const chaines = new Map<string, string[]>();
  for (const id of new Set([p.locationId, ...deeds.map((d) => d.placeEntityId)].filter((x): x is string => x !== null))) chaines.set(id, placeChain(id, edges));
  const villes = await listBlocksByTypesForEntities(supabase, [...new Set([...chaines.values()].flat())], ["settlement"]);
  const populationDe = new Map(
    villes.flatMap((b) => {
      const lu = zSettlementBlockData.safeParse(b.data);
      return lu.success ? [[b.entity_id, settlementForGame(lu.data, seed).population] as const] : [];
    })
  );
  const villeDe = (lieu: string | null): string | null => (lieu ? (chaines.get(lieu)?.find((id) => populationDe.has(id)) ?? null) : null);

  const faits: HautFaitConnu[] = deeds.map((d) => ({
    id: d.id,
    kind: d.kind,
    gravity: d.gravity,
    cityId: villeDe(d.placeEntityId),
    occurredHour: d.occurredHour,
    witnesses: d.witnessIds.length + d.anonymousWitnesses,
    factionId: d.factionEntityId,
    summary: d.summary,
    pcName: pc?.name ?? "",
    isTrue: d.isTrue,
  }));
  const cityId = villeDe(p.locationId);
  const population = cityId ? (populationDe.get(cityId) ?? 0) : 0;
  const porteur = (factionId: string | null): RumeurDuPorteur[] =>
    rumeursDuPorteur(faits, { holderId: cityId ?? `hors-ville:${p.locationId ?? ""}`, population, sautsDepuis: (autre) => (cityId ? distanceEnSauts(cityId, autre, edges) : null), factionId, hour: p.hour, seed });
  return { faits, cityId, population, edges, seed, victimes: new Map(deeds.map((d) => [d.id, d.victimEntityId])), ville: porteur(null), porteur };
}

/**
 * V3.2-168 (specs/reputation.md §4) — Les PNJ de la pièce ont peut-être
 * entendu parler du personnage. Pour chacun, chaque rumeur de sa ville et de
 * ses factions est tirée à graine fixe contre sa portée et son bavardage ;
 * une rumeur entendue (et pas déjà sue) entre dans son savoir (`npc_knowledge`,
 * source `rumour`, facette `rumour:<id>`, la version racontée en mots) et,
 * quand elle le relie au personnage, devient un souvenir jugé selon ses
 * convictions (`attitude_events`, origine `system`). La portée monte avec le
 * temps : un PNJ revu plus tard peut l'avoir entendue entre-temps.
 *
 * Coût, à chaque tour : les hauts faits de la partie (une lecture ; rien de
 * plus s'il n'y en a pas). Sinon la réserve de rumeurs, les blocs et les
 * factions des présents, ce qu'ils savent déjà ; puis une écriture groupée de
 * savoir et un souvenir par rumeur nouvellement entendue.
 */
export async function entendreParlerDuPersonnage(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; pcEntityId: string; callerId: string }
): Promise<number> {
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return 0;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.locationId) return 0;
  const ici = [...new Set(presentsIci(scene).map((x) => x.entityId))].filter((id) => id !== p.pcEntityId);
  if (ici.length === 0) return 0;
  const reserve = await lireLaReserveDeRumeurs(supabase, { worldId: p.worldId, campaignId: p.campaignId, pcEntityId: p.pcEntityId, locationId: scene.locationId, hour: scene.time.day * 24 + scene.time.hour });
  if (!reserve) return 0;

  const [blocs, adhesions, connus] = await Promise.all([
    listBlocksByTypesForEntities(supabase, ici, ["personality", "worldview", "infobox"]),
    listRelationsOfTypeFromSources(supabase, { worldId: p.worldId, relationType: "member_of", sourceIds: ici }),
    listNpcKnowledge(supabase, { campaignId: p.campaignId, subjectId: p.pcEntityId, knowerIds: ici }),
  ]);
  const personnalites = new Map<string, PersonalityBlockData>();
  const infoboxes = new Map<string, readonly InfoboxEntry[]>();
  const convictions = new Map<string, Partial<Record<WorldviewPoleKey, number>>>();
  for (const b of blocs) {
    if (b.block_type === "personality") {
      const lu = zPersonalityBlockData.safeParse(b.data);
      if (lu.success) personnalites.set(b.entity_id, lu.data);
    } else if (b.block_type === "infobox") {
      const lu = zInfoboxBlockData.safeParse(b.data);
      if (lu.success) infoboxes.set(b.entity_id, lu.data.entries);
    } else {
      const lu = zWorldviewBlockData.safeParse(b.data);
      if (lu.success) convictions.set(b.entity_id, Object.fromEntries(lu.data.poles.map((x) => [x.key, x.value])));
    }
  }
  const archetypes = archetypesOfSheets(ici, personnalites, infoboxes);
  const factionsDe = new Map<string, string[]>();
  for (const a of adhesions) factionsDe.set(a.source_entity_id, [...(factionsDe.get(a.source_entity_id) ?? []), a.target_entity_id]);
  const parFaction = new Map<string, RumeurDuPorteur[]>();
  const rumeursDe = (factionId: string): RumeurDuPorteur[] => {
    if (!parFaction.has(factionId)) parFaction.set(factionId, reserve.porteur(factionId).filter((r) => !reserve.ville.some((v) => v.deedId === r.deedId)));
    return parFaction.get(factionId)!;
  };

  const savoirs: { knowerId: string; facet: string; claim: string; isTrue: boolean; source: "rumour"; toldById: null }[] = [];
  const souvenirs: { npcId: string; summary: string; deltas: ReturnType<typeof souvenirDuOuiDire>["deltas"] }[] = [];
  for (const npcId of ici) {
    const sait = new Set(connus.filter((k) => k.knowerId === npcId && k.facet !== null).map((k) => k.facet!));
    const temoin = new Set(connus.filter((k) => k.knowerId === npcId && k.source === "observation" && k.claim !== null).map((k) => k.claim!));
    const bavardage = bavardageDe(archetypes.get(npcId) ?? null);
    const rumeurs = [...reserve.ville, ...(factionsDe.get(npcId) ?? []).flatMap(rumeursDe)];
    for (const r of rumeurs) {
      if (sait.has(facetteDeRumeur(r.deedId))) continue;
      // Un témoin sait déjà ce qu'il a vu (V3.2-166) : la rumeur ne lui apprend rien.
      if (temoin.has(reserve.faits.find((f) => f.id === r.deedId)?.summary ?? "") || reserve.victimes.get(r.deedId) === npcId) continue;
      if (!aEntendu(npcId, r, bavardage, reserve.seed)) continue;
      sait.add(facetteDeRumeur(r.deedId));
      savoirs.push({ knowerId: npcId, facet: facetteDeRumeur(r.deedId), claim: `par ouï-dire : ${r.version}`.slice(0, 300), isTrue: r.isTrue && r.kind === "fidele", source: "rumour", toldById: null });
      const souvenir = souvenirDuOuiDire(r, jugementDuHautFait(r.deedKind, convictions.get(npcId) ?? {}));
      if (Object.keys(souvenir.deltas).length > 0) souvenirs.push({ npcId, ...souvenir });
    }
  }
  if (savoirs.length === 0) return 0;
  // Sans événement source : entendre une rumeur vient du temps qui passe, pas d'un geste du tour.
  // Annuler le tour ne la fait pas oublier (le tirage, à graine fixe, la redonnerait) ; effacer son haut fait, si.
  await insertNpcKnowledge(supabase, { campaignId: p.campaignId, subjectId: p.pcEntityId, facts: savoirs, sourceEventId: null });
  for (const s of souvenirs) {
    const r = await addAttitudeEvent(supabase, { sourceEntityId: s.npcId, targetEntityId: p.pcEntityId, summary: s.summary, deltas: s.deltas, occurredAtIngame: null, origin: "system", sessionEventId: null });
    if (!r.ok) console.error("Souvenir d'un ouï-dire non écrit", s.npcId, r.reason);
  }
  return savoirs.length;
}

/**
 * V3.2-168, §4.1 — En arrivant dans une ville, la réputation précède parfois
 * le personnage : une rumeur répandue qui le nomme peut se manifester dès
 * l'arrivée. Elle entre dans les nouvelles du lieu (faits établis du tour
 * suivant), seulement quand on vient d'ailleurs (passer d'une rue à une
 * taverne de la même ville n'est pas arriver), une fois par jour d'arrivée.
 *
 * Coût : celui de `lireLaReserveDeRumeurs`, à chaque arrivée dans un lieu ;
 * une seule lecture quand le personnage n'a encore rien fait de notable.
 */
export async function laReputationQuiPrecede(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; pcEntityId: string; scene: SceneState; avant: string | null; edges: Edges }
): Promise<SceneState> {
  const life = p.scene.life;
  if (!p.scene.locationId || !life || life.locationId !== p.scene.locationId) return p.scene;
  const reserve = await lireLaReserveDeRumeurs(supabase, { worldId: p.worldId, campaignId: p.campaignId, pcEntityId: p.pcEntityId, locationId: p.scene.locationId, hour: p.scene.time.day * 24 + p.scene.time.hour, edges: p.edges });
  if (!reserve?.cityId) return p.scene;
  if (p.avant && placeChain(p.avant, p.edges).includes(reserve.cityId)) return p.scene;
  const visite = p.scene.time.day;
  const id = `reputation-${reserve.cityId}-${visite}`;
  if (life.news.some((n) => n.id === id)) return p.scene;
  const precede = reputationQuiPrecede(reserve.ville, { cityId: reserve.cityId, visite, seed: reserve.seed });
  if (!precede) return p.scene;
  return { ...p.scene, life: { ...life, news: [...life.news, { id, name: precede.phrase, change: "event" as const, told: false }] } };
}

