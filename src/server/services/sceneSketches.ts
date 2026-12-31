import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { addSketch, enterScene, recordSketchSpoke, removeSketch, sketchShouldAnchorForSpeaking, textNamesSketch, type SceneSketch } from "@/src/core/rules/scene";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { insertSessionEvent, listSketchAppearancesByName, nextEventSeq } from "@/src/server/repos/sessions";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { generateForScene } from "@/src/server/services/sceneGeneration";
import { rattacherASonInstitution } from "@/src/server/services/institutions";
import { promoteToEntity, type PromoteToEntityResult } from "@/src/server/services/promotion";
import { discoverEntity } from "@/src/server/services/discoveries";
import type { EntitySummary } from "@/src/server/repos/entities";
import type { SceneState } from "@/src/core/rules/scene";
import { ancrerPersonneCalculee, archetypeCalcule, graineCalculee, langueDuLieu, roleCalcule } from "@/src/core/rules/sceneLife";
import { faconDeParler } from "@/src/core/rules/presentsDuTour";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { vecuDeLaScene } from "@/src/server/services/viesDesPnj";
import { giveNpcGear, giveNpcSheet, giveNpcSpeech } from "@/src/server/services/npcSheet";
import { insertRelation } from "@/src/server/repos/relations";
import { upsertTrueName } from "@/src/server/repos/entityTrueNames";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { serverRng } from "@/src/server/services/rng";
import { figurantDeSecours } from "@/src/core/generators/figurantDeSecours";
import type { Langue } from "@/src/core/worldgen/langue";
import { revelerEsquissesDites, titreVu } from "@/src/core/rules/inconnus";

type TypedClient = SupabaseClient<Database>;

/**
 * V3-C2 — Les esquisses : un personnage incident tiré au générateur (jamais
 * inventé par le modèle), qui vit dans `scene_states.state.sketches` tant
 * qu'il n'est pas ancré (`promoteToEntity`) — voir `src/core/rules/scene.ts`
 * pour ce que le noyau pur garantit, ce fichier ne fait que le brancher sur
 * la base et le journal.
 *
 * **Hiérarchie des sources, jamais inversée** (`sceneGeneration.ts`) : le
 * nom et le trait viennent TOUJOURS du tirage `pnj` (dés réels, graine
 * journalisée) — jamais du texte que le modèle aurait proposé.
 */

export const PNJ_TOOL_KEY = "pnj";
export const NAME_SECTION_KEY = "pnj-nom";
const TRAIT_SECTION_KEY = "pnj-apparence";

export type DrawSketchOutcome =
  | { ok: true; anchored: false; sketch: SceneSketch }
  | { ok: true; anchored: true; entity: EntitySummary }
  | { ok: false; reason: string };

/**
 * Tire un personnage incident pour la scène courante. Si un tirage
 * antérieur portait déjà ce nom, dans un AUTRE lieu (`payload.source ===
 * "sketch"` du journal), c'est la seconde apparition prévue par le ticket
 * (« apparaît dans une deuxième scène ») : ancrage immédiat, jamais une
 * esquisse de plus sous le même nom.
 */
