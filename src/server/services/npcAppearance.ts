import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { zInfoboxBlockData, infoboxValueText } from "@/src/core/schemas/blocks/infobox";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import type { SceneState } from "@/src/core/rules/scene";
import { listPartOfRelationsForWorld, listRelationsOfTypesFromSources } from "@/src/server/repos/relations";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { TRAITS_LABEL, encadreDesTraits, lireLesTraits, repartitionsDeLaVille, signeCache, tirerLesTraits, type PersonneATirer } from "@/src/core/worldgen/traits";
import { ModeleOccupeError } from "@/src/server/ai/fileLocale";
import { APPEARANCE_LABEL, HIDDEN_LABEL, blockLabel, type NpcPortraitInput } from "@/src/core/ai/npcPortrait";
import { portraitDeSecours } from "@/src/core/ai/portraitDeSecours";
import { segmentPlainText } from "@/src/core/rules/concealedMarks";
import { excerptFromSegments } from "@/src/core/richtext/excerpt";
import { zTextBlockData, type TextBlockData } from "@/src/core/schemas/blocks/text";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { presentsIci } from "@/src/core/rules/scenePresence";
import type { AiProvider } from "@/src/server/ai/provider";
import { draftNpcPortrait } from "@/src/server/ai/npcPortrait";
import { listBlocksByTypesForEntities, listBlocksForEntity, type BlockRow } from "@/src/server/repos/blocks";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { getEntityById } from "@/src/server/repos/entities";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { createBlockWithData, reorderBlock } from "@/src/server/services/blocks";
import { nameInventoryItems } from "@/src/server/services/facetDiscoveries";
import { isWorldAdmin } from "@/src/server/services/permissions";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/** Un bloc texte d'un seul paragraphe, de la visibilité du bloc. */
function oneParagraph(text: string, level: "public" | "gm"): TextBlockData {
  return zTextBlockData.parse({
    __v: 1,
    segments: [{ id: crypto.randomUUID(), blockType: "paragraph", visibility: { level, scopeId: null }, content: [{ t: "text", v: text }], align: "left" }],
  });
}

/** Ce que la description dit de visible : jamais un paragraphe réservé au MJ, qui fuirait dans le portrait. */
function visibleDescription(blocks: readonly BlockRow[]): string | undefined {
  const text = blocks.find((b) => b.block_type === "text" && blockLabel(b) !== APPEARANCE_LABEL && blockLabel(b) !== HIDDEN_LABEL);
  const parsed = text ? zTextBlockData.safeParse(text.data) : null;
  if (!parsed?.success) return undefined;
  const visible = parsed.data.segments.filter((s) => s.visibility.level === "public" || s.visibility.level === "players");
  return excerptFromSegments(visible) ?? undefined;
}

/** Tout ce que la page dit d'une personne, réservé au MJ compris : le tirage s'en sert pour TAIRE un trait déjà dit, jamais pour le recopier. */
function toutCeQuiEstEcrit(name: string, blocks: readonly BlockRow[]): string {
  const textes = blocks.flatMap((b) => {
    if (b.block_type === "text") return zTextBlockData.safeParse(b.data).data?.segments.map(segmentPlainText) ?? [];
    if (b.block_type === "infobox") return zInfoboxBlockData.safeParse(b.data).data?.entries.map((e) => infoboxValueText(e.value)) ?? [];
    return [];
  });
  return [name, ...textes].join("\n");
}

const estDuTexte = (label: string) => (b: BlockRow) => b.block_type === "text" && blockLabel(b) === label;
const estLEncadre = (b: BlockRow) => b.block_type === "infobox" && blockLabel(b) === TRAITS_LABEL;

/** Les objets portés à la vue de tous, par leur nom. Un objet caché n'en est jamais. */
async function portesEnVue(supabase: TypedClient, params: { world: { id: string; slug: string }; locale: Locale; blocks: readonly BlockRow[] }): Promise<string[]> {
  const gear = zInventoryBlockData.safeParse(params.blocks.find((b) => b.block_type === "inventory")?.data);
  const portes = gear.success ? gear.data.items.filter((i) => i.equipped === true && i.concealed !== true) : [];
  return (await nameInventoryItems(supabase, { world: params.world, locale: params.locale, items: portes })).map((i) => i.name);
}

