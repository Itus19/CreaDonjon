import { CASES_PAR_PINCEAU, SOLS_A_PEINDRE, type PalierRetouche, type Retouche } from "@/src/core/schemas/blocks/mapEdits";
import type { AdresseDeRetouche, RetoucheDemandee } from "@/src/core/schemas/retoucheDemandee";
import type { Biome } from "@/src/core/worldgen/biomes";
import { METIERS_DE_CAMPAGNE, OUVRAGE, VOIE } from "@/src/core/worldgen/contree/codes";
import { lireLesCases, lireLesHabitats, type VueDeContree } from "@/src/core/worldgen/contree/vueDeContree";

/**
 * V5-14 (esquisse R1) — l'outil « Carte » du MJ, sans React : les pinceaux de
 * chaque palier, ce qu'un toucher ajoute au brouillon, et la demande qui en
 * sort. « Valider » reste éteint tant que `demandeDe` rend `null`.
 */
export const PINCEAUX = {
  monde: ["ville", "lien", "lieu", "biome", "hauteur", "renommer", "deplacer", "retirer"],
  contree: ["habitat", "sol", "chemin", "pont", "epingler", "renommer", "deplacer", "retirer"],
  ville: ["epingler", "batiment", "mur", "porte", "raser"],
} as const satisfies Record<PalierRetouche, readonly string[]>;
export type Pinceau = (typeof PINCEAUX)[PalierRetouche][number];

/** Les pinceaux qui posent ou enlèvent la même chose. */
export const A_DEUX_SENS: ReadonlySet<Pinceau> = new Set<Pinceau>(["lien", "chemin", "pont", "mur", "porte"]);
/** Ceux qui se peignent en glissant. */
export const EN_GLISSANT: ReadonlySet<Pinceau> = new Set<Pinceau>(["biome", "hauteur", "sol", "chemin"]);

export interface Point {
  x: number;
  y: number;
}
export type Case = { i: number; j: number };
type Cible = { id: string; nom: string };

export interface Reglages {
  retirer: boolean;
  nom: string;
  population: number;
  lien: "road" | "trail" | "sea";
  /** Le rang du genre de lieu d'aventure. */
  genreDeLieu: number;
  biome: Biome;
  hauteur: number;
  habitat: "village" | "hameau";
  metier: (typeof METIERS_DE_CAMPAGNE)[number];
  sol: (typeof SOLS_A_PEINDRE)[number];
  passage: "pont" | "gue";
  /** La page à épingler. */
  page: string;
  largeur: number;
  profondeur: number;
  angle: number;
}
export const REGLAGES: Reglages = { retirer: false, nom: "", population: 800, lien: "road", genreDeLieu: 1, biome: "temperate_deciduous_forest", hauteur: 40, habitat: "hameau", metier: "labour", sol: "bois", passage: "pont", page: "", largeur: 12, profondeur: 9, angle: 0 };

export interface Brouillon {
  palier: PalierRetouche;
  /** La ville dont on retouche le plan ; `null` ailleurs. */
  siteId: string | null;
  pinceau: Pinceau;
  /** Ce qu'on a montré : une ville, un lieu. Deux villes pour un lien. */
  cibles: Cible[];
  points: Point[];
  cases: Case[];
  cellules: number[];
  /** La retouche orpheline qu'on repose. */
  remplace: AdresseDeRetouche | null;
}
export const brouillonNeuf = (palier: PalierRetouche, siteId: string | null, pinceau: Pinceau, remplace: AdresseDeRetouche | null = null): Brouillon => ({ palier, siteId, pinceau, cibles: [], points: [], cases: [], cellules: [], remplace });
export const estEntame = (b: Brouillon) => b.cibles.length + b.points.length + b.cases.length + b.cellules.length > 0;

/** Un toucher sur la carte : où, sur quoi, et si le doigt glisse encore. */
export type Toucher =
  | { palier: "monde"; point: Point; case: Case; cellule: number; ville: Cible | null }
  | { palier: "contree"; case: Case; lieu: Cible | null }
  | { palier: "ville"; point: Point };

const memeCase = (a: Case, b: Case) => a.i === b.i && a.j === b.j;