export async function drawSketchForScene(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; sessionId: string; callerId: string; /** V4-21 — qui la phrase appelle (« garde ») : la première chose que son trait dit. */ role?: string }
): Promise<DrawSketchOutcome> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return { ok: false, reason: "no_scene" };

  const { name, trait: traitTire, titre, secours } = await tirerNomEtTrait(supabase, { ...params, langue: langueDuLieu(scene) });
  const trait = params.role ? `${params.role}, ${traitTire}` : traitTire;

  const priorAppearances = await listSketchAppearancesByName(supabase, params.sessionId, name);
  if (priorAppearances.some((a) => a.locationId !== scene.locationId)) {
    // V3.2-268 : ancrée sous son titre (nom pour la table), le vrai nom en secret du MJ.
    const promoted = await promoteToEntity(supabase, {
      worldId: params.worldId,
      createdBy: params.callerId,
      name: titre,
      entityKind: "character",
      visibilityLevel: "public",
      visibilityScopeId: null,
      blocks: [{ label: "Description", text: trait }],
    });
    if (!promoted.ok) return { ok: false, reason: "forbidden" };
    await garderLeVraiNom(supabase, { worldId: params.worldId, callerId: params.callerId, entityId: promoted.entity.id, trueName: name });
    await putSceneState(supabase, { campaignId: params.campaignId, state: enterScene(scene, { entityId: promoted.entity.id, zone: "near" }), updatedBy: params.callerId });
    const eventId = await journalSketchNote(supabase, params.sessionId, params.callerId, `${titre} revient — ancré dans le monde dès sa deuxième apparition`, {
      source: "anchor",
      entity_id: promoted.entity.id,
      name,
    });
    await recordAnchorProposal(supabase, { worldId: params.worldId, campaignId: params.campaignId, sessionEventId: eventId, entity: promoted.entity, name: titre, trait, callerId: params.callerId });
    return { ok: true, anchored: true, entity: promoted.entity };
  }

  // V3.2-268 (ADR 0144) : l'esquisse entre sous ce qu'on voit d'elle ; le nom tiré reste secret jusqu'à ce que le récit le dise.
  const sketch: SceneSketch = { id: crypto.randomUUID(), name: titre, trueName: name, trait, zone: "near", timesSpoken: 0, locationId: scene.locationId };
  await putSceneState(supabase, { campaignId: params.campaignId, state: addSketch(scene, sketch), updatedBy: params.callerId });
  // V3-C3 — pas de proposition ici : rien n'est ecrit sur une entite tant
  // que l'esquisse n'est pas ancree (aucun `target_entity_id` a porter).
  // Le fil ne montre que la note (titre) ; `name` (vrai nom) sert à reconnaître une deuxième apparition.
  await journalSketchNote(supabase, params.sessionId, params.callerId, `${titre} entre dans la scène`, {
    source: "sketch",
    sketch_id: sketch.id,
    name,
    trait,
    location_id: scene.locationId,
    // V3.2-266 : un tirage de secours se voit au journal, avec sa graine (rejouable) et ce qui manquait au générateur.
    ...(secours ? { fallback: secours.reason, fallback_seed: secours.seed } : {}),
  });
  return { ok: true, anchored: false, sketch };
}

/**
 * V3.2-266 — Le nom et le trait d'un personnage incident : le générateur `pnj`
 * du monde d'abord ; s'il ne peut rien rendre (aucune entité « Générateurs de
 * MJ », ce qui est le cas de toute partie solo neuve, ou des tables vides), le
 * tirage de secours du noyau, sur une graine tirée par le serveur. L'échec du
 * générateur n'est plus avalé : il est rendu à l'appelant, qui le journalise.
 */
async function tirerNomEtTrait(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; callerId: string; langue: Langue | null }
): Promise<{ name: string; trait: string; titre: string; secours: { reason: string; seed: number } | null }> {
  const drawn = await generateForScene(supabase, { campaignId: params.campaignId, worldId: params.worldId, toolKey: PNJ_TOOL_KEY, callerId: params.callerId });
  const name = "error" in drawn ? undefined : drawn.sections.find((s) => s.key === NAME_SECTION_KEY)?.text.trim();
  if (!("error" in drawn) && name) {
    const trait = drawn.sections.find((s) => s.key === TRAIT_SECTION_KEY)?.text.trim() || "aucun trait notable";
    return { name, trait, titre: titreVu(trait, [name]), secours: null };
  }
  const reason = "error" in drawn ? drawn.error : "nom manquant au tirage";
  const seed = serverRng.nextInt(2 ** 32);
  console.warn(`Générateur PNJ indisponible (${reason}) : tirage de secours, graine ${seed}`);
  return { ...figurantDeSecours(seed, params.langue), secours: { reason, seed } };
}

