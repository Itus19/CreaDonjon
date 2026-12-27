import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { listBlocksForEntity } from "@/src/server/repos/blocks";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { insertRelation, listNotablePagesForCity } from "@/src/server/repos/relations";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listTrueNamesForEntities } from "@/src/server/repos/entityTrueNames";
import { parseKinId, type KinLink } from "@/src/core/family/family";
import { relationDuProche } from "@/src/core/family/links";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { prochesDontParler } from "@/src/server/services/famillesDeLaScene";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { appendNoteSegment } from "@/src/server/services/aiProposals";
import { createBlock } from "@/src/server/services/blocks";
import { discoverEntity } from "@/src/server/services/discoveries";
import { creerPageDeNotable } from "@/src/server/services/intrigues";
import { blockLabel } from "@/src/core/ai/npcPortrait";
import { notablesOfCity } from "@/src/core/intrigues/notables";
import type { SceneState } from "@/src/core/rules/scene";
import { figuresPubliques, segmentDeTemoignage, validerTemoignage, type Absent, type RefusTemoignage, type TemoignagePropose } from "@/src/core/worldgen/testimony";

type TypedClient = SupabaseClient<Database>;

/** Le bloc public où s'alignent les témoignages d'une page. */
export const TEMOIGNAGES_LABEL = "Témoignages";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * V3.2-38 — Un présent a parlé d'un absent (`specs/vie-du-monde.md`
 * §3.1). Le moteur juge l'informateur et l'absent (`validerTemoignage`), donne
 * une page au notable qui n'en a pas, note ce qui a été dit dans le bloc
 * public « Témoignages » comme une phrase attribuée (« Selon Mabelle : … »),
 * jamais comme un fait, et fait connaître la page au personnage (`mentioned`).
 *
 * V4-22 : le moteur a choisi qui parle et ce qui est dit (`temoigner`). La trace
 * reste dans `ai_proposals`, et le paragraphe
 * porte son identifiant (ADR 0114) : « Changements » et « Annuler ce tour »
 * le retrouvent. Règle absolue 5 : rien de la vérité (routine, vrai nom,
 * personnalité) n'est écrit dans ce bloc ; elle reste dans la simulation et
 * dans les blocs réservés au MJ.
 */
export async function noterTemoignage(
  supabase: TypedClient,
  params: {
    worldId: string;
    campaignId: string;
    sessionId: string;
    sessionEventId: string;
    callerId: string;
    propose: TemoignagePropose;
    informants: readonly { id: string; name: string }[];
    absents: readonly Absent[];
  }
): Promise<{ ok: true; entityId: string } | { ok: false; raison: RefusTemoignage | "forbidden" | "page_impossible" }> {
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return { ok: false, raison: "forbidden" };
  const verdict = validerTemoignage(params.propose, { informants: params.informants.map((i) => i.id), absents: params.absents });
  const commun = { worldId: params.worldId, campaignId: params.campaignId, sessionEventId: params.sessionEventId, kind: "update_block" as const };
  if (!verdict.ok) {
    await insertAiProposal(supabase, { ...commun, targetEntityId: null, payload: { testimony: params.propose } as unknown as Json, status: "rejected", validationErrors: { raison: verdict.raison } as Json });
    return { ok: false, raison: verdict.raison };
  }

  // Un personnage du wiki a déjà sa page ; un notable tiré la reçoit s'il n'en a pas.
  const notableId = verdict.absent.notableId;
  const entityId = UUID.test(verdict.absent.id) ? verdict.absent.id : notableId ? await pageDuNotable(supabase, { ...params, notableId, nomPublic: false }) : null;
  if (!entityId) return { ok: false, raison: "page_impossible" };

  const informant = params.informants.find((i) => i.id === params.propose.informant_id)!.name;
  const text = segmentDeTemoignage(informant, params.propose.claim);
  const blockId = await blocDesTemoignages(supabase, { entityId, callerId: params.callerId });
  const id = crypto.randomUUID();
  const ajout = blockId ? await appendNoteSegment(supabase, { blockId, entityId, segmentId: id, text, userId: params.callerId }) : null;
  const applique = ajout?.ok === true;
  if (!applique) console.error("Témoignage non noté sur la page", entityId, ajout && !ajout.ok ? ajout.reason : "sans bloc");
  await insertAiProposal(supabase, {
    ...commun,
    id,
    targetEntityId: entityId,
    payload: { blockId, text, testimony: params.propose } as unknown as Json,
    status: applique ? "applied" : "pending",
    autoApplied: applique,
    appliedAt: applique ? new Date().toISOString() : null,
  });
  await discoverEntity(supabase, { campaignId: params.campaignId, userId: params.callerId, entityId, level: "mentioned", sourceEventId: params.sessionEventId });
  if (applique) {
    await insertSessionEvent(supabase, {
      sessionId: params.sessionId,
      seq: await nextEventSeq(supabase, params.sessionId),
      kind: "world_update",
      actor: "system",
      actorUserId: params.callerId,
      payload: { __v: 1, note: `Témoignage noté : « ${text} »`, source: "testimony", proposal_id: id, entity_id: entityId } as unknown as Json,
    });
  }
  return { ok: true, entityId };
}

