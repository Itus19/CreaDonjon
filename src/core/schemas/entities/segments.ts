import { z } from "zod";

/**
 * Structure des segments narratifs (SCHEMA.md §6, specs/wiki-liens-et-
 * personnages.md §A1). Le contenu est une liste de noeuds types, jamais
 * une chaine balisee ni des decalages : editer un noeud ne touche pas les
 * autres, aucun parsing a l'affichage.
 *
 * V0-06f : les noeuds `em`/`strong`/`code` (exclusifs, un noeud ne pouvait
 * porter qu'un seul style) deviennent des marques combinables sur un noeud
 * texte unique (gras ET italique sur le meme passage, ce que l'ancien
 * modele ne permettait pas). `blockType` distingue paragraphe/titres —
 * c'est un attribut du segment (un segment = un bloc, comme un paragraphe
 * ou un titre dans un editeur de texte riche), pas du contenu inline.
 *
 * V0-06g : `spoiler` est une marque comme les autres, PAS un niveau de
 * visibilite — le texte est bel et bien envoye au client (celui qui le
 * lit y a deja droit), seul l'affichage initial le caviarde jusqu'au clic.
 * Ne remplace jamais `visibility` (la seule chose qui determine ce que le
 * serveur envoie ou non, regle absolue n°4).
 */

export const MARKS = ["bold", "italic", "underline", "strike", "spoiler"] as const;
export type Mark = (typeof MARKS)[number];

const zTextNode = z.object({
  t: z.literal("text"),
  v: z.string(),
  marks: z.array(z.enum(MARKS)).optional(),
});

// kind='rule' cible par cle (survit a la surcharge) ; entity/asset ciblent
// par identifiant. Un seul objet plutot qu'une union discriminee : "t" vaut
// "ref" pour les trois formes, donc le discriminant naturel serait "kind",
// mais garder une forme unique + validation croisee est plus simple a lire.
const zRefNode = z
  .object({
    t: z.literal("ref"),
    kind: z.enum(["entity", "rule", "asset"]),
    id: z.string().optional(),
    key: z.string().optional(),
    label: z.string(),
  })
  .refine((node) => (node.kind === "rule" ? node.key !== undefined : node.id !== undefined), {
    message: "kind='rule' necessite key, entity/asset necessitent id.",
  });

// V3.1-189 (ADR 0079) : une image posee dans le texte, a n'importe quel
// endroit d'une phrase. Le noeud ne porte que l'identifiant du bloc image de
// la meme fiche : adresse, legende, habillage et taille vivent sur ce bloc,
// qui garde sa propre visibilite. Une image que le lecteur ne voit pas est
// retiree du texte cote serveur avant l'envoi (`applyInlineImageVisibility`,
// src/core/images/inlineImage.ts) — jamais seulement masquee.
const zImageNode = z.object({
  t: z.literal("image"),
  blockId: z.string().min(1),
});

export const zSegmentContentNode = z.union([zTextNode, zRefNode, zImageNode]);

/**
 * Texte et mentions seulement, sans image : la forme d'une valeur d'infobox
 * (V3.1-66), qui reutilisait `zSegmentContentNode` avant que l'image n'y
 * entre. Une image n'a rien a faire dans une valeur d'une ligne.
 */
export const zMentionNode = z.union([zTextNode, zRefNode]);
export type MentionNode = z.infer<typeof zMentionNode>;
export type SegmentContentNode = z.infer<typeof zSegmentContentNode>;

// `divider` (V2.1-14) : un trait de separation pose a un endroit choisi du
// recit. C'est un segment a part entiere, pas une marque ni une option de
// bloc — il porte donc sa propre visibilite comme tout segment, et un trait
// qui separe deux parties dont une est masquee disparait avec elle. Seul
// type de segment dont le contenu est vide (voir zSegment ci-dessous).
export const SEGMENT_BLOCK_TYPES = ["paragraph", "h1", "h2", "h3", "h4", "divider"] as const;
export type SegmentBlockType = (typeof SEGMENT_BLOCK_TYPES)[number];

// Alignement (V2-G14, retour utilisateur — bulle de mise en forme) :
// attribut du segment, comme blockType/visibility — un mot aligne
// differemment du reste de son paragraphe n'existe pas dans un traitement
// de texte, jamais une marque inline sur le contenu.
export const SEGMENT_ALIGNS = ["left", "center", "right", "justify"] as const;
export type SegmentAlign = (typeof SEGMENT_ALIGNS)[number];

export const zSegmentVisibility = z
  .object({
    level: z.enum(["public", "players", "gm", "campaign", "user", "private"]),
    scopeId: z.string().nullable(),
  })
  .refine(
    (v) => (v.level === "campaign" || v.level === "user" ? v.scopeId !== null : v.scopeId === null),
    { message: "campaign/user necessitent un scopeId ; les autres niveaux n'en veulent pas." }
  );
export type SegmentVisibility = z.infer<typeof zSegmentVisibility>;

export const zSegment = z
  .object({
    id: z.string().min(1),
    blockType: z.enum(SEGMENT_BLOCK_TYPES),
    visibility: zSegmentVisibility,
    content: z.array(zSegmentContentNode),
    align: z.enum(SEGMENT_ALIGNS).default("left"),
    /**
     * V3.2-81 (ADR 0122, amendement) — un signe distinctif dissimulé dans
     * l'histoire (un tatouage sous un bandage) : qui le VOIT, pas qui le lit
     * (`visibility`). `dc` : ce qu'il faut atteindre pour le trouver.
     */
    concealed: z
      .object({
        dc: z.number().int().min(5).max(30),
        /** V3.2-103 — ce qui le cache, d'après le geste (« sous un bandage »). */
        under: z.string().trim().min(1).max(60).optional(),
      })
      .optional(),
    /**
     * V3.2-103 — un signe distinctif, même en vue : posé par le geste de
     * cacher ou de montrer, pour que la liste de la fiche le garde une fois
     * révélé. Un paragraphe dissimulé en est un sans ce champ.
     */
    distinctive: z.literal(true).optional(),
  })
  // Le contenu vide est reserve au `divider`, et lui est impose : un trait ne
  // se redige pas, et un paragraphe vide reste une erreur de saisie a
  // refuser (regle inchangee depuis V0-06f).
  .refine((segment) => (segment.blockType === "divider" ? segment.content.length === 0 : segment.content.length > 0), {
    message: "Seul un segment divider a un contenu vide, et il n'en accepte pas d'autre.",
  });
export type Segment = z.infer<typeof zSegment>;

export const zNarrativeContent = z.array(zSegment);
export type NarrativeContent = z.infer<typeof zNarrativeContent>;