/**
 * V3.2-268 (ADR 0144) — Le récit a dit le vrai nom d'une esquisse inconnue :
 * elle le prend, à l'écran comme pour le modèle. Une lecture de la scène, une
 * écriture seulement si un nom est appris. Rend les noms appris.
 */
export async function revelerEsquissesNommees(supabase: TypedClient, params: { campaignId: string; callerId: string; texte: string }): Promise<string[]> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene || !scene.sketches.some((s) => s.trueName)) return [];
  const { scene: apres, reveles } = revelerEsquissesDites(scene, params.texte);
  if (reveles.length > 0) await putSceneState(supabase, { campaignId: params.campaignId, state: apres, updatedBy: params.callerId });
  return reveles;
}

/** V3.2-268 : le vrai nom d'une fiche ancrée sous son titre part dans `entity_true_names` (ADR 0105), MJ seul. */
async function garderLeVraiNom(supabase: TypedClient, params: { worldId: string; callerId: string; entityId: string; trueName: string }): Promise<void> {
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return;
  await upsertTrueName(supabase, { entityId: params.entityId, worldId: params.worldId, secret: { trueName: params.trueName, trueAliases: [] } });
}

/** Ancre une esquisse — clic « garder cette fiche », ou l'un des seuils automatiques (parole, nom donné). Toujours le MÊME mécanisme (`promoteToEntity`), jamais un second. */
export async function promoteSketch(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; sessionId: string; sketchId: string; callerId: string }
): Promise<PromoteToEntityResult | { ok: false; reason: "not_found" }> {
  const scene = await getSceneState(supabase, params.campaignId);
  const sketch = scene?.sketches.find((s) => s.id === params.sketchId);
  if (!scene || !sketch) return { ok: false, reason: "not_found" };

  const promoted = await promoteToEntity(supabase, {
    worldId: params.worldId,
    createdBy: params.callerId,
    name: sketch.name,
    entityKind: "character",
    visibilityLevel: "public",
    visibilityScopeId: null,
    blocks: [{ label: "Description", text: sketch.trait }],
  });
  if (!promoted.ok) return promoted;

  const withoutSketch = removeSketch(scene, sketch.id);
  let withEntity = enterScene(withoutSketch, { entityId: promoted.entity.id, zone: sketch.zone, disposition: sketch.disposition, ...(sketch.room !== undefined ? { room: sketch.room } : {}) });
  // V3.2-45 : une personne calculée reçoit son vrai nom en s'ancrant, et garde sa place dans le lieu.
  const seed = graineCalculee(sketch.id);
  if (seed !== null) {
    await nommerPersonneCalculee(supabase, { ...params, scene, entityId: promoted.entity.id, seed });
    // V4-39 : elle entre avec sa guilde ou son ordre ; sans eux, sa page tient quand même.
    await rattacherASonInstitution(supabase, { ...params, scene, entityId: promoted.entity.id, seed });
    withEntity = ancrerPersonneCalculee(withEntity, { sketchId: sketch.id, entityId: promoted.entity.id });
  } else if (sketch.trueName) {
    // V3.2-268 : une esquisse inconnue s'ancre sous son titre, son vrai nom en secret.
    await garderLeVraiNom(supabase, { worldId: params.worldId, callerId: params.callerId, entityId: promoted.entity.id, trueName: sketch.trueName });
  }
  // V3.2-47 : la fiche allégée, d'après l'archétype de vie (personne calculée) ou, à défaut, un Roturier.
  // Une esquisse du générateur n'a pas de graine de ville : la sienne se dérive de son identifiant,
  // mêlé à la graine du monde de la partie (V3.2-90).
  const gameSeed = await readGameSeed(supabase, params.campaignId);
  const ownSeed = seed ?? deriveSeed(gameSeed, sketch.id);
  const archetype = seed !== null ? (archetypeCalcule(scene, seed) ?? undefined) : sketch.archetype;
  const sheet = await giveNpcSheet(supabase, {
    worldId: params.worldId,
    entityId: promoted.entity.id,
    ...(archetype !== undefined ? { archetype } : {}),
    ...(sketch.fiche !== undefined ? { fiche: sketch.fiche } : {}),
    seed: ownSeed,
    callerId: params.callerId,
    ...(seed !== null ? vecuDeLaScene(scene, seed) : {}),
  });
  if (!sheet.ok) console.warn(`Pas de fiche allégée pour une personne ancrée (${sheet.reason})`);
  // V3.2-48 : son équipement et sa bourse, selon la richesse de la ville.
  const gear = await giveNpcGear(supabase, {
    worldId: params.worldId,
    entityId: promoted.entity.id,
    ...(archetype !== undefined ? { archetype } : {}),
    seed: ownSeed,
    ville: scene.life?.settlement,
    callerId: params.callerId,
  });
  if (!gear.ok) console.warn("Pas d'équipement pour une personne ancrée");
  // V4-309 : la façon de parler qu'on lui connaissait, tirée sous son identifiant d'esquisse (comme `lesPresents.ts`).
  const parole = await giveNpcSpeech(supabase, {
    entityId: promoted.entity.id,
    parle: faconDeParler(gameSeed, sketch.id, seed === null ? null : archetypeCalcule(scene, seed)),
    callerId: params.callerId,
  });
  if (!parole.ok) console.warn("Façon de parler non gardée pour une personne ancrée");
  await putSceneState(supabase, { campaignId: params.campaignId, state: withEntity, updatedBy: params.callerId });
  const eventId = await journalSketchNote(supabase, params.sessionId, params.callerId, `${sketch.name} a rejoint le monde`, {
    source: "anchor",
    entity_id: promoted.entity.id,
    name: sketch.name,
  });
  await recordAnchorProposal(supabase, { worldId: params.worldId, campaignId: params.campaignId, sessionEventId: eventId, entity: promoted.entity, name: sketch.name, trait: sketch.trait, callerId: params.callerId });
  return promoted;
}

