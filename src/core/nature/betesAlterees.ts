import { z } from "zod";
import donnee from "@/data/nature/betes-alterees.json";
import type { SeededRng } from "../dice/rng";
import type { InventoryItem } from "../schemas/blocks/inventory";
import { ANIMALS, type Animal } from "./catalogue";
import { GENRES_DE_RESTES, type GenreDeRestes, type TailleDeFossile } from "./restes";
import { TEINTES, type NiveauDEmpreinte, type Teinte } from "./teintes";

/**
 * V4-100 (specs/faune-et-flore.md §3.8) — les bêtes altérées par la magie. La
 * table dit quelle fiche du SRD est la forme altérée de quelle bête : aucune
 * fiche inventée, aucun chiffre ici (règle 8). Pur ; les tirages viennent de
 * l'appelant.
 */

const zBetesAlterees = z.strictObject({
  forms: z.array(z.strictObject({ ordinary: z.array(z.string()), altered: z.array(z.string()).min(1), tints: z.partialRecord(z.enum(TEINTES), z.string()).optional() })),
  /** Ce qu'une bête altérée laisse que les connaisseurs achètent. */
  remains: z.array(z.strictObject({ key: z.string(), kind: z.enum(GENRES_DE_RESTES), name: z.string().min(1), lb: z.number().positive() })),
  /** Ce qui la distingue, selon la teinte de la terre ; `size` sans teinte. */
  signs: z.record(z.enum(TEINTES), z.string().min(1)),
  size: z.string().min(1),
});
export const BETES_ALTEREES = zBetesAlterees.parse(donnee);

/** Ce que la terre d'ici fait aux bêtes. */
export interface TerreDesBetes {
  niveau: NiveauDEmpreinte;
  teinte: Teinte | null;
}
export const TERRE_ORDINAIRE: TerreDesBetes = { niveau: "none", teinte: null };

const bete = (cle: string): Animal => {
  const a = ANIMALS.find((x) => x.key === cle);
  if (!a) throw new Error(`Bête altérée hors du catalogue : ${cle}`);
  return a;
};
const ORDINAIRE_DE = new Map<string, Animal | null>(
  BETES_ALTEREES.forms.flatMap((f) => [...f.altered, ...Object.values(f.tints ?? {})].map((cle) => [cle, f.ordinary[0] ? bete(f.ordinary[0]) : null] as const))
);

export const estAlteree = (cle: string): boolean => ORDINAIRE_DE.has(cle);
/** L'espèce dont elle vient ; `null` si le catalogue n'en a pas (une guêpe). */
export const ordinaireDe = (cle: string): Animal | null => ORDINAIRE_DE.get(cle) ?? null;

/** Sur cent rencontres de bêtes : rares dans un pays ordinaire, chez elles dans une terre marquée. */
const PART: Record<NiveauDEmpreinte, number> = { none: 5, faint: 15, marked: 35, strong: 65 };

/**
 * Les formes altérées qu'on croise ici. Elles gardent leurs biomes ; mais une
 * teinte qui a sa propre forme (un loup sous une terre de froid) la donne
 * partout où vit l'espèce ordinaire, et à la place des autres.
 */
export function formesDIci(terre: TerreDesBetes, vitIci: (a: Animal) => boolean): Animal[] {
  const cles = BETES_ALTEREES.forms.flatMap((f): string[] => {
    const deLaTeinte = terre.teinte ? f.tints?.[terre.teinte] : undefined;
    const dAlentour = terre.teinte ? f.altered : [...f.altered, ...Object.values(f.tints ?? {})];
    if (deLaTeinte) return [...f.ordinary, ...f.altered, deLaTeinte].some((k) => vitIci(bete(k))) ? [deLaTeinte] : [];
    return dAlentour.filter((k) => vitIci(bete(k)));
  });
  return cles.map(bete);
}

/** Parmi celles qui conviennent, les ordinaires ou les altérées : la part suit l'empreinte ; un seul des deux groupes suffit. */
export function choisirLeGroupe<T>(ordinaires: readonly T[], alterees: readonly T[], niveau: NiveauDEmpreinte, rng: SeededRng): readonly T[] {
  const alteree = rng.nextInt(100) < PART[niveau];
  if (alterees.length === 0) return ordinaires;
  if (ordinaires.length === 0) return niveau === "none" && !alteree ? [] : alterees;
  return alteree ? alterees : ordinaires;
}

/** Choix maison : cinq pièces d'argent par point d'expérience de sa fiche, soit 10 po pour un loup sanguinaire. */
const CP_PAR_PX = 5;
/** Savoir ce que ça vaut demande d'avoir vu passer de telles pièces. */
const DD_DES_RESTES = 13;
type Restes = NonNullable<InventoryItem["remains"]>;
/** V4-101 — choix maison : 25, 75 ou 200 po selon la taille ; la bête n'y change rien, donc le prix ne la trahit pas. */
const VALEUR_DU_FOSSILE_CP: Record<TailleDeFossile, number> = { small: 2_500, large: 7_500, giant: 20_000 };
/** Ce que valent les restes d'une bête, et le DD pour le savoir ; `null` hors du catalogue. */
export function valeurDesRestes(r: Restes): { valeurCp: number; dd: number } | null {
  if (r.kind === "fossil") return { valeurCp: VALEUR_DU_FOSSILE_CP[r.size], dd: DD_DES_RESTES };
  const xp = ANIMALS.find((a) => a.key === r.species)?.xp;
  return xp ? { valeurCp: xp * CP_PAR_PX, dd: DD_DES_RESTES } : null;
}

/** Avec quels outils chaque reste se travaille ; un objet magique les prend tous. */
const OUTILS_DES_RESTES: Record<GenreDeRestes, readonly string[]> = {
  hide: ["leatherworkers-tools", "weavers-tools", "cobblers-tools"],
  bone: ["woodcarvers-tools", "jewelers-tools", "smiths-tools"],
  organ: ["alchemists-supplies", "herbalism-kit", "poisoners-kit"],
};
/** Le reste que la phrase nomme tient lieu de matières, à hauteur de sa valeur ; `null` : l'ouvrage n'en veut pas. */
export function matiereDesRestes(r: Restes, p: { outils: readonly string[]; magique: boolean; coutCp: number }): number | null {
  if (r.kind === "fossil") return null;
  const valeur = valeurDesRestes(r)?.valeurCp ?? 0;
  return valeur > 0 && p.coutCp > 0 && (p.magique || p.outils.some((o) => OUTILS_DES_RESTES[r.kind].includes(o))) ? Math.min(p.coutCp, valeur) : null;
}

/** Ce qui la distingue d'une bête ordinaire, pour le récit. */
export const signeDeLaBete = (teinte: Teinte | null): string => (teinte ? BETES_ALTEREES.signs[teinte] : BETES_ALTEREES.size);

export const phraseDuSigne = (signe: string, combien: number): string => `La magie ${combien > 1 ? "les a changées" : "l'a changée"} : ${signe}.`;

/** Ce qu'elle laisse à prendre ; `null` pour une bête ordinaire. */
export const restesDeLaBete = (cle: string) => BETES_ALTEREES.remains.find((r) => r.key === cle) ?? null;
