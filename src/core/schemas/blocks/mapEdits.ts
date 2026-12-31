import { z } from "zod";
import { BIOMES } from "../../worldgen/biomes";
import { METIERS_DE_CAMPAGNE, SOL } from "../../worldgen/contree/codes";
import { zWorldLink, zWorldSite } from "../../worldgen/world";
import { zMapElementRef } from "../mapElementRef";

/**
 * V5-14 (ADR 0222, points 6 à 9 ; specs/generation-du-monde.md §12.5) —
 * « Retouches de la carte » : ce que le MJ change au tirage, à trois paliers.
 * Le tirage n'est jamais modifié : les retouches se rejouent par-dessus à
 * chaque lecture (`worldgen/retouches/`), dans l'ordre de la liste, et en
 * retirer une rend le tirage d'origine.
 *
 * Un seul type de bloc : sur la fiche de la frise pour le Monde, sur la page
 * de la ville pour sa contrée et son plan. Toujours réservé au MJ.
 *
 * Chaque retouche s'ancre à un endroit (un identifiant de la carte, une case
 * du quadrillage d'un kilomètre, un point en mètres depuis le centre de la
 * ville), jamais à un rang dans un tirage. Ce que le serveur a lu sur la carte
 * en la posant (le pays d'une ville neuve, sa route) est gardé avec elle :
 * l'appliquer ne demande plus de relire la carte.
 */
export const RETOUCHES_MAX = 400;
export const OCTETS_MAX = 64_000;
export const CASES_PAR_PINCEAU = 200;
/** La version de tirage sous laquelle le bloc est né ; elle monte quand un palier se tire autrement. */
export const TIRAGE_DE_LA_CARTE = 1;

const zIdDeCarte = z.string().min(1).max(64);
const zNom = z.string().trim().min(1).max(120);
/** Un numéro de cellule, un indice de case : des entiers qu'une carte ne dépasse jamais. */
const zIndice = z.number().int().min(0).max(100_000);
const zCase = z.object({ i: zIndice, j: zIndice });
const zCases = z.array(zCase).min(1).max(CASES_PAR_PINCEAU);
/** Un point de la carte, en dixièmes d'unité (`COORD_SCALE`), comme dans la géométrie. */
const zPointDeCarte = z.object({ x: z.number().int(), y: z.number().int() });
const zMetres = z.number().min(-5_000).max(5_000);
const zPointDeVille = z.object({ x: zMetres, y: zMetres });

const commun = {
  id: z.string().regex(/^[a-z0-9-]{4,40}$/),
  /** Le jour de jeu où le MJ l'a posée ; `annee` date une ruine ou une fondation. */
  jour: z.number().int().min(0),
  annee: z.number().int(),
  note: z.string().trim().max(200).optional(),
};
const zSurLaCarte = z.object({ siteId: zIdDeCarte, km: z.number().positive().max(100_000) });

const zVilleAjoutee = z.object({
  site: zWorldSite,
  /** Le chemin qui la relie à la ville la plus proche ; absent, elle est seule au monde (une île). */
  lien: zWorldLink.omit({ a: true }).optional(),
});

export const zRetoucheDuMonde = z.discriminatedUnion("op", [
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("ville-ajouter"), cible: zPointDeCarte, valeur: zVilleAjoutee }),
  /** `ruine` : ce qu'il faut pour en faire un lieu d'aventure. `avant` : ce que disait sa page, pour l'y remettre. */
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("ville-retirer"), cible: z.object({ siteId: zIdDeCarte }), valeur: z.object({ ruine: z.object({ ancre: zSurLaCarte, place: zCase }).optional(), avant: z.number().int().min(0).optional() }) }),
  /** `facteurs` : de combien chacun de ses chemins s'allonge ou se raccourcit, par ville voisine. */
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("ville-deplacer"), cible: z.object({ siteId: zIdDeCarte }), valeur: zPointDeCarte.extend({ facteurs: z.record(zIdDeCarte, z.number().positive().max(1_000)) }) }),
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("ville-renommer"), cible: z.object({ siteId: zIdDeCarte }), valeur: z.object({ nom: zNom, avant: zNom.optional() }) }),
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("lien-ajouter"), cible: z.object({ a: zIdDeCarte, b: zIdDeCarte }), valeur: zWorldLink.pick({ kind: true, distanceKm: true }) }),
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("lien-retirer"), cible: z.object({ a: zIdDeCarte, b: zIdDeCarte }) }),
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("lieu-ajouter"), cible: zCase, valeur: z.object({ genre: z.number().int().min(0).max(8), nom: zNom, ancre: zSurLaCarte }) }),
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("lieu-retirer"), cible: z.object({ lieuId: z.string().min(1).max(160) }) }),
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("lieu-deplacer"), cible: z.object({ lieuId: z.string().min(1).max(160) }), valeur: z.object({ place: zCase, km: z.number().positive().max(100_000) }) }),
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("lieu-renommer"), cible: z.object({ lieuId: z.string().min(1).max(160) }), valeur: z.object({ nom: zNom }) }),
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("biome-peindre"), cible: z.object({ cellules: z.array(zIndice).min(1).max(CASES_PAR_PINCEAU) }), valeur: z.object({ biome: z.enum(BIOMES) }) }),
  /** La terre reste de la terre : la hauteur d'Azgaar commence à 20, et les côtes ne bougent pas. */
  z.object({ ...commun, palier: z.literal("monde"), op: z.literal("hauteur-peindre"), cible: z.object({ cellules: z.array(zIndice).min(1).max(CASES_PAR_PINCEAU) }), valeur: z.object({ hauteur: z.number().int().min(20).max(100) }) }),
]);
export type RetoucheDuMonde = z.infer<typeof zRetoucheDuMonde>;

