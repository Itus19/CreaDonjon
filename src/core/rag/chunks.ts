import { fenceUntrustedData } from "../ai/promptSafety";
import { nodeText } from "../richtext/nodeText";
import { zTextBlockData } from "../schemas/blocks/text";
import type { Segment } from "../schemas/entities/segments";
import { canSee } from "../visibility";
import type { VisibilityContext, VisibilityLevel, Viewer } from "../visibility";

/**
 * V3.2-261 (ADR 0143) — Le découpage du wiki pour la recherche sémantique.
 *
 * Le chunking est déjà fait par le modèle de données (SCHEMA.md §17) : un
 * chunk regroupe des paragraphes voisins d'un même bloc texte qui ont la même
 * visibilité. La visibilité est recopiée sur le chunk, sinon la recherche
 * vectorielle contournerait toutes les permissions ; et parce qu'un paragraphe
 * public peut vivre dans un bloc réservé au MJ, c'est la visibilité COMMUNE au
 * bloc et au paragraphe. `sourceId` est l'identifiant du BLOC : la recherche
 * revérifie le bloc vivant avant de rendre quoi que ce soit
 * (`keepVisibleChunks`).
 */

/**
 * `entity_summary` reste permis par la base mais n'est plus produit : le
 * résumé des fiches a quitté `entities` pour les blocs (migration
 * 20260801120001). Seuls les paragraphes des blocs texte sont indexés.
 */
export type ChunkSourceKind = "entity_summary" | "narrative_segment";

export interface ChunkVisibility {
  level: VisibilityLevel;
  scopeId: string | null;
}

export interface WikiChunk {
  sourceKind: ChunkSourceKind;
  /** Le bloc qui porte les paragraphes. */
  sourceId: string;
  entityId: string;
  content: string;
  visibility: ChunkVisibility;
}

/** Environ 300 jetons : assez pour un sens, assez peu pour en citer plusieurs. */
export const CHUNK_MAX_CHARS = 1200;

interface ChunkEntity {
  id: string;
  name: string;
}

interface ChunkBlock {
  id: string;
  blockType: string;
  data: unknown;
  visibility: ChunkVisibility;
}

function segmentText(segment: Segment): string {
  return segment.content.map(nodeText).join("").trim();
}

function sameVisibility(a: ChunkVisibility, b: ChunkVisibility): boolean {
  return a.level === b.level && a.scopeId === b.scopeId;
}

/**
 * Le niveau qui laisse lire exactement ceux qui voient le bloc ET le
 * paragraphe, pour que la RLS de `chunks` (lecture directe par l'API) ne
 * montre jamais plus que le wiki. `null` quand aucun niveau ne dit cette
 * intersection (un paragraphe de campagne dans un bloc MJ : un MJ d'une autre
 * campagne voit l'un, un joueur de la campagne l'autre) : le passage reste
 * hors de l'index.
 *
 * Ce que voit `gm` est inclus dans ce que voit `players` (MJ et
 * administrateurs sont membres), de même `campaign` et `user`.
 */
export function visibiliteCommune(bloc: ChunkVisibility, paragraphe: ChunkVisibility): ChunkVisibility | null {
  if (bloc.level === "private" || paragraphe.level === "private") return null;
  if (bloc.level === "public") return paragraphe;
  if (paragraphe.level === "public") return bloc;
  if (sameVisibility(bloc, paragraphe)) return bloc;
  if (bloc.level === "players") return paragraphe;
  if (paragraphe.level === "players") return bloc;
  return null;
}

/**
 * Les chunks voulus pour une fiche. Ce qui n'y entre jamais : un paragraphe
 * dissimulé (ADR 0122 : qui le VOIT dans l'histoire ne se résout pas par un
 * niveau de visibilité, il reste hors de l'index), un paragraphe `private`
 * (sa résolution demande un auteur que le chunk ne porte pas) ou dont la
 * visibilité ne se combine pas avec celle du bloc (`visibiliteCommune`), les
 * traits et les blocs qui ne sont pas du texte. Le chunk porte la visibilité
 * commune au bloc et au paragraphe.
 */
