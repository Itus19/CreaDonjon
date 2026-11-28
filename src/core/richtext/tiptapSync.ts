import {
  MARKS,
  SEGMENT_ALIGNS,
  type Mark,
  type Segment,
  type SegmentAlign,
  type SegmentBlockType,
  type SegmentContentNode,
} from "../schemas/entities/segments";

/**
 * Conversion pure entre `Segment[]` (SCHEMA.md §6) et la forme JSON d'un
 * document ProseMirror/Tiptap (doc > blocs > noeuds inline). Volontairement
 * independant de `@tiptap/*` (regle absolue n°14 : `src/core` n'importe
 * rien d'une bibliotheque d'interface) — ce module ne connait qu'une forme
 * structurelle minimale, le composant React (`components/entities/...`)
 * fait le pont avec l'instance Tiptap reelle via `editor.getJSON()`.
 *
 * Un segment = un bloc (un paragraphe ou un titre), jamais un fragment
 * inline : la visibilite (SCHEMA.md §7.1) reste a la granularite du bloc,
 * portee par les attributs `visibilityLevel`/`visibilityScopeId` du noeud
 * de bloc plutot que par une marque sur le texte.
 */

export interface InlineNodeJSON {
  type: string;
  text?: string;
  marks?: { type: string }[];
  /** `id`/`key` : `null` possible (attribut Tiptap toujours present pour `refMention`, meme quand non utilise — voir `RefMention.addAttributes`, extensions.ts), jamais transmis tel quel a `SegmentContentNode` (optional, pas nullable). */
  attrs?: { kind?: string; id?: string | null; key?: string | null; label?: string; blockId?: string | null };
}

export interface BlockNodeJSON {
  type: string;
  attrs?: {
    level?: number;
    segmentId?: string;
    visibilityLevel?: string;
    visibilityScopeId?: string | null;
    align?: string;
    /** V3.2-81 : la difficulté d'un paragraphe dissimulé, absente sinon. */
    concealDc?: number | null;
    /** V3.2-103 : ce qui cache ce paragraphe dissimulé (« sous un bandage »). */
    concealUnder?: string | null;
    /** V3.2-103 : un signe distinctif, même en vue. */
    distinctive?: boolean;
  };
  content?: InlineNodeJSON[];
}

export interface DocJSON {
  type: "doc";
  content: BlockNodeJSON[];
}

const HEADING_LEVEL_BY_BLOCK_TYPE: Partial<Record<SegmentBlockType, number>> = { h1: 1, h2: 2, h3: 3, h4: 4 };
const BLOCK_TYPE_BY_HEADING_LEVEL: Record<number, SegmentBlockType> = { 1: "h1", 2: "h2", 3: "h3", 4: "h4" };
const VISIBILITY_LEVELS = ["public", "players", "gm", "campaign", "user", "private"] as const;

let idCounter = 0;
function freshSegmentId(): string {
  idCounter += 1;
  return `s${Date.now().toString(36)}${idCounter}`;
}

function isMark(value: string): value is Mark {
  return (MARKS as readonly string[]).includes(value);
}

function isVisibilityLevel(value: string): value is (typeof VISIBILITY_LEVELS)[number] {
  return (VISIBILITY_LEVELS as readonly string[]).includes(value);
}

function isSegmentAlign(value: string): value is SegmentAlign {
  return (SEGMENT_ALIGNS as readonly string[]).includes(value);
}