/** Ce qu'un pinceau peut poser dans une case de la contrée : tout ce qui n'est ni l'eau, ni le vide. */
export const SOLS_A_PEINDRE = ["champ", "pature", "verger", "bois", "lande", "marais", "roche", "sable", "neige"] as const satisfies readonly (keyof typeof SOL)[];

export const zRetoucheDeContree = z.discriminatedUnion("op", [
  z.object({ ...commun, palier: z.literal("contree"), op: z.literal("habitat-ajouter"), cible: zCase, valeur: z.object({ genre: z.enum(["village", "hameau"]), population: z.number().int().min(10).max(1_000), metier: z.enum(METIERS_DE_CAMPAGNE) }) }),
  z.object({ ...commun, palier: z.literal("contree"), op: z.literal("habitat-retirer"), cible: zCase }),
  z.object({ ...commun, palier: z.literal("contree"), op: z.literal("sol-peindre"), cible: z.object({ cases: zCases }), valeur: z.object({ sol: z.enum(SOLS_A_PEINDRE) }) }),
  z.object({ ...commun, palier: z.literal("contree"), op: z.literal("chemin-ajouter"), cible: z.object({ cases: zCases }) }),
  z.object({ ...commun, palier: z.literal("contree"), op: z.literal("chemin-retirer"), cible: z.object({ cases: zCases }) }),
  z.object({ ...commun, palier: z.literal("contree"), op: z.literal("passage-ajouter"), cible: zCase, valeur: z.object({ genre: z.enum(["pont", "gue"]) }) }),
  z.object({ ...commun, palier: z.literal("contree"), op: z.literal("passage-retirer"), cible: zCase }),
  z.object({ ...commun, palier: z.literal("contree"), op: z.literal("lieu-epingler"), cible: zCase, valeur: z.object({ entity: zMapElementRef }) }),
]);
export type RetoucheDeContree = z.infer<typeof zRetoucheDeContree>;

/** Un bâtiment posé à la main, en mètres : d'une cabane à une halle. */
const zCote = z.number().min(3).max(80);

export const zRetoucheDeVille = z.discriminatedUnion("op", [
  z.object({ ...commun, palier: z.literal("ville"), op: z.literal("lieu-epingler"), cible: zPointDeVille, valeur: z.object({ entity: zMapElementRef }) }),
  z.object({ ...commun, palier: z.literal("ville"), op: z.literal("batiment-ajouter"), cible: zPointDeVille, valeur: z.object({ w: zCote, d: zCote, angle: z.number().min(0).max(180) }) }),
  z.object({ ...commun, palier: z.literal("ville"), op: z.literal("batiment-raser"), cible: zPointDeVille }),
  z.object({ ...commun, palier: z.literal("ville"), op: z.literal("mur-ajouter"), cible: z.object({ points: z.array(zPointDeVille).min(2).max(40) }) }),
  z.object({ ...commun, palier: z.literal("ville"), op: z.literal("mur-retirer"), cible: zPointDeVille }),
  z.object({ ...commun, palier: z.literal("ville"), op: z.literal("porte-ajouter"), cible: zPointDeVille }),
  z.object({ ...commun, palier: z.literal("ville"), op: z.literal("porte-retirer"), cible: zPointDeVille }),
]);
export type RetoucheDeVille = z.infer<typeof zRetoucheDeVille>;

export const zRetouche = z.discriminatedUnion("palier", [zRetoucheDuMonde, zRetoucheDeContree, zRetoucheDeVille]);
export type Retouche = z.infer<typeof zRetouche>;
export type PalierRetouche = Retouche["palier"];

export const zMapEditsBlockData = z
  .object({
    __v: z.literal(1),
    tirage: z.number().int().min(1),
    edits: z.array(zRetouche).max(RETOUCHES_MAX, "Quatre cents retouches au plus."),
  })
  .superRefine((data, ctx) => {
    if (new Set(data.edits.map((e) => e.id)).size !== data.edits.length) ctx.addIssue({ code: "custom", message: "Deux retouches portent le même identifiant." });
    if (JSON.stringify(data).length > OCTETS_MAX) ctx.addIssue({ code: "custom", message: "Les retouches dépassent 64 ko." });
  });
export type MapEditsBlockData = z.infer<typeof zMapEditsBlockData>;

/** Valide mais jamais posé à la main (hors palette) : la première retouche crée ce bloc. */
export const DEFAULT_MAP_EDITS_BLOCK_DATA: MapEditsBlockData = { __v: 1, tirage: TIRAGE_DE_LA_CARTE, edits: [] };

const duPalier = <P extends PalierRetouche>(palier: P) => (data: MapEditsBlockData | null | undefined): Extract<Retouche, { palier: P }>[] =>
  (data?.edits ?? []).filter((e): e is Extract<Retouche, { palier: P }> => e.palier === palier);
export const retouchesDuMonde = duPalier("monde");
export const retouchesDeContree = duPalier("contree");
export const retouchesDeVille = duPalier("ville");