/**
 * V4-31 (ADR 0148) — Tire les traits physiques d'un PNJ et les range sur sa
 * page : un encadré « Traits physiques », lisible de qui voit la fiche, que
 * chacun peut corriger ; et pour une personne sur quatre un signe que ses
 * vêtements cachent, réservé au MJ, avec sa difficulté (ADR 0122).
 *
 * Des faits du moteur : rien ne passe par l'IA, donc rien dans `ai_proposals`.
 * Coût : une lecture de la fiche ; une création de bloc, deux avec un signe caché.
 */
export async function poserLesTraits(
  supabase: TypedClient,
  params: { entityId: string; blocks: readonly BlockRow[]; peuples: PersonneATirer["peuples"]; callerId: string }
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const entity = await getEntityById(supabase, params.entityId);
  if (!entity) return { ok: false, reason: "not_found" };
  const texte = toutCeQuiEstEcrit(entity.name, params.blocks);
  const commun = { entityId: params.entityId, visibilityScopeId: null, createdBy: params.callerId };
  const encadre = encadreDesTraits(tirerLesTraits({ id: params.entityId, texte, peuples: params.peuples }));
  const pose = await createBlockWithData(supabase, { ...commun, blockType: "infobox", label: TRAITS_LABEL, visibilityLevel: "public", data: encadre });
  if (!pose.ok) return { ok: false, reason: "forbidden" };

  const cache = params.blocks.some(estDuTexte(HIDDEN_LABEL)) ? null : signeCache(params.entityId, texte);
  if (cache) {
    const bloc = oneParagraph(cache.texte, "gm");
    const data = zTextBlockData.parse({ ...bloc, segments: bloc.segments.map((s) => ({ ...s, concealed: { dc: cache.dc, under: cache.under } })) });
    const hidden = await createBlockWithData(supabase, { ...commun, blockType: "text", label: HIDDEN_LABEL, visibilityLevel: "gm", data });
    if (!hidden.ok) console.warn(`Signe caché non écrit pour ${params.entityId}`);
  }
  return { ok: true };
}

export type EnsureNpcAppearanceOutcome = { ok: true; created: boolean } | { ok: false; reason: string };

/**
 * V3.2-54, V4-31 — Donne à un PNJ son paragraphe « Apparence », en tête de sa
 * page : un portrait romancé écrit par l'IA d'après les traits rangés, les
 * objets portés et sa description visible. Une fois, à la naissance de la page.
 *
 * Sans fournisseur, si l'appel échoue ou s'il contredit deux fois un trait, le
 * moteur l'assemble par gabarit : la page n'est jamais vide. Exception : un
 * modèle local seulement occupé (`ModeleOccupeError`) laisse la place, et le
 * portrait est redemandé au tour suivant.
 *
 * Règle 9 : le paragraphe de l'IA est tracé par une ligne `ai_proposals`
 * (appliquée d'office, ADR 0114) ; un portrait refusé aussi, avec ses raisons.
 *
 * Coût : une lecture des blocs, un appel d'IA (deux au plus), une résolution
 * des noms d'objets, une création de bloc.
 */