export function docToSegments(doc: DocJSON): Segment[] {
  const seenIds = new Set<string>();

  return doc.content.map((node): Segment => {
    const blockType: SegmentBlockType =
      node.type === "horizontalRule"
        ? "divider"
        : node.type === "heading" && node.attrs?.level
          ? (BLOCK_TYPE_BY_HEADING_LEVEL[node.attrs.level] ?? "paragraph")
          : "paragraph";

    let id = node.attrs?.segmentId;
    if (!id || seenIds.has(id)) id = freshSegmentId();
    seenIds.add(id);

    const rawLevel = node.attrs?.visibilityLevel;
    const level = rawLevel && isVisibilityLevel(rawLevel) ? rawLevel : "public";
    const scopeId = level === "campaign" || level === "user" ? (node.attrs?.visibilityScopeId ?? null) : null;

    const rawAlign = node.attrs?.align;
    const align: SegmentAlign = rawAlign && isSegmentAlign(rawAlign) ? rawAlign : "left";

    const content: SegmentContentNode[] = (node.content ?? [])
      .map((inline): SegmentContentNode | null => {
        if (inline.type === "text" && inline.text !== undefined) {
          const marks = (inline.marks ?? []).map((m) => m.type).filter(isMark);
          return marks.length > 0 ? { t: "text", v: inline.text, marks } : { t: "text", v: inline.text };
        }
        if (inline.type === "refMention" && inline.attrs) {
          // `RefMention` (extensions.ts) defaut id/key a `null` (attribut
          // Tiptap toujours present) mais `zRefNode` les veut `optional()`,
          // jamais `nullable()` (id/key absent = undefined, pas null) — sans
          // cette conversion, le noeud NON utilise (id pour une regle, key
          // pour une entite) envoie `null` et fait echouer la validation Zod
          // a la sauvegarde (404/400 silencieux, bug reel trouve en testant
          // "Lier à la Fiche", V2.1-1).
          return {
            t: "ref",
            kind: (inline.attrs.kind as "entity" | "rule" | "asset" | undefined) ?? "entity",
            id: inline.attrs.id ?? undefined,
            key: inline.attrs.key ?? undefined,
            label: inline.attrs.label ?? "",
          };
        }
        // V3.1-189 : une image posee dans la phrase. Sans bloc vise, le noeud
        // ne designe rien : on l'ecarte plutot que d'ecrire un noeud invalide.
        if (inline.type === "inlineImage") {
          const blockId = inline.attrs?.blockId;
          return blockId ? { t: "image", blockId } : null;
        }
        return null;
      })
      .filter((n): n is SegmentContentNode => n !== null);

    const rawDc = node.attrs?.concealDc;
    const concealDc = typeof rawDc === "number" && Number.isInteger(rawDc) && rawDc >= 5 && rawDc <= 30 && blockType !== "divider" ? rawDc : null;
    const rawUnder = node.attrs?.concealUnder;
    const concealUnder = typeof rawUnder === "string" && rawUnder.trim().length > 0 ? rawUnder.trim().slice(0, 60) : null;
    const distinctive = node.attrs?.distinctive === true && blockType !== "divider";

    return {
      id,
      blockType,
      visibility: { level, scopeId },
      ...(concealDc !== null ? { concealed: { dc: concealDc, ...(concealUnder !== null ? { under: concealUnder } : {}) } } : {}),
      ...(distinctive ? { distinctive: true as const } : {}),
      // Un paragraphe vide garde un noeud texte vide (l'editeur en cree
      // legitimement en cours de frappe) ; un `divider` n'en veut aucun — le
      // schema refuse l'un comme l'autre dans le sens inverse.
      content: blockType === "divider" ? [] : content.length > 0 ? content : [{ t: "text", v: "" }],
      align,
    };
  });
}

export function segmentsToDoc(segments: Segment[]): DocJSON {
  return {
    type: "doc",
    content: segments.map((segment): BlockNodeJSON => {
      const attrs = {
        segmentId: segment.id,
        visibilityLevel: segment.visibility.level,
        visibilityScopeId: segment.visibility.scopeId,
        align: segment.align,
        ...(segment.concealed ? { concealDc: segment.concealed.dc } : {}),
        ...(segment.concealed?.under ? { concealUnder: segment.concealed.under } : {}),
        ...(segment.distinctive ? { distinctive: true } : {}),
      };
      // Le trait est un noeud vide : jamais de cle `content`, meme a [] —
      // ProseMirror refuse un contenu sur un noeud atomique.
      if (segment.blockType === "divider") return { type: "horizontalRule", attrs };

      const level = HEADING_LEVEL_BY_BLOCK_TYPE[segment.blockType];
      const content = segment.content
        .map((node): InlineNodeJSON | null => {
          if (node.t === "text") {
            if (node.v === "") return null;
            return {
              type: "text",
              text: node.v,
              ...(node.marks && node.marks.length > 0 ? { marks: node.marks.map((m) => ({ type: m })) } : {}),
            };
          }
          if (node.t === "image") return { type: "inlineImage", attrs: { blockId: node.blockId } };
          return { type: "refMention", attrs: { kind: node.kind, id: node.id, key: node.key, label: node.label } };
        })
        .filter((n): n is InlineNodeJSON => n !== null);

      return {
        type: level ? "heading" : "paragraph",
        attrs: { ...(level ? { level } : {}), ...attrs },
        content,
      };
    }),
  };
}
