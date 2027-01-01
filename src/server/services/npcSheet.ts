import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { createBlockWithData } from "@/src/server/services/blocks";
import { statblockFromMonsterBlocks } from "@/src/core/rules/srdMapping";
import { NPC_SHEET_KEYS, npcSheetFrom, npcSheetKey } from "@/src/core/rules/npcSheet";
import { npcGear } from "@/src/core/rules/npcGear";
import type { FaconDeParler } from "@/src/i18n/presentsFr";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import type { SettlementBlockData, SettlementWealth } from "@/src/core/schemas/blocks/settlement";
import { CHANCE_D_EVEIL, sacDUneFigure } from "@/src/core/butin/hautsFaits";
import { assemblerLeSac, sacAAssembler } from "@/src/core/butin/sources";
import { provenanceDeLaVille } from "@/src/core/butin/provenance";
import type { ReglagesDuMonde } from "@/src/core/worldgen/reglagesDuMonde";
import { lireLesReglagesDuMonde } from "@/src/server/services/reglagesDuMonde";
import { zInventoryBlockData, type InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { seenAtAGlance } from "@/src/core/rules/facets";
import { presentsIci } from "@/src/core/rules/scenePresence";
import { insertFacetDiscoveries, listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { SceneState } from "@/src/core/rules/scene";
import { archetypeCalcule } from "@/src/core/rules/sceneLife";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { readGameSeed, readReglagesDesAnnees } from "@/src/server/services/tableSettings";
import { avecSaVie, donnerSaVie, jeuDuMonde, vecuDeLaScene, vivreLeursAnnees, type VecuDUnPnj } from "@/src/server/services/viesDesPnj";
import { isWorldAdmin } from "@/src/server/services/permissions";
import type { ActionsBlockData, LegendaryActionsBlockData, StatBlockBlockData, TraitsBlockData } from "@/src/core/schemas/rule-blocks";

type TypedClient = SupabaseClient<Database>;

export type GiveNpcSheetOutcome =
  | { ok: true; templateKey: string; fallback: boolean }
  | { ok: false; reason: "template_not_found" | "forbidden" };

/**
 * V3.2-47 (ADR 0118) — Donne sa fiche allégée à un PNJ qui vient de naître
 * dans le wiki : la fiche du SRD choisie d'après son archétype de vie,
 * ajustée à graine fixe (`npcSheetFrom`), dans un bloc `statblock` réservé au
 * MJ. La personne qui joue la découvrira par indices (V3.2-49, 50).
 *
 * V5-47 (ADR 0226) : dans un monde sans classes, la même fiche porte sa vie
 * (ses heures, ses dons), et ses nombres en viennent (`viesDesPnj.ts`).
 *
 * Coût : une lecture de la fiche de règle (et de sa chaîne de rulesets), une
 * création de bloc. Seulement à l'ancrage d'un PNJ, jamais à chaque tour.
 */
export async function giveNpcSheet(
  supabase: TypedClient,
  params: { worldId: string; entityId: string; archetype?: string; /** V4-354 : la fiche de départ, quand le rang la dit mieux que le métier. */ fiche?: string; seed: number; callerId: string; /** V5-47 : ce qu'on sait de sa vie, pour des règles sans classes. */ vecu?: VecuDUnPnj }
): Promise<GiveNpcSheetOutcome> {
  const voulue = NPC_SHEET_KEYS.find((k) => k === params.fiche);
  const { key, fallback } = voulue ? { key: voulue, fallback: false } : npcSheetKey(params.archetype);
  // Le nom des blocs ne sert pas ici : seules les valeurs du `stat_block` sont reprises.
  const entry = await getRuleEntryForWorld(supabase, params.worldId, key, "fr");
  const statBlock = entry?.blocks.find((b) => b.blockType === "stat_block")?.data as StatBlockBlockData | undefined;
  if (!entry || !statBlock) return { ok: false, reason: "template_not_found" };

  const base = statblockFromMonsterBlocks({
    statBlock,
    traits: entry.blocks.find((b) => b.blockType === "traits")?.data as TraitsBlockData | undefined,
    actions: entry.blocks.find((b) => b.blockType === "actions")?.data as ActionsBlockData | undefined,
    legendaryActions: entry.blocks.find((b) => b.blockType === "legendary_actions")?.data as LegendaryActionsBlockData | undefined,
  });
  const allegee = npcSheetFrom(base, { templateKey: key, ...(params.archetype !== undefined ? { archetype: params.archetype } : {}), seed: params.seed });
  // V5-47 : dans des règles sans classes, elle naît de ses heures ; sinon, rien ne change.
  const sheet = await avecSaVie(supabase, params, allegee);

  const created = await createBlockWithData(supabase, {
    entityId: params.entityId,
    blockType: "statblock",
    label: "Fiche",
    visibilityLevel: "gm",
    visibilityScopeId: null,
    createdBy: params.callerId,
    data: sheet,
  });
  return created.ok ? { ok: true, templateKey: key, fallback } : { ok: false, reason: "forbidden" };
}

/**
 * V3.2-48 (ADR 0118) — L'équipement probable et la bourse d'un PNJ, dans un
 * bloc `inventory` réservé au MJ (`npcGear`). Les objets portés et visibles se
 * découvriront dès que le PNJ est vu ; les objets cachés, par indice.
 *
 * V4-404 : au réglage `assembled` du monde, son arme et son armure sont tirées
 * pièce par pièce, d'après son métier et la ville où on le rencontre. Tiré une
 * fois, l'objet reste : changer le réglage ne vaut que pour les pages à naître.
 *
 * Coût : une création de bloc, une fois par PNJ, et les réglages du monde
 * (quelques octets) s'il porte une arme ou une armure et que l'appelant ne les
 * a pas déjà lus (`butin`).
 */
export async function giveNpcGear(
  supabase: TypedClient,
  params: { worldId: string; entityId: string; archetype?: string; seed: number; /** Sa ville, pour sa richesse et ce qu'on y fabrique ; `null` : on ne la connaît pas. */ ville: SettlementBlockData | null | undefined; callerId: string; butin?: ReglagesDuMonde["butin"]; /** V4-410 : une figure de l'histoire ; son objet arrive avec ses faits. */ figure?: Parameters<typeof sacDUneFigure>[1]; eveils?: ReglagesDuMonde["eveils"] }
): Promise<{ ok: true; gear: InventoryBlockData } | { ok: false }> {
  const qui = params.archetype !== undefined ? { archetype: params.archetype } : {};
  const ordinaire = npcGear({ ...qui, seed: params.seed, wealth: params.ville?.wealth ?? DEFAULT_NPC_WEALTH });
  const butin = params.butin ?? (sacAAssembler(ordinaire) ? (await lireLesReglagesDuMonde(supabase, params.worldId))?.butin : undefined);
  const provenance = provenanceDeLaVille(params.ville);
  const tire = butin === "assembled" ? assemblerLeSac(ordinaire, { ...qui, provenance, graine: params.seed }) : ordinaire;
  const gear = params.figure ? { ...tire, items: sacDUneFigure(tire.items, params.figure, { langue: provenance.langue, graine: params.seed, chance: CHANCE_D_EVEIL[params.eveils ?? "rare"] }) } : tire;
  const created = await createBlockWithData(supabase, {
    entityId: params.entityId,
    blockType: "inventory",
    label: "Équipement",
    visibilityLevel: "gm",
    visibilityScopeId: null,
    createdBy: params.callerId,
    data: gear,
  });
  return created.ok ? { ok: true, gear } : { ok: false };
}

/**
 * V4-309 — La façon de parler d'une personne qui s'ancre, voix comprise, sur sa
 * fiche : l'identifiant change en s'ancrant, et une autre voix se tirerait.
 * Coût : une création de bloc, une fois par personne ancrée.
 */
export async function giveNpcSpeech(supabase: TypedClient, params: { entityId: string; parle: FaconDeParler; callerId: string }): Promise<{ ok: boolean }> {
  const { register, tics, voice } = params.parle;
  const cree = await createBlockWithData(supabase, {
    entityId: params.entityId,
    blockType: "personality",
    label: "Personnalité",
    visibilityLevel: "gm",
    visibilityScopeId: null,
    createdBy: params.callerId,
    data: { ...(defaultBlockData("personality") as Record<string, unknown>), speech: { register, tics: [...tics], voice: voice ?? null } },
  });
  return { ok: cree.ok };
}

/** Sans ville en agrégat connue : une richesse moyenne. */
export const DEFAULT_NPC_WEALTH: SettlementWealth = "correcte";

/** Au plus tant de fiches rattrapées par tour : un lieu bondé se remplit en quelques tours, jamais d'un coup. */
const CATCH_UP_PER_TURN = 4;

/**
 * V3.2-47 (retour de l'auteur, 27 novembre) — Le rattrapage : un PNJ présent
 * dans la scène solo sans fiche de personnage (`character`, un PJ ou un PNJ
 * bâti à la main) reçoit ce qui lui manque : fiche allégée (`statblock`) et
 * équipement (`inventory`, V3.2-48).
 * C'est ce qui donne sa fiche à Mabelle, ancrée avant V3.2-47, et à tout PNJ
 * créé à la main sans fiche.
 *
 * Personne calculée (lien `works_at` avec sa graine) : son archétype de vie.
 * Sinon : Roturier, à graine dérivée de l'identifiant de la fiche.
 *
 * Réservé au MJ du monde (en solo : la personne qui joue, propriétaire). Une
 * joueuse ne lit pas les blocs `gm` : elle croirait chaque fiche absente et
 * ne pourrait de toute façon pas l'écrire.
 *
 * Coût : le droit de MJ, une lecture de la scène et une lecture groupée des
 * blocs des présents, à chaque tour ; une fiche de règle lue et un bloc créé par PNJ
 * rattrapé, une seule fois.
 */
export async function ensureNpcSheetsForPresents(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; actorEntityId: string; callerId: string }
): Promise<{ given: string[] }> {
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return { given: [] };
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return { given: [] };
  const ids = [...new Set(scene.present.map((p) => p.entityId))].filter((id) => id !== params.actorEntityId);
  if (ids.length === 0) return { given: [] };

  const blocks = await listBlocksByTypesForEntities(supabase, ids, ["statblock", "inventory", "character"]);
  const has = (id: string, type: string) => blocks.some((b) => b.entity_id === id && b.block_type === type);
  // Une fiche de personnage (un PJ, un PNJ bâti à la main) n'est jamais complétée d'office.
  const missing = ids
    .filter((id) => !has(id, "character"))
    .map((id) => ({ id, sheet: !has(id, "statblock"), gear: !has(id, "inventory") }))
    .filter((m) => m.sheet || m.gear)
    .slice(0, CATCH_UP_PER_TURN);
  // L'équipement de chaque PNJ, déjà là ou tiré ce tour-ci : de quoi voir ce qu'il porte.
  const gearById = new Map<string, InventoryBlockData>();
  for (const b of blocks) {
    if (b.block_type !== "inventory" || has(b.entity_id, "character")) continue;
    const parsed = zInventoryBlockData.safeParse(b.data);
    if (parsed.success) gearById.set(b.entity_id, parsed.data);
  }

  // V3.2-90 : la graine du monde de la partie, lue seulement s'il manque une fiche.
  const gameSeed = missing.length > 0 ? await readGameSeed(supabase, params.campaignId) : 0;
  const given: string[] = [];
  for (const m of missing) {
    const seed = scene.life?.workers.find((w) => w.entityId === m.id)?.seed;
    const archetype = seed !== undefined ? (archetypeCalcule(scene, seed) ?? undefined) : undefined;
    const who = { entityId: m.id, ...(archetype !== undefined ? { archetype } : {}), seed: seed ?? deriveSeed(gameSeed, m.id), callerId: params.callerId };
    let ok = true;
    if (m.sheet) {
      const outcome = await giveNpcSheet(supabase, { worldId: params.worldId, ...who, ...(seed !== undefined ? vecuDeLaScene(scene, seed) : {}) });
      if (!outcome.ok) {
        ok = false;
        console.warn(`Pas de fiche allégée rattrapée pour ${m.id} (${outcome.reason})`);
      }
    }
    if (m.gear) {
      const outcome = await giveNpcGear(supabase, { worldId: params.worldId, ...who, ville: scene.life?.settlement });
      if (outcome.ok) gearById.set(m.id, outcome.gear);
      else {
        ok = false;
        console.warn(`Pas d'équipement rattrapé pour ${m.id}`);
      }
    }
    if (ok) given.push(m.id);
  }

  await faireVivreLesPresents(supabase, { ...params, scene, fiches: blocks.filter((b) => b.block_type === "statblock" && !has(b.entity_id, "character")) });
  await revealWhatIsWorn(supabase, { campaignId: params.campaignId, scene, gearById, actorEntityId: params.actorEntityId });
  return { given };
}

/**
 * V5-47 — Dans des règles sans classes, un présent dont la fiche date d'avant
 * elles reçoit sa vie, et chacun vit les années passées depuis la dernière
 * rencontre. La vieillesse n'emporte personne sous les yeux du personnage :
 * une mort se décide pendant l'absence (`soloAnnees.ts`).
 *
 * Coût : rien dans un monde à classes, ni un jour ordinaire ; une écriture par
 * fiche complétée, et une par PNJ et par année passée.
 */
async function faireVivreLesPresents(supabase: TypedClient, p: { campaignId: string; worldId: string; callerId: string; scene: SceneState; fiches: readonly BlockRow[] }): Promise<void> {
  if (p.fiches.length === 0 || !(await jeuDuMonde(supabase, p.worldId))) return;
  const { graine: gameSeed, vieillesse } = await readReglagesDesAnnees(supabase, p.campaignId);
  for (const b of p.fiches.filter((f) => !(f.data as { life?: unknown } | null)?.life).slice(0, CATCH_UP_PER_TURN)) {
    const seed = p.scene.life?.workers.find((w) => w.entityId === b.entity_id)?.seed;
    const archetype = seed !== undefined ? (archetypeCalcule(p.scene, seed) ?? undefined) : undefined;
    await donnerSaVie(supabase, { worldId: p.worldId, callerId: p.callerId, seed: seed ?? deriveSeed(gameSeed, b.entity_id), archetype, ...(seed !== undefined ? vecuDeLaScene(p.scene, seed) : {}) }, b);
  }
  await vivreLeursAnnees(supabase, { worldId: p.worldId, callerId: p.callerId, graine: gameSeed, vieillesse, jour: p.scene.time.day, fiches: p.fiches });
}

/**
 * V3.2-48 (retour de l'auteur, 27 novembre) — Ce qu'un PNJ de la pièce porte
 * sans le cacher (une lance, un tablier) se voit : ces objets sont découverts
 * pour toute la table dès qu'on partage sa pièce. Le reste attend un indice.
 *
 * Coût : une lecture groupée des facettes des présents de la pièce ; une
 * écriture groupée seulement quand quelque chose de nouveau se voit.
 */
async function revealWhatIsWorn(
  supabase: TypedClient,
  params: { campaignId: string; scene: SceneState; gearById: Map<string, InventoryBlockData>; actorEntityId: string }
): Promise<void> {
  const here = presentsIci(params.scene).map((p) => p.entityId).filter((id) => id !== params.actorEntityId && params.gearById.has(id));
  if (here.length === 0) return;
  const known = await listFacetDiscoveries(supabase, { campaignId: params.campaignId, entityIds: here, userId: null });
  const rows = here.flatMap((entityId) =>
    seenAtAGlance(params.gearById.get(entityId)!)
      .filter((facet) => !known.get(entityId)?.has(facet))
      .map((facet) => ({ campaignId: params.campaignId, entityId, facet, userId: null, sourceEventId: null }))
  );
  await insertFacetDiscoveries(supabase, rows);
}