export function toucher(b: Brouillon, r: Reglages, t: Toucher): Brouillon {
  if (t.palier !== b.palier) return b;
  if (t.palier === "monde") {
    switch (b.pinceau) {
      case "biome":
      case "hauteur":
        return t.cellule < 0 || b.cellules.includes(t.cellule) || b.cellules.length >= CASES_PAR_PINCEAU ? b : { ...b, cellules: [...b.cellules, t.cellule] };
      case "ville":
        return { ...b, points: [t.point] };
      case "lieu":
        return { ...b, points: [t.point], cases: [t.case] };
      case "lien": {
        if (!t.ville || b.cibles.some((c) => c.id === t.ville!.id)) return b;
        return { ...b, cibles: b.cibles.length === 2 ? [t.ville] : [...b.cibles, t.ville] };
      }
      case "deplacer":
        // La ville d'abord, puis où elle va : un second toucher sur le vide pose sa nouvelle place.
        if (b.cibles.length === 0) return t.ville ? { ...b, cibles: [t.ville] } : b;
        return { ...b, points: [t.point] };
      default:
        return t.ville ? { ...b, cibles: [t.ville] } : b;
    }
  }
  if (t.palier === "contree") {
    if (b.pinceau === "sol" || b.pinceau === "chemin") return b.cases.length >= CASES_PAR_PINCEAU || b.cases.some((c) => memeCase(c, t.case)) ? b : { ...b, cases: [...b.cases, t.case] };
    if (b.pinceau === "renommer") return t.lieu ? { ...b, cibles: [t.lieu], cases: [t.case] } : b;
    if (b.pinceau === "deplacer") {
      if (b.cibles.length === 0) return t.lieu ? { ...b, cibles: [t.lieu] } : b;
      return { ...b, cases: [t.case] };
    }
    return { ...b, cases: [t.case] };
  }
  if (b.pinceau === "mur" && !r.retirer) return b.points.length >= 40 ? b : { ...b, points: [...b.points, t.point] };
  return { ...b, points: [t.point] };
}

/** Ce qui se retire d'une case de la contrée, dans l'ordre où on le voit : un lieu, un habitat, un passage, un chemin. */
export type ARetirer = { genre: "lieu" | "epingle" | "habitat" | "passage" | "chemin"; id: string };
export function aRetirerDeLaCase(view: VueDeContree, c: Case): ARetirer | null {
  const lieu = view.lieux.find((l) => memeCase(l, c));
  if (lieu) return { genre: lieu.id.startsWith("lieu:") ? "lieu" : "epingle", id: lieu.id };
  const habitat = lireLesHabitats(view).find((h) => memeCase(h, c));
  if (habitat) return { genre: "habitat", id: habitat.id };
  const la = lireLesCases(view.cases)[(c.j - view.cadre.j0) * view.cadre.l + (c.i - view.cadre.i0)];
  if (la && (la.gue || la.ouvrage !== OUVRAGE.aucun)) return { genre: "passage", id: "" };
  return la && la.voie !== VOIE.aucune ? { genre: "chemin", id: "" } : null;
}

/** `null` : il manque encore quelque chose. `retrait` : ce que la case montre, pour le pinceau « Retirer » de la contrée. */
export function demandeDe(b: Brouillon, r: Reglages, retrait: ARetirer | null = null): RetoucheDemandee | null {
  const [cible, autre] = b.cibles;
  const point = b.points[0];
  const la = b.cases[0];
  const nom = r.nom.trim();
  if (b.palier === "monde") {
    const palier = "monde" as const;
    switch (b.pinceau) {
      case "ville":
        return point && nom ? { palier, op: "ville-ajouter", point, nom, population: r.population } : null;
      case "lien":
        if (!cible || !autre) return null;
        return r.retirer ? { palier, op: "lien-retirer", a: cible.id, b: autre.id } : { palier, op: "lien-ajouter", a: cible.id, b: autre.id, kind: r.lien };
      case "biome":
        return b.cellules.length > 0 ? { palier, op: "biome-peindre", cellules: b.cellules, biome: r.biome } : null;
      case "hauteur":
        return b.cellules.length > 0 ? { palier, op: "hauteur-peindre", cellules: b.cellules, hauteur: r.hauteur } : null;
      case "renommer":
        return cible && nom && nom !== cible.nom ? { palier, op: "ville-renommer", siteId: cible.id, nom } : null;
      case "deplacer":
        return cible && point ? { palier, op: "ville-deplacer", siteId: cible.id, point } : null;
      case "retirer":
        return cible ? { palier, op: "ville-retirer", siteId: cible.id } : null;
      case "lieu":
        return la && nom ? { palier, op: "lieu-ajouter", case: la, genre: r.genreDeLieu, nom } : null;
      default:
        return null;
    }
  }
  if (b.palier === "contree") {
    const palier = "contree" as const;
    switch (b.pinceau) {
      case "habitat":
        return la ? { palier, op: "habitat-ajouter", case: la, genre: r.habitat, population: r.habitat === "village" ? 200 : 40, metier: r.metier } : null;
      case "sol":
        return b.cases.length > 0 ? { palier, op: "sol-peindre", cases: b.cases, sol: r.sol } : null;
      case "chemin":
        return b.cases.length > 0 ? { palier, op: r.retirer ? "chemin-retirer" : "chemin-ajouter", cases: b.cases } : null;
      case "pont":
        return !la ? null : r.retirer ? { palier, op: "passage-retirer", case: la } : { palier, op: "passage-ajouter", case: la, genre: r.passage };
      case "epingler":
        return la && r.page ? { palier, op: "lieu-epingler", case: la, entityId: r.page } : null;
      case "renommer":
        return cible && nom && nom !== cible.nom ? { palier: "monde", op: "lieu-renommer", lieuId: cible.id, nom } : null;
      case "deplacer":
        return cible && la ? { palier: "monde", op: "lieu-deplacer", lieuId: cible.id, case: la } : null;
      case "retirer":
        if (!la || !retrait || retrait.genre === "epingle") return null;
        if (retrait.genre === "lieu") return { palier: "monde", op: "lieu-retirer", lieuId: retrait.id };
        if (retrait.genre === "habitat") return { palier, op: "habitat-retirer", case: la };
        return retrait.genre === "passage" ? { palier, op: "passage-retirer", case: la } : { palier, op: "chemin-retirer", cases: [la] };
      default:
        return null;
    }
  }
  if (b.siteId === null || !point) return null;
  const chez = { palier: "ville" as const, siteId: b.siteId };
  switch (b.pinceau) {
    case "epingler":
      return r.page ? { ...chez, op: "lieu-epingler", point, entityId: r.page } : null;
    case "batiment":
      return { ...chez, op: "batiment-ajouter", point, w: r.largeur, d: r.profondeur, angle: r.angle };
    case "raser":
      return { ...chez, op: "batiment-raser", point };
    case "mur":
      if (r.retirer) return { ...chez, op: "mur-retirer", point };
      return b.points.length > 1 ? { ...chez, op: "mur-ajouter", points: b.points } : null;
    case "porte":
      return { ...chez, op: r.retirer ? "porte-retirer" : "porte-ajouter", point };
    default:
      return null;
  }
}