export function wikiChunks(entity: ChunkEntity, blocks: readonly ChunkBlock[]): WikiChunk[] {
  const out: WikiChunk[] = [];

  const prefix = `${entity.name} — `;
  for (const block of blocks) {
    if (block.blockType !== "text") continue;
    const parsed = zTextBlockData.safeParse(block.data);
    if (!parsed.success) continue;

    // Une passe : chaque paragraphe rejoint le groupe courant s'il a la même
    // visibilité et que le groupe reste sous la borne ; sinon il en ouvre un.
    // Un paragraphe écarté (dissimulé, privé) ferme le groupe : deux passages
    // qu'il séparait ne se recollent pas par-dessus lui.
    const groups: Array<{ texts: string[]; length: number; visibility: ChunkVisibility }> = [];
    let open = false;
    for (const segment of parsed.data.segments) {
      if (segment.blockType === "divider") continue;
      if (segment.concealed || segment.visibility.level === "private") {
        open = false;
        continue;
      }
      const text = segmentText(segment);
      if (!text) continue;
      const visibility = visibiliteCommune(block.visibility, { level: segment.visibility.level, scopeId: segment.visibility.scopeId });
      if (!visibility) {
        open = false;
        continue;
      }
      const last = groups[groups.length - 1];
      if (open && last && sameVisibility(last.visibility, visibility) && last.length + text.length + 1 <= CHUNK_MAX_CHARS) {
        last.texts.push(text);
        last.length += text.length + 1;
      } else {
        groups.push({ texts: [text], length: prefix.length + text.length, visibility });
        open = true;
      }
    }
    for (const g of groups) {
      out.push({ sourceKind: "narrative_segment", sourceId: block.id, entityId: entity.id, content: prefix + g.texts.join("\n"), visibility: g.visibility });
    }
  }
  return out;
}

export interface ChunkCandidate {
  id: string;
  sourceKind: ChunkSourceKind;
  sourceId: string;
  content: string;
  visibility: ChunkVisibility;
}

export interface LiveBlock {
  entityId: string;
  visibility: ChunkVisibility;
}

/**
 * Ce que la recherche peut rendre à ce lecteur, dans l'ordre reçu. Un chunk
 * passe si le lecteur voit le chunk ET, pour des paragraphes, le bloc vivant
 * qui les porte ; un bloc disparu depuis l'indexation ne rend rien.
 * `knownEntityIds` : les fiches que le lecteur connaît (brouillard du solo,
 * ADR 0117) ; `null` pour ne pas borner.
 */
export function keepVisibleChunks(
  candidates: readonly ChunkCandidate[],
  viewer: Viewer,
  ctx: VisibilityContext,
  liveBlocks: ReadonlyMap<string, LiveBlock>,
  knownEntityIds: ReadonlySet<string> | null,
): Array<ChunkCandidate & { entityId: string }> {
  const out: Array<ChunkCandidate & { entityId: string }> = [];
  for (const c of candidates) {
    if (!canSee({ ...c.visibility, createdBy: null }, viewer, ctx)) continue;
    // Seuls les paragraphes d'un bloc vivant passent ; une autre source n'est pas produite par l'index.
    if (c.sourceKind !== "narrative_segment") continue;
    const block = liveBlocks.get(c.sourceId);
    if (!block || !canSee({ ...block.visibility, createdBy: null }, viewer, ctx)) continue;
    if (knownEntityIds && !knownEntityIds.has(block.entityId)) continue;
    out.push({ ...c, entityId: block.entityId });
  }
  return out;
}

/**
 * La part du prompt qui porte les passages trouvés, encadrée comme de la
 * donnée (règle 10) et bornée en caractères : on prend dans l'ordre de
 * pertinence, et on s'arrête au premier passage qui ferait déborder.
 * `fence` : le contexte du tour solo passe `fenceDataOnly`, sa consigne
 * étant dite une fois en tête du message (V3.2-102).
 */
export function ragContextPart(passages: readonly string[], maxChars: number, fence: (label: string, content: string) => string = fenceUntrustedData): string | null {
  const lines: string[] = [];
  let used = 0;
  for (const p of passages) {
    const line = `- ${p}`;
    const cost = line.length + (lines.length > 0 ? 1 : 0);
    if (used + cost > maxChars) break;
    lines.push(line);
    used += cost;
  }
  return lines.length > 0 ? fence("wiki-pertinent", lines.join("\n")) : null;
}
