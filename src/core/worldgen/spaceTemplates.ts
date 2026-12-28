import { z } from "zod";
import type { RoomExposure } from "../schemas/blocks/rooms";
import { SETTLEMENT_WEALTH } from "../schemas/blocks/settlement";
import { COVER_LEVELS, MAX_SPACE_METRES, type FurnitureSpec, type SpaceTemplate } from "./spacePlan";

/**
 * V3.2-123 (ADR 0132) — les gabarits d'espace : ce qu'une salle commune, une
 * cave ou une rue contient d'ordinaire, et à quelles dimensions.
 *
 * Ce sont des données de jeu, pas du contenu de règles : elles vivent dans le
 * code, comme les archétypes de routine (ADR 0127). Chaque meuble porte son
 * repli de dessin, un caractère et deux couleurs (ADR 0133 §3), et une source
 * de lumière l'indique en mètres (ADR 0078), pour la vue sur le plan
 * (V3.2-139).
 *
 * Le comptoir n'est pas un espace : c'est un meuble de la salle commune et de
 * la boutique.
 */

const zHex = z.string().regex(/^#[0-9a-f]{6}$/);
const zMetres = z.number().positive().max(MAX_SPACE_METRES);
const zRange = z.tuple([zMetres, zMetres]).refine(([a, b]) => a <= b, { message: "Plage inversée." });

export const zFurnitureSpec = z.object({
  landmark: z.string().trim().min(1).max(60),
  size: z.object({ w: zMetres, d: zMetres }),
  blocksSight: z.boolean(),
  cover: z.enum(COVER_LEVELS),
  count: z
    .tuple([z.number().int().min(0), z.number().int().min(0).max(30)])
    .refine(([a, b]) => a <= b, { message: "Plage inversée." })
    .optional(),
  against: z.literal("wall").optional(),
  minWealth: z.enum(SETTLEMENT_WEALTH).optional(),
  glyph: z.object({ char: z.string().refine((c) => [...c].length === 1, { message: "Un seul signe." }), ink: zHex, ground: zHex }).optional(),
  light: z.object({ bright: z.number().min(0).max(30), dim: z.number().min(0).max(30), open: z.boolean().optional() }).optional(),
  /** V4-91 : un tas bas qu'on enjambe, terrain difficile. */
  difficult: z.boolean().optional(),
});

export const zSpaceTemplate = z.object({
  key: z.string().regex(/^[a-z0-9-]{1,40}$/),
  width: zRange,
  depth: zRange,
  furniture: z.array(zFurnitureSpec).max(20),
});

/** Les teintes du repli : encre, fond. */
const BOIS = { ink: "#a0703c", ground: "#2b1d12" } as const;
const PIERRE = { ink: "#a8a89a", ground: "#26261f" } as const;
const FEU = { ink: "#ffb347", ground: "#3a1a08" } as const;
const ETOFFE = { ink: "#c0505e", ground: "#2a1418" } as const;
const METAL = { ink: "#aab4bd", ground: "#1e2226" } as const;
const EAU = { ink: "#5fa8d3", ground: "#10202a" } as const;
const PAILLE = { ink: "#d9c27a", ground: "#2a2410" } as const;
const VERT = { ink: "#6a9a4a", ground: "#16220f" } as const;

type Teinte = { readonly ink: string; readonly ground: string };

/** Un meuble, en une ligne : repère, emprise en mètres, caractère et teinte, puis le reste. */
function meuble(
  landmark: string,
  w: number,
  d: number,
  char: string,
  teinte: Teinte,
  rest: Partial<Omit<FurnitureSpec, "landmark" | "size" | "glyph">> = {},
): FurnitureSpec {
  return { landmark, size: { w, d }, blocksSight: false, cover: "none", glyph: { char, ...teinte }, ...rest };
}

const CHEMINEE_LUMIERE = { bright: 3, dim: 6 } as const;
/** Une lanterne ou un chandelier : moins qu'une torche du SRD (6 m, puis 6 m de pénombre). */
const LANTERNE_LUMIERE = { bright: 3, dim: 3 } as const;
/** V4-187 : une chandelle, un chandelier : une flamme nue, qu'un vent fort souffle (Bourrasque). */
const CHANDELLE_LUMIERE = { bright: 1.5, dim: 1.5, open: true } as const;

export const SPACE_TEMPLATES: readonly SpaceTemplate[] = [
  {
    key: "salle-commune",
    width: [8, 16],
    depth: [6, 12],
    furniture: [
      meuble("le comptoir", 4, 1, "=", BOIS, { cover: "half", against: "wall" }),
      meuble("la cheminée", 2, 1, "&", FEU, { blocksSight: true, cover: "total", against: "wall", light: CHEMINEE_LUMIERE }),
      meuble("une table", 1.5, 1, "π", BOIS, { cover: "half", count: [2, 6] }),
      meuble("un banc", 2, 0.5, "_", BOIS, { count: [1, 4] }),
      meuble("un tonneau", 1, 1, "o", BOIS, { cover: "three_quarters", count: [0, 3], against: "wall" }),
      meuble("une lanterne", 0.5, 0.5, "*", FEU, { count: [1, 2], against: "wall", light: LANTERNE_LUMIERE }),
      meuble("une tapisserie", 2, 0.5, "§", ETOFFE, { against: "wall", minWealth: "reputee" }),
      meuble("une estrade", 3, 2, "□", BOIS, { minWealth: "correcte", count: [0, 1], against: "wall" }),
    ],
  },
  {
    key: "cuisine",
    width: [4.5, 8],
    depth: [4.5, 7],
    furniture: [
      meuble("l'âtre", 2, 1, "&", FEU, { blocksSight: true, cover: "total", against: "wall", light: CHEMINEE_LUMIERE }),
      meuble("la table de travail", 2, 1, "π", BOIS, { cover: "half" }),
      meuble("une étagère", 2, 0.5, "#", BOIS, { blocksSight: true, cover: "three_quarters", count: [1, 2], against: "wall" }),
      meuble("un tonneau", 1, 1, "o", BOIS, { cover: "three_quarters", count: [0, 2], against: "wall" }),
      meuble("un garde-manger", 1.5, 1, "▤", BOIS, { blocksSight: true, cover: "total", count: [0, 1], against: "wall", minWealth: "correcte" }),
    ],
  },
  {
    key: "chambre",
    width: [4, 6],
    depth: [4, 5.5],
    furniture: [
      meuble("le lit", 2, 1.5, "▬", ETOFFE, { cover: "half", against: "wall" }),
      meuble("un coffre", 1, 0.5, "■", BOIS, { cover: "half", against: "wall" }),
      meuble("une chaise", 0.5, 0.5, "h", BOIS, { count: [0, 1] }),
      meuble("une armoire", 1.5, 0.5, "▥", BOIS, { blocksSight: true, cover: "three_quarters", against: "wall", minWealth: "correcte" }),
      meuble("une chandelle", 0.5, 0.5, "*", FEU, { against: "wall", light: CHANDELLE_LUMIERE }),
    ],
  },
  {
    key: "cave",
    width: [4, 10],
    depth: [4, 8],
    furniture: [
      meuble("un tonneau", 1, 1, "o", BOIS, { cover: "three_quarters", count: [2, 8], against: "wall" }),
      meuble("une caisse", 1, 1, "▫", BOIS, { cover: "half", count: [1, 4] }),
      meuble("un casier à bouteilles", 2, 0.5, "#", BOIS, { blocksSight: true, cover: "three_quarters", count: [0, 2], against: "wall", minWealth: "correcte" }),
      meuble("un pilier", 0.5, 0.5, "I", PIERRE, { blocksSight: true, cover: "three_quarters", count: [0, 2] }),
    ],
  },
  {
    key: "atelier",
    width: [5, 10],
    depth: [4, 8],
    furniture: [
      meuble("l'établi", 2.5, 1, "π", BOIS, { cover: "half", against: "wall" }),
      meuble("un râtelier à outils", 2, 0.5, "‡", METAL, { against: "wall" }),
      meuble("une caisse", 1, 1, "▫", BOIS, { cover: "half", count: [1, 3] }),
      meuble("un tas de matériaux", 1.5, 1.5, "%", PAILLE, { blocksSight: true, cover: "three_quarters", count: [0, 1] }),
      meuble("une lanterne", 0.5, 0.5, "*", FEU, { against: "wall", light: LANTERNE_LUMIERE }),
    ],
  },
  {
    key: "forge",
    width: [5, 9],
    depth: [5, 8],
    furniture: [
      meuble("le foyer", 2, 2, "&", FEU, { blocksSight: true, cover: "total", against: "wall", light: { bright: 4.5, dim: 4.5 } }),
      meuble("l'enclume", 1, 0.5, "⊥", METAL, { cover: "half" }),
      meuble("le baquet", 1, 1, "~", EAU, { cover: "half" }),
      meuble("un râtelier à outils", 2, 0.5, "‡", METAL, { against: "wall" }),
      meuble("un tas de charbon", 1.5, 1, "%", PIERRE, { cover: "half", against: "wall", difficult: true }),
    ],
  },
  {
    key: "boutique",
    width: [4, 9],
    depth: [4, 7],
    furniture: [
      meuble("le comptoir", 3, 1, "=", BOIS, { cover: "half", against: "wall" }),
      meuble("une étagère", 2, 0.5, "#", BOIS, { blocksSight: true, cover: "three_quarters", count: [1, 3], against: "wall" }),
      meuble("un étal", 1.5, 1, "π", BOIS, { cover: "half", count: [0, 2] }),
      meuble("un coffre", 1, 0.5, "■", BOIS, { cover: "half", against: "wall" }),
      meuble("une vitrine", 1.5, 0.5, "▢", METAL, { cover: "half", against: "wall", minWealth: "reputee" }),
    ],
  },
  {
    key: "entrepot",
    width: [8, 20],
    depth: [6, 14],
    furniture: [
      meuble("une caisse", 1, 1, "▫", BOIS, { cover: "half", count: [3, 10] }),
      meuble("une pile de sacs", 2, 1.5, "%", PAILLE, { blocksSight: true, cover: "three_quarters", count: [1, 4] }),
      meuble("un tonneau", 1, 1, "o", BOIS, { cover: "three_quarters", count: [1, 6], against: "wall" }),
      meuble("un pilier", 0.5, 0.5, "I", BOIS, { blocksSight: true, cover: "three_quarters", count: [0, 4] }),
    ],
  },
  {
    key: "nef",
    width: [8, 20],
    depth: [12, 30],
    furniture: [
      meuble("l'autel", 2, 1, "+", PIERRE, { cover: "half", against: "wall" }),
      meuble("un banc", 3, 0.5, "_", BOIS, { cover: "half", count: [4, 12] }),
      meuble("une colonne", 1, 1, "O", PIERRE, { blocksSight: true, cover: "three_quarters", count: [2, 6] }),
      meuble("un chandelier", 0.5, 0.5, "*", FEU, { count: [2, 4], against: "wall", light: { ...LANTERNE_LUMIERE, open: true } }),
      meuble("une statue", 1, 1, "Ω", PIERRE, { blocksSight: true, cover: "three_quarters", against: "wall", minWealth: "correcte" }),
    ],
  },
  {
    key: "cour",
    width: [6, 16],
    depth: [6, 14],
    furniture: [
      meuble("le puits", 1.5, 1.5, "◎", PIERRE, { cover: "half", count: [0, 1] }),
      meuble("une charrette", 2.5, 1.5, "Ж", BOIS, { cover: "half", count: [0, 1] }),
      meuble("un tas de bois", 2, 1, "%", BOIS, { cover: "three_quarters", against: "wall" }),
      meuble("un abreuvoir", 2, 0.5, "~", EAU, { cover: "half", count: [0, 1], against: "wall" }),
    ],
  },
  {
    key: "ecurie",
    width: [6, 14],
    depth: [5.5, 9],
    furniture: [
      meuble("une stalle", 2, 3, "Π", BOIS, { cover: "half", count: [2, 6], against: "wall" }),
      meuble("une auge", 1.5, 0.5, "~", EAU, { cover: "half" }),
      meuble("une botte de foin", 1.5, 1, "%", PAILLE, { blocksSight: true, cover: "three_quarters", count: [1, 3] }),
      meuble("une lanterne", 0.5, 0.5, "*", FEU, { against: "wall", light: LANTERNE_LUMIERE }),
    ],
  },
  {
    key: "rue",
    width: [20, 40],
    depth: [5, 9],
    furniture: [
      meuble("un étal", 2, 1, "π", BOIS, { cover: "half", count: [0, 4], against: "wall" }),
      meuble("une charrette", 2.5, 1.5, "Ж", BOIS, { cover: "half", count: [0, 2] }),
      meuble("un tonneau", 1, 1, "o", BOIS, { cover: "three_quarters", count: [1, 3], against: "wall" }),
      meuble("un réverbère", 0.5, 0.5, "¡", FEU, { count: [1, 3], against: "wall", minWealth: "reputee", light: { bright: 4.5, dim: 4.5 } }),
    ],
  },
  {
    key: "ruelle",
    width: [12, 30],
    depth: [2, 3.5],
    furniture: [
      meuble("une caisse", 1, 1, "▫", BOIS, { cover: "half", count: [1, 3], against: "wall" }),
      meuble("un tas d'ordures", 1, 0.5, "%", VERT, { cover: "half", count: [0, 2], against: "wall", difficult: true }),
    ],
  },
  {
    key: "place",
    width: [20, 40],
    depth: [20, 40],
    furniture: [
      meuble("la fontaine", 3, 3, "◎", EAU, { cover: "half" }),
      meuble("un étal", 2, 1, "π", BOIS, { cover: "half", count: [2, 8] }),
      meuble("un arbre", 1, 1, "♣", VERT, { blocksSight: true, cover: "three_quarters", count: [0, 3] }),
      meuble("une charrette", 2.5, 1.5, "Ж", BOIS, { cover: "half", count: [0, 2] }),
      meuble("un réverbère", 0.5, 0.5, "¡", FEU, { count: [2, 4], minWealth: "reputee", light: { bright: 4.5, dim: 4.5 } }),
    ],
  },
  {
    key: "quai",
    width: [20, 40],
    depth: [6, 12],
    furniture: [
      meuble("une bitte d'amarrage", 0.5, 0.5, "ı", METAL, { count: [2, 5], against: "wall" }),
      meuble("une caisse", 1, 1, "▫", BOIS, { cover: "half", count: [2, 6] }),
      meuble("un tonneau", 1, 1, "o", BOIS, { cover: "three_quarters", count: [1, 4] }),
      meuble("un tas de filets", 1.5, 1, "≈", PAILLE, { cover: "half", count: [0, 2], against: "wall", difficult: true }),
    ],
  },
  // V4-43 — les lieux d'aventure : rien n'y brûle, personne n'y entretient plus rien.
  {
    key: "crypte",
    width: [5, 12],
    depth: [5, 14],
    furniture: [
      meuble("un gisant", 2, 1, "▬", PIERRE, { cover: "half", count: [2, 6] }),
      meuble("une colonne", 1, 1, "O", PIERRE, { blocksSight: true, cover: "three_quarters", count: [0, 4] }),
      meuble("une niche", 1, 0.5, "∩", PIERRE, { cover: "half", count: [1, 4], against: "wall" }),
      meuble("un tas de gravats", 1.5, 1, "%", PIERRE, { cover: "half", count: [0, 2], difficult: true }),
    ],
  },
  {
    key: "galerie",
    width: [12, 30],
    depth: [2, 4],
    furniture: [
      meuble("un étai", 0.5, 0.5, "I", BOIS, { cover: "half", count: [2, 6], against: "wall" }),
      meuble("un tas de déblais", 1.5, 1, "%", PIERRE, { cover: "half", count: [1, 3], against: "wall", difficult: true }),
      meuble("un wagonnet renversé", 1.5, 1, "□", METAL, { cover: "three_quarters", count: [0, 1] }),
    ],
  },
  {
    key: "salle-ruinee",
    width: [5, 14],
    depth: [5, 10],
    furniture: [
      meuble("une poutre tombée", 3, 0.5, "/", BOIS, { cover: "half", count: [0, 2] }),
      meuble("un tas de gravats", 1.5, 1.5, "%", PIERRE, { cover: "half", count: [1, 4], difficult: true }),
      meuble("un pan de mur", 2, 0.5, "#", PIERRE, { blocksSight: true, cover: "total", count: [0, 2] }),
      meuble("un meuble brisé", 1.5, 1, "π", BOIS, { cover: "half", count: [1, 3] }),
    ],
  },
  {
    key: "cour-ruinee",
    width: [10, 24],
    depth: [8, 20],
    furniture: [
      meuble("un pan de mur", 3, 0.5, "#", PIERRE, { blocksSight: true, cover: "total", count: [1, 3] }),
      meuble("un tas de gravats", 2, 1.5, "%", PIERRE, { cover: "half", count: [1, 4], difficult: true }),
      meuble("des ronces", 2, 1.5, "♣", VERT, { cover: "half", count: [1, 4], difficult: true }),
    ],
  },
  {
    key: "piece",
    width: [3, 7],
    depth: [3, 6],
    furniture: [
      meuble("une table", 1.5, 1, "π", BOIS, { cover: "half" }),
      meuble("une chaise", 0.5, 0.5, "h", BOIS, { count: [1, 3] }),
      meuble("un coffre", 1, 0.5, "■", BOIS, { cover: "half", count: [0, 1], against: "wall" }),
      meuble("une chandelle", 0.5, 0.5, "*", FEU, { against: "wall", light: CHANDELLE_LUMIERE }),
    ],
  },
];

export type SpaceKind = string;

const BY_KEY = new Map(SPACE_TEMPLATES.map((t) => [t.key, t]));

/** Les mots d'un nom de pièce qui disent son genre (sans accents, en minuscules). */
const KIND_WORDS: Record<string, string> = {
  salle: "salle-commune",
  commune: "salle-commune",
  taverne: "salle-commune",
  auberge: "salle-commune",
  cuisine: "cuisine",
  cuisines: "cuisine",
  chambre: "chambre",
  chambres: "chambre",
  dortoir: "chambre",
  cave: "cave",
  cellier: "cave",
  atelier: "atelier",
  forge: "forge",
  boutique: "boutique",
  echoppe: "boutique",
  magasin: "boutique",
  entrepot: "entrepot",
  reserve: "entrepot",
  grange: "entrepot",
  nef: "nef",
  chapelle: "nef",
  temple: "nef",
  sanctuaire: "nef",
  cour: "cour",
  jardin: "cour",
  ecurie: "ecurie",
  ecuries: "ecurie",
  etable: "ecurie",
  rue: "rue",
  avenue: "rue",
  ruelle: "ruelle",
  impasse: "ruelle",
  venelle: "ruelle",
  place: "place",
  marche: "place",
  quai: "quai",
  quais: "quai",
  port: "quai",
  ponton: "quai",
};

/** Le genre qu'un nom de pièce suggère (« La cave voûtée » : `cave`), ou `null`. Le premier mot reconnu l'emporte. */
export function spaceKindOf(name: string): SpaceKind | null {
  const words = name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z]+/);
  for (const w of words) {
    const kind = KIND_WORDS[w];
    if (kind) return kind;
  }
  return null;
}

/**
 * Le gabarit d'une pièce : le genre donné s'il est connu, sinon celui que son
 * nom suggère, sinon une cour dehors et une pièce ordinaire ailleurs.
 */
export function spaceTemplateFor(room: { name: string; kind?: SpaceKind; exposure?: RoomExposure }): SpaceTemplate {
  const fromKind = room.kind ? BY_KEY.get(room.kind) : undefined;
  if (fromKind) return fromKind;
  const fromName = spaceKindOf(room.name);
  if (fromName) return BY_KEY.get(fromName)!;
  return BY_KEY.get(room.exposure === "outdoor" ? "cour" : "piece")!;
}