/** Le pinceau qui repose une retouche orpheline, avec ses réglages d'alors. */
export function pourReposer(e: Retouche): { pinceau: Pinceau; reglages: Partial<Reglages> } | null {
  const retirer = e.op.endsWith("-retirer");
  switch (e.op) {
    case "ville-ajouter":
      return { pinceau: "ville", reglages: { nom: e.valeur.site.name, population: e.valeur.site.settlement.population } };
    case "ville-renommer":
      return { pinceau: "renommer", reglages: { nom: e.valeur.nom } };
    case "ville-deplacer":
      return { pinceau: "deplacer", reglages: {} };
    case "ville-retirer":
      return { pinceau: "retirer", reglages: {} };
    case "lien-ajouter":
      return { pinceau: "lien", reglages: { retirer, lien: e.valeur.kind } };
    case "lien-retirer":
      return { pinceau: "lien", reglages: { retirer } };
    case "biome-peindre":
      return { pinceau: "biome", reglages: { biome: e.valeur.biome } };
    case "hauteur-peindre":
      return { pinceau: "hauteur", reglages: { hauteur: e.valeur.hauteur } };
    case "lieu-ajouter":
      return { pinceau: "lieu", reglages: { nom: e.valeur.nom, genreDeLieu: e.valeur.genre } };
    case "habitat-ajouter":
      return { pinceau: "habitat", reglages: { habitat: e.valeur.genre, metier: e.valeur.metier } };
    case "sol-peindre":
      return { pinceau: "sol", reglages: { sol: e.valeur.sol } };
    case "chemin-ajouter":
    case "chemin-retirer":
      return { pinceau: "chemin", reglages: { retirer } };
    case "passage-ajouter":
      return { pinceau: "pont", reglages: { retirer, passage: e.valeur.genre } };
    case "passage-retirer":
      return { pinceau: "pont", reglages: { retirer } };
    case "habitat-retirer":
      return { pinceau: "retirer", reglages: {} };
    case "lieu-epingler":
      return { pinceau: "epingler", reglages: { page: e.valeur.entity.id } };
    case "batiment-ajouter":
      return { pinceau: "batiment", reglages: { largeur: e.valeur.w, profondeur: e.valeur.d, angle: e.valeur.angle } };
    case "batiment-raser":
      return { pinceau: "raser", reglages: {} };
    case "mur-ajouter":
    case "mur-retirer":
      return { pinceau: "mur", reglages: { retirer } };
    case "porte-ajouter":
    case "porte-retirer":
      return { pinceau: "porte", reglages: { retirer } };
    // Un lieu d'aventure se renomme, se déplace et se retire depuis la contrée, où on le voit : il n'y a rien à reposer ici.
    default:
      return null;
  }
}