/** Le bloc « Témoignages » de la page, créé public s'il manque ; `null` sans droit d'écrire. */
async function blocDesTemoignages(supabase: TypedClient, p: { entityId: string; callerId: string }): Promise<string | null> {
  const existant = (await listBlocksForEntity(supabase, p.entityId)).find((b) => b.block_type === "text" && blockLabel(b) === TEMOIGNAGES_LABEL);
  if (existant) return existant.id;
  const cree = await createBlock(supabase, { entityId: p.entityId, blockType: "text", label: TEMOIGNAGES_LABEL, visibilityLevel: "public", visibilityScopeId: null, createdBy: p.callerId });
  return cree.ok ? cree.block.id : null;
}

/** La page d'un notable de la ville du lieu, ou d'un proche calculé d'un présent (V4-238), créée si besoin. */
async function pageDuNotable(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; notableId: string; nomPublic: boolean }
): Promise<string | null> {
  // La scène n'est relue que pour un notable encore sans page : sa ville et sa graine sont dans la vie du lieu.
  const scene = await getSceneState(supabase, p.campaignId);
  const life = scene?.life;
  if (!scene || !life?.cityId) return null;
  const pages = await listNotablePagesForCity(supabase, p.worldId, life.cityId);
  const deja = pages.get(p.notableId);
  if (deja) return deja;
  const kin = parseKinId(p.notableId);
  if (kin) return pageDuProche(supabase, { ...p, kinId: p.notableId, ancre: kin.ancre, lien: kin.lien, life: { cityId: life.cityId, settlement: life.settlement }, day: scene.time.day, pages });
  const notable = notablesOfCity(life.settlement, life.cityId).people.find((n) => n.id === p.notableId);
  if (!notable) return null;
  return creerPageDeNotable(supabase, { campaignId: p.campaignId, worldId: p.worldId, callerId: p.callerId, cityId: life.cityId, notable, nomPublic: p.nomPublic });
}

/**
 * V4-238 (choix de Gab, 25 décembre) — Un présent a parlé de l'un de ses
 * proches calculés : le proche reçoit sa page par le chemin des notables
 * (réservée au MJ, vrai nom secret au nom de famille de l'ancre), et sa
 * relation à l'ancre est écrite, réservée au MJ. Elle ne change plus : le
 * calcul la relit ensuite comme une donnée du wiki.
 *
 * Coût : les lectures de `prochesDontParler`, puis la page, son lien et la
 * relation ; seulement au premier témoignage sur ce proche.
 */
async function pageDuProche(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; nomPublic: boolean; kinId: string; ancre: string; lien: KinLink; life: { cityId: string; settlement: SettlementBlockData }; day: number; pages: ReadonlyMap<string, string> }
): Promise<string | null> {
  const ancrePage = p.pages.get(p.ancre) ?? p.ancre;
  if (!UUID.test(ancrePage)) return null;
  const [fiches, vrais] = await Promise.all([listEntitiesByIds(supabase, [ancrePage]), listTrueNamesForEntities(supabase, [ancrePage])]);
  const nomPublic = fiches[0]?.name;
  if (!nomPublic) return null;
  const { proches } = await prochesDontParler(supabase, { worldId: p.worldId, campaignId: p.campaignId, cityId: p.life.cityId, settlement: p.life.settlement, day: p.day, presents: [{ id: ancrePage, nom: nomPublic }], pages: p.pages });
  const proche = proches.get(ancrePage)?.find((k) => k.id === p.kinId);
  if (!proche) return null;
  const entityId = await creerPageDeNotable(supabase, {
    campaignId: p.campaignId,
    worldId: p.worldId,
    callerId: p.callerId,
    cityId: p.life.cityId,
    notable: proche,
    nomPublic: p.nomPublic,
    nomDeLAncre: vrais[0]?.trueName ?? nomPublic,
  });
  if (!entityId) return null;
  const r = relationDuProche(ancrePage, entityId, p.lien);
  const lien = await insertRelation(supabase, { worldId: p.worldId, sourceEntityId: r.from, targetEntityId: r.to, relationType: r.type, visibilityLevel: "gm", visibilityScopeId: null, createdBy: p.callerId });
  if (!lien.ok && lien.reason !== "duplicate") console.error("Lien du proche à son ancre non créé", p.kinId, lien.reason);
  return entityId;
}

/**
 * V3.2-38 — En arrivant dans une ville, le personnage connaît de nom ses
 * personnalités publiques (le noble et le prêtre en chef) : elles reçoivent
 * leur page, sous leur vrai nom (il est public), et la découverte
 * `mentioned`. Une fois par ville et par partie (`scene.publicFiguresCities`).
 *
 * Coût : rien pour une ville déjà connue ; sinon une lecture des pages de
 * notables, et deux pages au plus à créer la première fois.
 */
export async function faireConnaitreLesFiguresPubliques(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; callerId: string; scene: SceneState }
): Promise<SceneState> {
  const life = params.scene.life;
  const cityId = life?.cityId;
  if (!life || !cityId || (params.scene.publicFiguresCities ?? []).includes(cityId)) return params.scene;
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return params.scene;
  const pages = await listNotablePagesForCity(supabase, params.worldId, cityId);
  for (const figure of figuresPubliques(notablesOfCity(life.settlement, cityId).people)) {
    const entityId = pages.get(figure.id) ?? (await creerPageDeNotable(supabase, { campaignId: params.campaignId, worldId: params.worldId, callerId: params.callerId, cityId, notable: figure, nomPublic: true }));
    if (entityId) await discoverEntity(supabase, { campaignId: params.campaignId, userId: params.callerId, entityId, level: "mentioned" });
  }
  return { ...params.scene, publicFiguresCities: [...(params.scene.publicFiguresCities ?? []), cityId].slice(-200) };
}