/**
 * V3.2-45 (décision de l'auteur, 26 novembre 2026) — Une personne calculée
 * (« aubergiste, d'âge mûr ») qui s'ancre reçoit un vrai nom, tiré au
 * générateur PNJ (dés réels, journalisé), jamais inventé par l'IA. Ce nom
 * reste secret tant que le personnage ne l'a pas appris : c'est le « nom pour
 * la table » des parties à table (ADR 0105). La fiche s'appelle par le
 * libellé, et le vrai nom part dans `entity_true_names`, que seul le MJ lit.
 *
 * Personne du personnel : un lien `works_at` vers le lieu, avec sa graine,
 * pour qu'elle reprenne sa place en revenant plus tard (`lireLaVieDuLieu`).
 *
 * Sans droit de MJ sur le monde, ou sans générateur, la fiche garde son
 * libellé comme seul nom : rien n'est perdu, rien n'est inventé.
 */
async function nommerPersonneCalculee(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; callerId: string; scene: SceneState; entityId: string; seed: number }
): Promise<void> {
  const role = roleCalcule(params.scene, params.seed);
  if (params.scene.life && (role === "head" || role === "staff")) {
    const lien = await insertRelation(supabase, {
      worldId: params.worldId,
      sourceEntityId: params.entityId,
      targetEntityId: params.scene.life.locationId,
      relationType: "works_at",
      visibilityLevel: "public",
      visibilityScopeId: null,
      createdBy: params.callerId,
      metadata: { seed: params.seed },
    });
    if (!lien.ok) console.warn(`Lien works_at non créé pour une personne ancrée (${lien.reason})`);
  }

  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return;
  // V3.2-266 : sans générateur utilisable, le tirage de secours donne quand même un vrai nom.
  const { name: trueName } = await tirerNomEtTrait(supabase, { ...params, langue: langueDuLieu(params.scene) });
  await upsertTrueName(supabase, { entityId: params.entityId, worldId: params.worldId, secret: { trueName, trueAliases: [] } });
}

