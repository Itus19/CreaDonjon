import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { zTextBlockData, type TextBlockData } from "@/src/core/schemas/blocks/text";
import { TITRE_HISTOIRE } from "@/src/core/worldgen/history/histoire";
import type { LieuDAventure } from "@/src/core/worldgen/history/lieuxAventure";
import { avecLaVersion, recitDuLieu, segmentDeLaPreuve, titreDuRecit, veriteDe, type MondeDesRecits, type Recit } from "@/src/core/worldgen/history/recits";
import { listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { insertImportedBlocks } from "@/src/server/repos/worldExport";
import { updateBlockContent } from "@/src/server/services/blocks";
import { retenirSurLaCarte, type CarteDuMonde } from "@/src/server/services/carteDuMonde";
import { discoverEntity } from "@/src/server/services/discoveries";
import { createImportedEntities } from "@/src/server/services/entities";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;
type Segment = TextBlockData["segments"][number];

/**
 * V4-45 (spec `histoire-du-monde.md` §20) — Au wiki, un fait a une page, et sa
 * page garde les versions entendues : « selon Bran… », puis « selon les traces
 * sur place… ». Rien d'autre n'y est lisible ; ce qui s'est vraiment passé est
 * dans un bloc réservé au MJ (règle 5).
 *
 * Coût (docs/QUOTAS.md) : la première version d'un fait crée une page et deux
 * blocs, puis met la carte à jour ; les suivantes relisent et réécrivent un
 * seul bloc ; une version déjà entendue n'écrit rien.
 */

const pageDuRecit = (carte: CarteDuMonde, storyId: string): string | null => carte.map.storyPages?.find((x) => x.storyId === storyId)?.entity.id ?? null;

/** Le bloc lisible de la page : l'autre bloc de texte, réservé au MJ, garde la vérité. */
const blocLisible = (blocs: readonly BlockRow[], entityId: string) => blocs.find((b) => b.entity_id === entityId && b.block_type === "text" && b.visibility_level !== "gm");

/** Les versions déjà entendues, `fait|paragraphe` (`cleDeVersion`). */
export async function versionsEntendues(supabase: TypedClient, carte: CarteDuMonde): Promise<Set<string>> {
  const pages = carte.map.storyPages ?? [];
  if (pages.length === 0) return new Set();
  const blocs = await listBlocksByTypesForEntities(supabase, pages.map((p) => p.entity.id), ["text"]);
  return new Set(
    pages.flatMap((p) => {
      const lu = zTextBlockData.safeParse(blocLisible(blocs, p.entity.id)?.data);
      return lu.success ? lu.data.segments.map((s) => `${p.storyId}|${s.id}`) : [];
    })
  );
}

async function creerLaPage(supabase: TypedClient, p: { worldId: string; userId: string; carte: CarteDuMonde; m: MondeDesRecits; recit: Recit; segment: Segment }): Promise<string | null> {
  const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.userId, items: [{ entityKind: "event", name: titreDuRecit(p.m, p.recit), aliases: [] }], freshWorld: false });
  if (!cree) return null;
  const bloc = (label: string, segments: Segment[], ordre: number, visibilite: "public" | "gm") => ({
    entityId: cree.id,
    blockType: "text",
    display: defaultBlockDisplay("text", label) as unknown as Json,
    data: { __v: 1, dropCap: false, segments } as unknown as Json,
    displayOrder: ordre,
    visibilityLevel: visibilite,
    createdBy: p.userId,
  });
  const verite: Segment = { id: "verite", blockType: "paragraph", visibility: { level: "gm", scopeId: null }, align: "left", content: [{ t: "text", v: veriteDe(p.m, p.recit) }] };
  await insertImportedBlocks(supabase, [bloc("Ce qu'on en raconte", [p.segment], 1, "public"), bloc(TITRE_HISTOIRE, [verite], 2, "gm")]);
  const retenue = await retenirSurLaCarte(supabase, {
    carte: p.carte,
    userId: p.userId,
    deja: (map) => map.storyPages?.some((x) => x.storyId === p.recit.id) ?? false,
    changer: (map) => ({ ...map, storyPages: [...(map.storyPages ?? []), { storyId: p.recit.id, entity: { kind: "entity" as const, id: cree.id } }] }),
  });
  if (!retenue) console.error("La carte n'a pas retenu la page d'un récit", p.worldId, p.recit.id);
  return cree.id;
}

/** Écrit une version sur la page de son fait, qui naît la première fois. */
export async function garderLaVersion(supabase: TypedClient, p: { worldId: string; campaignId: string; userId: string; carte: CarteDuMonde; m: MondeDesRecits; recit: Recit; segment: Segment }): Promise<void> {
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId }))) return;
  const connue = pageDuRecit(p.carte, p.recit.id);
  if (connue === null) {
    const page = await creerLaPage(supabase, p);
    if (page) await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.userId, entityId: page, level: "mentioned" });
    return;
  }
  const bloc = blocLisible(await listBlocksByTypesForEntities(supabase, [connue], ["text"]), connue);
  const lu = zTextBlockData.safeParse(bloc?.data);
  if (!bloc || !lu.success) {
    console.error("Page d'un récit illisible", connue);
    return;
  }
  const data = avecLaVersion(lu.data, p.segment);
  if (!data) return;
  const ecrit = await updateBlockContent(supabase, { id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: p.userId });
  if (!ecrit.ok) console.error("Version d'un récit non gardée", connue, ecrit.reason);
}

/** En entrant dans un lieu né d'un fait qu'on raconte de plusieurs façons, ou qui garde un nom effacé : ce qu'on y lit, en fait établi. */
export async function preuveDuLieu(supabase: TypedClient, p: { worldId: string; campaignId: string; userId: string; carte: CarteDuMonde; lieu: LieuDAventure }): Promise<string[]> {
  const resume = p.carte.map.history;
  if (!resume) return [];
  const m: MondeDesRecits = { world: p.carte.map.world, resume };
  const recit = recitDuLieu(m, p.lieu);
  if (!recit) return [];
  await garderLaVersion(supabase, { ...p, m, recit, segment: segmentDeLaPreuve(m, recit, p.lieu.name) });
  return [`Les traces sur place disent ce qui s'est passé : ${veriteDe(m, recit)}`];
}
