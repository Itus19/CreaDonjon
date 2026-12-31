import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { zGeneratedWorldBlockData, type GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { zWorldPagesBlockData, zWorldSeasonBlockData } from "@/src/core/schemas/blocks/mondeRange";
import { zMapGeometryBlockData, type MapGeometryBlockData } from "@/src/core/schemas/blocks/mapGeometry";
import { retouchesDuMonde, zMapEditsBlockData, type MapEditsBlockData, type RetoucheDuMonde } from "@/src/core/schemas/blocks/mapEdits";
import { retoucherLeMonde, type MondeRetouche } from "@/src/core/worldgen/retouches/monde";
import { assemblerLeMonde, mondeBrutDesBlocs, carteDe, pagesDe, saisonDe } from "@/src/core/worldgen/rangementDuMonde";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { deleteBlock, insertBlock, listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { updateBlockContent } from "@/src/server/services/blocks";
import { canUserEditEntityById } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-285 (ADR 0215) — le monde généré, rangé en trois blocs de la fiche de la frise, par rythme d'écriture :
 * `generated_world` (le monde et l'histoire sans son présent : l'import et le passage d'année), `world_pages` (ce
 * qui a sa page : quand une page naît), `world_season` (le présent et l'instantané : chaque saison rattrapée).
 * Un monde rangé à l'ancienne n'a que le premier, entier : il se lit tel quel et se range à sa première écriture.
 */
/** V5-14 : et les retouches du MJ, qui se rejouent par-dessus à chaque lecture. */
export const TYPES_DU_MONDE = ["generated_world", "world_pages", "world_season", "map_edits"] as const;

/** Le monde tel que `lireLaCarte` le rend : rassemblé dans `map`, avec les lignes qui le portent. */
export interface CarteDuMonde {
  timelineId: string;
  /** Le bloc `generated_world`. */
  block: BlockRow;
  /** `null` : monde rangé à l'ancienne. */
  pages: BlockRow | null;
  saison: BlockRow | null;
  /** La carte telle qu'elle est : le tirage et les retouches du MJ (V5-14). C'est elle qu'on lit. */
  map: GeneratedWorldBlockData;
  /**
   * La carte tirée, sans retouche. C'est elle qu'on **écrit** (`ecrireLeMonde`), et elle que la simulation lit : ses
   * états sont rangés dans l'ordre des villes tirées. Le même objet que `map` tant que rien n'est retouché.
   */
  tire: GeneratedWorldBlockData;
  retouches: RetouchesDuMondeLues;
}

/** V5-14 — ce que les retouches ajoutent à la carte lue. */
export interface RetouchesDuMondeLues extends Omit<MondeRetouche, "carte"> {
  bloc: BlockRow | null;
  edits: RetoucheDuMonde[];
}

/** Le plus ancien bloc d'un type (deux rangements concurrents en laissent deux : le premier fait foi). */
function premier(blocs: readonly BlockRow[], type: string): BlockRow | null {
  return blocs.filter((b) => b.block_type === type).sort((a, b) => a.created_at.localeCompare(b.created_at))[0] ?? null;
}

/**
 * Rassemble le monde d'après les blocs de la fiche de la frise (lus par l'appelant, avec d'autres au besoin).
 * `null` sans carte, ou quand l'une des trois parties est illisible : on ne lit pas un monde à moitié.
 */
export function carteDesBlocs(timelineId: string, blocs: readonly BlockRow[]): CarteDuMonde | null {
  const block = premier(blocs, "generated_world");
  if (!block) return null;
  const carte = zGeneratedWorldBlockData.safeParse(block.data);
  const pagesRow = premier(blocs, "world_pages");
  const saisonRow = premier(blocs, "world_season");
  const pages = pagesRow ? zWorldPagesBlockData.safeParse(pagesRow.data) : null;
  const saison = saisonRow ? zWorldSeasonBlockData.safeParse(saisonRow.data) : null;
  if (!carte.success || pages?.success === false || saison?.success === false) {
    console.error("Carte du monde illisible", timelineId, block.id, (carte.error ?? pages?.error ?? saison?.error)?.issues.slice(0, 3));
    return null;
  }
  const tire = assemblerLeMonde({ carte: carte.data, pages: pages?.data ?? null, saison: saison?.data ?? null });
  const bloc = premier(blocs, "map_edits");
  const { carte: map, ...lues } = retoucherLeMonde(tire, retouchesDuMonde(retouchesDuBloc(bloc)));
  return { timelineId, block, pages: pagesRow, saison: saisonRow, map, tire, retouches: { ...lues, bloc, edits: retouchesDuMonde(retouchesDuBloc(bloc)) } };
}

/**
 * V5-14 — le monde d'après tous ses blocs, frise et pages de ville mêlées, tel que le MJ l'a retouché : une rancune ou une
 * menace nomme une ville renommée par son nouveau nom. Les retouches d'une page de ville ne comptent pas ici.
 */
export function mondeRetoucheDesBlocs(blocs: readonly BlockRow[]): unknown {
  const frise = blocs.find((b) => b.block_type === "generated_world")?.entity_id;
  const retouche = frise !== undefined && blocs.some((b) => b.entity_id === frise && b.block_type === "map_edits");
  return (retouche && carteDesBlocs(frise, blocs.filter((b) => b.entity_id === frise))?.map) || mondeBrutDesBlocs(blocs);
}

/** V5-14 — le bloc des retouches validé ; `null` sans bloc, ou s'il est illisible (la carte se lit alors telle que tirée). */
export function retouchesDuBloc(bloc: Pick<BlockRow, "id" | "data"> | null | undefined): MapEditsBlockData | null {
  if (!bloc) return null;
  const lu = zMapEditsBlockData.safeParse(bloc.data);
  if (lu.success) return lu.data;
  console.error("Retouches de la carte illisibles", bloc.id, lu.error.issues.slice(0, 3));
  return null;
}

/** Les blocs du monde de cette frise, et ceux des `autres` types demandés, en une lecture. */
export async function lireLeMondeEtSesBlocs(supabase: TypedClient, timelineId: string, autres: readonly string[] = []): Promise<{ carte: CarteDuMonde | null; blocs: BlockRow[] }> {
  const blocs = await listBlocksByTypesForEntities(supabase, [timelineId], [...TYPES_DU_MONDE, ...autres]);
  return { carte: carteDesBlocs(timelineId, blocs), blocs };
}

/**
 * V5-9 — la géométrie de la carte de cette frise (bloc `map_geometry`, environ 470 ko sur Anteau) : une lecture, à ne
 * jamais faire à chaque tour. `null` pour un monde sans géométrie, ou si elle est illisible.
 */
export async function lireLaGeometrie(supabase: TypedClient, timelineId: string): Promise<MapGeometryBlockData | null> {
  const bloc = premier(await listBlocksByTypesForEntities(supabase, [timelineId], ["map_geometry"]), "map_geometry");
  if (!bloc) return null;
  const lue = zMapGeometryBlockData.safeParse(bloc.data);
  if (lue.success) return lue.data;
  console.error("Géométrie de la carte illisible", timelineId, bloc.id, lue.error.issues.slice(0, 3));
  return null;
}

/** Les parties qu'une écriture change. */
export type PartieDuMonde = "carte" | "pages" | "saison";

type Ecriture = { ok: true } | { ok: false; reason: "conflict" | "not_found" | "forbidden" };

async function ecrireLeBloc(supabase: TypedClient, ligne: BlockRow, data: unknown, userId: string): Promise<Ecriture> {
  const ecrit = await updateBlockContent(supabase, { id: ligne.id, expectedVersion: ligne.version, display: ligne.display, data, visibilityLevel: ligne.visibility_level, visibilityScopeId: ligne.visibility_scope_id, changedBy: userId, sansRevision: true });
  return ecrit.ok ? { ok: true } : { ok: false, reason: ecrit.reason };
}

/**
 * Range un monde à l'ancienne, avec ce qu'il devient (`suivant`) : les pages et la saison naissent d'abord, puis la
 * carte se vide de ce qu'ils portent, sous sa version. Si un autre geste a changé la carte entre-temps, les deux
 * blocs nés s'effacent et l'appelant relit. Entre les deux écritures, un lecteur voit déjà le monde juste : les
 * blocs nés font foi sur la vieille copie.
 */
async function ranger(supabase: TypedClient, carte: CarteDuMonde, suivant: GeneratedWorldBlockData, userId: string): Promise<Ecriture> {
  if (!(await canUserEditEntityById(supabase, { entityId: carte.block.entity_id, userId }))) return { ok: false, reason: "forbidden" };
  const nes: BlockRow[] = [];
  const naitre = async (type: "world_pages" | "world_season", label: string, data: unknown, rang: number) =>
    nes.push(
      await insertBlock(supabase, {
        entityId: carte.block.entity_id,
        blockType: type,
        display: defaultBlockDisplay(type, label) as unknown as Json,
        data: data as Json,
        displayOrder: carte.block.display_order + rang,
        visibilityLevel: carte.block.visibility_level,
        visibilityScopeId: carte.block.visibility_scope_id,
        createdBy: userId,
      })
    );
  await naitre("world_pages", "Pages du monde", pagesDe(suivant), 1);
  await naitre("world_season", "Saison du monde", saisonDe(suivant), 2);
  const ecrit = await ecrireLeBloc(supabase, carte.block, carteDe(suivant), userId);
  if (!ecrit.ok) for (const b of nes) await deleteBlock(supabase, b.id);
  return ecrit;
}

/**
 * `suivant` part toujours de `carte.tire` (V5-14) : une carte retouchée ne s'écrit jamais dans le tirage.
 * Écrit les parties du monde qu'un geste change, chacune sous sa version ; un monde à l'ancienne se range d'abord.
 * L'ordre suit `parties` : la première est le verrou (une écriture refusée arrête les suivantes).
 */
export async function ecrireLeMonde(supabase: TypedClient, p: { carte: CarteDuMonde; suivant: GeneratedWorldBlockData; parties: readonly PartieDuMonde[]; userId: string }): Promise<Ecriture> {
  const { carte, suivant } = p;
  if (!carte.pages || !carte.saison) return ranger(supabase, carte, suivant, p.userId);
  for (const partie of p.parties) {
    const ecrit =
      partie === "carte"
        ? await ecrireLeBloc(supabase, carte.block, carteDe(suivant), p.userId)
        : partie === "pages"
          ? await ecrireLeBloc(supabase, carte.pages, pagesDe(suivant), p.userId)
          : await ecrireLeBloc(supabase, carte.saison, saisonDe(suivant), p.userId);
    if (!ecrit.ok) return ecrit;
  }
  return { ok: true };
}

/**
 * V4-43, V4-45, V4-285 — La carte du monde retient une page qui vient de naître : seul le bloc des pages s'écrit.
 * Deux relectures au plus si un autre geste l'a changé entre-temps ; `deja` : la page y est, il n'y a rien à écrire.
 * `changer` ne touche qu'aux listes des pages.
 */
export async function retenirSurLaCarte(
  supabase: TypedClient,
  p: { carte: CarteDuMonde; userId: string; deja: (map: GeneratedWorldBlockData) => boolean; changer: (map: GeneratedWorldBlockData) => GeneratedWorldBlockData }
): Promise<boolean> {
  const r = await retenirLesPages(supabase, p);
  return r.ok;
}

/** Comme `retenirSurLaCarte`, avec la raison d'un refus. */
export async function retenirLesPages(
  supabase: TypedClient,
  p: { carte: CarteDuMonde; userId: string; deja: (map: GeneratedWorldBlockData) => boolean; changer: (map: GeneratedWorldBlockData) => GeneratedWorldBlockData }
): Promise<Ecriture> {
  let carte = p.carte;
  for (let essai = 0; essai < 3; essai++) {
    if (p.deja(carte.tire)) return { ok: true };
    const ecrit = await ecrireLeMonde(supabase, { carte, suivant: p.changer(carte.tire), parties: ["pages"], userId: p.userId });
    if (ecrit.ok || ecrit.reason !== "conflict") return ecrit;
    const relue = (await lireLeMondeEtSesBlocs(supabase, carte.timelineId)).carte;
    if (!relue) return { ok: false, reason: "not_found" };
    carte = relue;
  }
  return { ok: false, reason: "conflict" };
}