/**
 * Après un échange avec une esquisse (réplique, ou servie sans un mot, V3.2-44) : compte
 * l'échange, ancre au-delà du seuil (`sketchShouldAnchorForSpeaking`).
 * Best-effort — appelé après que la narration est déjà journalisée, un échec
 * ici ne doit rien lui retirer (même discipline que `narrateSoloTurn`
 * lui-même vis-à-vis de `playTurn`).
 */
export async function recordSketchSpeechAndMaybeAnchor(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; sessionId: string; sketchId: string; callerId: string }
): Promise<void> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene || !scene.sketches.some((s) => s.id === params.sketchId)) return;

  const updated = recordSketchSpoke(scene, params.sketchId);
  await putSceneState(supabase, { campaignId: params.campaignId, state: updated, updatedBy: params.callerId });

  const sketch = updated.sketches.find((s) => s.id === params.sketchId);
  if (sketch && sketchShouldAnchorForSpeaking(sketch)) {
    const promoted = await promoteSketch(supabase, { ...params });
    if (!promoted.ok) console.error(`Ancrage de l'esquisse « ${sketch.name} » refusé : ${promoted.reason}`);
  }
}

/**
 * « Le joueur l'a nommée explicitement » (V3-C2) : son propre texte reprend
 * le nom de l'esquisse, mot entier — jamais un jugement du modèle. Best-effort,
 * appelé après `playTurn`, avant la narration (`app/api/solo/tour/route.ts`).
 */
export async function anchorSketchesNamedInText(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; sessionId: string; callerId: string; text: string }
): Promise<void> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return;

  for (const sketch of scene.sketches) {
    if (textNamesSketch(params.text, sketch.name)) {
      const promoted = await promoteSketch(supabase, { campaignId: params.campaignId, worldId: params.worldId, sessionId: params.sessionId, sketchId: sketch.id, callerId: params.callerId });
      // Un refus ne casse pas le tour, mais ne se tait pas non plus.
      if (!promoted.ok) console.error(`Ancrage de l'esquisse « ${sketch.name} » refusé : ${promoted.reason}`);
    }
  }
}

async function journalSketchNote(supabase: TypedClient, sessionId: string, callerId: string, note: string, extra: Record<string, unknown>): Promise<string> {
  const seq = await nextEventSeq(supabase, sessionId);
  const event = await insertSessionEvent(supabase, {
    sessionId,
    seq,
    kind: "world_update",
    actor: "system",
    actorUserId: callerId,
    payload: { __v: 1, note, ...extra } as unknown as Json,
  });
  return event.id;
}

/**
 * V3-C3 — « auto_applied est réellement utilisé » (docs/BACKLOG_V3.md) : un
 * ancrage d'esquisse crée bel et bien une entité, donc une ligne
 * `ai_proposals` `kind: "create_entity"`, déjà appliquée par le CODE
 * (jamais un modèle) — `auto_applied: true`, `status: "applied"`, liée à son
 * `session_event_id` pour que « annuler ce tour » (V3-F2, pas encore fait)
 * puisse un jour la retrouver.
 *
 * **V3-C4** — une esquisse ancrée est par définition rencontrée : `known`,
 * jamais seulement `mentioned` — elle vient d'entrer dans la scène.
 */
async function recordAnchorProposal(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionEventId: string; entity: EntitySummary; name: string; trait: string; callerId: string }
): Promise<void> {
  await discoverEntity(supabase, {
    campaignId: params.campaignId,
    userId: params.callerId,
    entityId: params.entity.id,
    level: "known",
    sourceEventId: params.sessionEventId,
  });
  await insertAiProposal(supabase, {
    worldId: params.worldId,
    campaignId: params.campaignId,
    sessionEventId: params.sessionEventId,
    kind: "create_entity",
    targetEntityId: params.entity.id,
    payload: { name: params.name, trait: params.trait } as unknown as Json,
    status: "applied",
    autoApplied: true,
    appliedAt: new Date().toISOString(),
  });
}