export async function ensureNpcAppearance(
  supabase: TypedClient,
  provider: AiProvider | null,
  params: { world: { id: string; slug: string }; campaignId: string; sessionEventId: string | null; entityId: string; callerId: string; locale: Locale }
): Promise<EnsureNpcAppearanceOutcome> {
  const blocks = await listBlocksForEntity(supabase, params.entityId);
  if (blocks.some(estDuTexte(APPEARANCE_LABEL))) return { ok: true, created: false };
  const entity = await getEntityById(supabase, params.entityId);
  if (!entity) return { ok: false, reason: "not_found" };

  const { mots } = lireLesTraits(zInfoboxBlockData.safeParse(blocks.find(estLEncadre)?.data).data?.entries ?? []);
  const worn = await portesEnVue(supabase, { world: params.world, locale: params.locale, blocks });
  const description = visibleDescription(blocks);

  let ecrit: { apparence: string | null; errors: string[] } | null = null;
  if (provider) {
    try {
      const input: NpcPortraitInput = { label: entity.name, mots, worn, ...(description ? { description } : {}) };
      ecrit = await draftNpcPortrait(supabase, provider, { userId: params.callerId, campaignId: params.campaignId, input });
    } catch (erreur) {
      if (erreur instanceof ModeleOccupeError) return { ok: false, reason: "modele_occupe" };
      console.error("Portrait par l'IA impossible, gabarit à la place", params.entityId, erreur);
      ecrit = { apparence: null, errors: ["appel impossible"] };
    }
  }
  const apparence = ecrit?.apparence ?? portraitDeSecours({ mots, worn });

  const created = await createBlockWithData(supabase, {
    entityId: params.entityId,
    blockType: "text",
    label: APPEARANCE_LABEL,
    visibilityLevel: "public",
    visibilityScopeId: null,
    createdBy: params.callerId,
    data: oneParagraph(apparence, "public"),
  });
  if (!created.ok) return { ok: false, reason: "forbidden" };
  await putFirst(supabase, { entityId: params.entityId, before: blocks, changedBy: params.callerId });

  if (ecrit) {
    const accepte = ecrit.apparence !== null;
    await insertAiProposal(supabase, {
      worldId: params.world.id,
      campaignId: params.campaignId,
      sessionEventId: params.sessionEventId,
      kind: "create_block",
      targetEntityId: params.entityId,
      payload: { label: APPEARANCE_LABEL, ...(accepte ? { apparence: ecrit.apparence } : {}) } as unknown as Json,
      status: accepte ? "applied" : "rejected",
      ...(accepte ? { autoApplied: true, appliedAt: new Date().toISOString() } : { validationErrors: ecrit.errors as unknown as Json }),
    });
  }
  return { ok: true, created: true };
}

/** Le bloc qui vient d'être créé (le dernier) passe devant tous les autres. */
async function putFirst(supabase: TypedClient, params: { entityId: string; before: readonly BlockRow[]; changedBy: string }): Promise<void> {
  if (params.before.length === 0) return;
  const after = await listBlocksForEntity(supabase, params.entityId);
  const known = new Set(params.before.map((b) => b.id));
  const fresh = after.find((b) => !known.has(b.id));
  if (!fresh) return;
  const first = Math.min(...params.before.map((b) => b.display_order));
  const moved = await reorderBlock(supabase, { id: fresh.id, expectedVersion: fresh.version, displayOrder: first - 1000, changedBy: params.changedBy });
  if (!moved.ok) console.warn(`Bloc Apparence laissé en fin de fiche (${moved.reason})`);
}

/**
 * V4-32 — Dans quels peuples tirer chaque personne : ceux de la ville où elle
 * a sa place (`located_in`, sinon `works_at`), pas de celle où on la
 * rencontre ; à défaut, ceux de la ville de la scène.
 *
 * Coût : une lecture des relations ; deux de plus (lieux emboîtés, blocs
 * « Ville ») seulement si quelqu'un vient d'ailleurs.
 */
async function peuplesDesGens(supabase: TypedClient, params: { worldId: string; scene: SceneState; ids: string[] }): Promise<Map<string, PersonneATirer["peuples"]>> {
  const { life, locationId } = params.scene;
  const graine = deriveSeed(0, params.worldId);
  const dIci = life ? repartitionsDeLaVille(life.settlement, { graine, cle: life.cityId ?? params.worldId }) : [];
  const attaches = await listRelationsOfTypesFromSources(supabase, { worldId: params.worldId, relationTypes: ["located_in", "works_at"], sourceIds: params.ids });
  const lieuDe = new Map(params.ids.map((id) => {
    const siennes = attaches.filter((r) => r.source_entity_id === id);
    return [id, (siennes.find((r) => r.relation_type === "located_in") ?? siennes[0])?.target_entity_id ?? null];
  }));
  const ailleurs = [...new Set([...lieuDe.values()].filter((l): l is string => l !== null && l !== locationId && l !== life?.cityId))];
  const parLieu = new Map<string, PersonneATirer["peuples"]>();
  if (ailleurs.length > 0) {
    const edges = await listPartOfRelationsForWorld(supabase, params.worldId);
    const chaines = new Map(ailleurs.map((l) => [l, placeChain(l, edges)]));
    const villes = await listBlocksByTypesForEntities(supabase, [...new Set([...chaines.values()].flat())], ["settlement"]);
    for (const [lieu, chaine] of chaines) {
      const cle = chaine.find((id) => villes.some((b) => b.entity_id === id));
      const ville = zSettlementBlockData.safeParse(villes.find((b) => b.entity_id === cle)?.data);
      if (cle && ville.success) parLieu.set(lieu, repartitionsDeLaVille(ville.data, { graine, cle }));
    }
  }
  return new Map(params.ids.map((id) => [id, parLieu.get(lieuDe.get(id) ?? "") ?? dIci]));
}

/** Au plus trois personnes reçoivent leurs traits dans un tour, avant le récit : quelques écritures, sans IA. Les autres au tour suivant. */
const TRAITS_PAR_TOUR = 3;

/**
 * V4-31 — Avant le récit d'un tour solo : les présents sans traits les
 * reçoivent, pour que le récit les montre dès la première fois. Rend la
 * personne dont le portrait reste à écrire, APRÈS la réponse
 * (`ensureNpcAppearance`), une par tour.
 *
 * Réservé au MJ du monde (en solo : la personne qui joue). Une fiche de
 * personnage (`character` : un PJ, un PNJ bâti à la main) n'est jamais
 * complétée d'office. Une page qui a déjà son « Apparence » (d'avant ce
 * ticket, ou écrite à la main) ne reçoit pas de traits : ils la contrediraient.
 *
 * Coût : le droit de MJ, une lecture de la scène et une lecture groupée des
 * blocs des présents à chaque tour ; le reste seulement s'il manque quelque chose.
 */
export async function preparerLesPresents(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; actorEntityId: string; callerId: string }
): Promise<{ portraitAFaire: string | null }> {
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return { portraitAFaire: null };
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return { portraitAFaire: null };
  const ids = [...new Set(presentsIci(scene).map((p) => p.entityId))].filter((id) => id !== params.actorEntityId);
  if (ids.length === 0) return { portraitAFaire: null };

  const blocks = await listBlocksByTypesForEntities(supabase, ids, ["text", "infobox", "character"]);
  const deLui = (id: string) => blocks.filter((b) => b.entity_id === id);
  const sansPortrait = ids.filter((id) => !deLui(id).some((b) => b.block_type === "character" || estDuTexte(APPEARANCE_LABEL)(b)));
  const sansTraits = sansPortrait.filter((id) => !deLui(id).some(estLEncadre)).slice(0, TRAITS_PAR_TOUR);

  const peuplesDe = sansTraits.length > 0 ? await peuplesDesGens(supabase, { worldId: params.worldId, scene, ids: sansTraits }) : new Map<string, PersonneATirer["peuples"]>();
  const traces = new Set(sansPortrait.filter((id) => deLui(id).some(estLEncadre)));
  for (const entityId of sansTraits) {
    const pose = await poserLesTraits(supabase, { entityId, blocks: deLui(entityId), peuples: peuplesDe.get(entityId) ?? [], callerId: params.callerId });
    if (pose.ok) traces.add(entityId);
    else console.warn(`Pas de traits pour ${entityId} (${pose.reason})`);
  }
  return { portraitAFaire: sansPortrait.find((id) => traces.has(id)) ?? null };
}
