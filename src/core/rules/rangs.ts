import { SeededRng } from "../dice/rng";
import { DANGER_PAR_ETAPE } from "../threats/creatures";
import type { FormeDeMaison } from "../worldgen/guilde";
import { deriveSeed } from "../worldgen/seed";
import type { StatutDeGuilde } from "../worldgen/societe";
import type { QuestStakes } from "./soloQuests";

/**
 * V4-353 (`specs/societes.md` §11.5) — les sept rangs de la guilde d'aventure :
 * celui d'une quête, d'une personne, d'une compagnie, et ce qu'il ouvre. Rien
 * n'en est gardé : tout se déduit (règle 16). Les libellés sont dans
 * `messages/` (`solo.guilde.rangs`). Module PUR.
 *
 * Seuils, points et primes : choix maison, à régler en partie réelle.
 */
export const CLES_DE_RANG = ["rank_1", "rank_2", "rank_3", "rank_4", "rank_5", "rank_6", "rank_7"] as const;
export type CleDeRang = (typeof CLES_DE_RANG)[number];
/** De 0 (E) à 6 (SS). */
export type Rang = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const JEUX_DE_LIBELLES = ["letters", "metals", "names"] as const;

/** `observed` : une quête de ce rang menée sous les yeux de la guilde ; `away` : une quête donnée hors de sa ville ; `named` : le siège nomme. */
export type Epreuve = "observed" | "away" | "named";

export interface DonneesDuRang {
  cle: CleDeRang;
  /** Le facteur de puissance et le DD les plus hauts d'une quête de ce rang. */
  fpMax: number;
  ddMax: number;
  points: number;
  /** Les points pour y monter ; `null` : aucun ne suffit. */
  seuil: number | null;
  epreuve: Epreuve | null;
  /** Le premier niveau du palier où une compagnie de quatre s'y mesure. */
  niveau: number;
  /** Sur mille personnes inscrites dans une salle. */
  pyramide: number;
  enjeu: QuestStakes;
  /** La prime d'usage, en pièces d'or, dans une ville ordinaire. */
  primePo: number;
}

export const RANGS: readonly DonneesDuRang[] = [
  { cle: "rank_1", fpMax: 0.5, ddMax: 10, points: 1, seuil: 0, epreuve: null, niveau: 1, pyramide: 550, enjeu: "modeste", primePo: 12 },
  { cle: "rank_2", fpMax: 2, ddMax: 15, points: 2, seuil: 10, epreuve: null, niveau: 3, pyramide: 250, enjeu: "serieux", primePo: 60 },
  { cle: "rank_3", fpMax: 5, ddMax: 20, points: 4, seuil: 30, epreuve: "observed", niveau: 5, pyramide: 120, enjeu: "grand", primePo: 200 },
  { cle: "rank_4", fpMax: 9, ddMax: 25, points: 8, seuil: 80, epreuve: null, niveau: 9, pyramide: 50, enjeu: "grand", primePo: 600 },
  { cle: "rank_5", fpMax: 14, ddMax: 30, points: 16, seuil: 200, epreuve: "away", niveau: 13, pyramide: 20, enjeu: "grand", primePo: 2_000 },
  { cle: "rank_6", fpMax: 19, ddMax: 35, points: 32, seuil: 500, epreuve: "named", niveau: 17, pyramide: 10, enjeu: "grand", primePo: 6_000 },
  { cle: "rank_7", fpMax: Infinity, ddMax: Infinity, points: 64, seuil: null, epreuve: "named", niveau: 20, pyramide: 0, enjeu: "grand", primePo: 20_000 },
];
const DERNIER = RANGS.length - 1;
const borner = (n: number): Rang => Math.min(DERNIER, Math.max(0, Math.trunc(n))) as Rang;
export const lireUnRang = (v: unknown): Rang | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= DERNIER ? (v as Rang) : null);

// ——— Le rang d'une quête ———

/** Ce que l'on y risque : le facteur de puissance le plus haut de ce qu'on y affronte, ou le DD le plus haut quand on n'y affronte personne. */
export type Danger = { fp: number } | { dd: number };

export function rangDeLaQuete(danger: Danger): Rang {
  return borner(RANGS.findIndex((r) => ("fp" in danger ? danger.fp <= r.fpMax : danger.dd <= r.ddMax)));
}

/** Les étapes d'une menace donnent E, D, C et B, sans table de plus. */
export const dangerDeLaMenace = (etape: number): Danger => ({ fp: DANGER_PAR_ETAPE[Math.min(Math.max(etape, 0), DANGER_PAR_ETAPE.length - 1)]! });

// ——— Le rang d'une personne, d'une compagnie ———

/** Ce qu'une maison peut avoir de plus haut parmi ses inscrits : personne ne tient de registre à un panneau. */
const PLAFOND_DE_LA_MAISON: Readonly<Record<FormeDeMaison, Rang>> = { board: 1, counter: 3, hall: 5 };
/** Trop jeune pour avoir fait ses preuves. */
const JEUNE = 20;

/**
 * Le rang d'une personne inscrite, à graine fixe : la pyramide de la salle,
 * bornée par ce qu'elle sait faire, par son âge et par sa maison. Jamais gardé.
 */
export function rangDuPnj(p: { graine: number; niveau: number; age: number | null; maison: FormeDeMaison }): Rang {
  let reste = new SeededRng(deriveSeed(p.graine, "rang-d-aventure")).nextInt(1_000);
  let tire = 0;
  while (tire < DERNIER && reste >= RANGS[tire]!.pyramide) reste -= RANGS[tire++]!.pyramide;
  // Un palier au-dessus de son niveau, on n'en revient pas.
  const duNiveau = RANGS.filter((r) => r.niveau <= Math.max(1, p.niveau)).length - 1;
  return borner(Math.min(tire, duNiveau, PLAFOND_DE_LA_MAISON[p.maison], p.age !== null && p.age < JEUNE ? 1 : DERNIER));
}

/** Le deuxième rang le plus haut : une seule personne ne fait pas passer les autres devant un dragon. Seul, c'est le sien. */
export function rangDeLaCompagnie(rangs: readonly Rang[]): Rang {
  const tries = [...rangs].sort((a, b) => b - a);
  return tries[1] ?? tries[0] ?? 0;
}

export type AvisDuComptoir = "ok" | "au_dessus" | "a_court_de_bras" | "refus_rang" | "refus_epreuve";
const AU_COMPLET = 3;

/**
 * Le comptoir donne-t-il cette quête ? Jamais plus d'un rang au-dessus ; un
 * rang au-dessus, avec l'avertissement ; une compagnie de moins de trois est
 * avertie dès son rang. Mise à l'épreuve, elle en fait d'abord une plus simple.
 */
export function avisDuComptoir(p: { quete: Rang; compagnie: Rang; taille: number; aLEpreuve: boolean }): AvisDuComptoir {
  if (p.quete > p.compagnie + 1) return "refus_rang";
  if (p.aLEpreuve && p.quete > Math.max(0, p.compagnie - 1)) return "refus_epreuve";
  if (p.quete > p.compagnie) return "au_dessus";
  return p.quete === p.compagnie && p.quete > 0 && p.taille < AU_COMPLET ? "a_court_de_bras" : "ok";
}
export const estUnRefus = (a: AvisDuComptoir): a is "refus_rang" | "refus_epreuve" => a === "refus_rang" || a === "refus_epreuve";

// ——— Ce qu'un rang ouvre ———

/** Les libellés d'un rang, au choix du monde (§11.5) ; la clé, elle, ne change pas. */
export const JEUX_DE_RANGS = ["letters", "metals", "names"] as const;
export type JeuDeRangs = (typeof JEUX_DE_RANGS)[number];

export const DROITS = [
  "notice_board", "common_room", "sell_spoils", "identify", "gate_toll_free", "chest_credit", "adventure_archives", "town_arms", "hall_lodging", "train_someone",
  "guild_trial", "examine", "open_counter", "ruler_audience", "no_dues", "renown_ahead", "state_call", "seat_voice", "weighs",
] as const;
export type Droit = (typeof DROITS)[number];

/** Par rang : ce qui vaut partout où la guilde existe, puis ce que la charte ou l'État ajoute. */
const OUVERTS: readonly (readonly [partout: readonly Droit[], reconnue: readonly Droit[]])[] = [
  [["notice_board", "common_room"], []],
  [["sell_spoils", "identify"], ["gate_toll_free"]],
  [["chest_credit", "adventure_archives"], ["town_arms"]],
  [["hall_lodging", "train_someone"], ["guild_trial"]],
  [["examine", "open_counter"], ["ruler_audience"]],
  [["no_dues", "renown_ahead"], ["state_call"]],
  [["seat_voice"], ["weighs"]],
];

/** Tout ce que ce rang ouvre ici, rangs d'en dessous compris. Interdite, la guilde n'ouvre rien. */
export function droitsDuRang(rang: Rang, statut: StatutDeGuilde): Droit[] {
  if (statut === "banned") return [];
  const reconnue = statut === "chartered" || statut === "state_run";
  return OUVERTS.slice(0, rang + 1).flatMap(([partout, plus]) => (reconnue ? [...partout, ...plus] : partout));
}

/**
 * V4-355 — ce que la plaque de cette personne ouvre dans une ville : rien sans
 * plaque, rien où la guilde n'a pas de maison ; dans un monde où chaque maison
 * est seule, le rang ne vaut que dans la sienne (§11.3).
 */
export function droitsDansLaVille(p: { rang: Rang; /** La ville de la maison d'inscription ; `null` : pas de plaque. */ inscrit: string | null; cityId: string; /** `null` : pas de maison ici. */ statut: StatutDeGuilde | null; chacuneSeule: boolean }): Droit[] {
  if (p.inscrit === null || p.statut === null || (p.chacuneSeule && p.inscrit !== p.cityId)) return [];
  return droitsDuRang(p.rang, p.statut);
}

/** Ce que la guilde garde de la prime : un dixième, un vingtième au rang S. */
export const partDeLaGuilde = (rang: Rang): number => (rang >= 5 ? 1 / 20 : 1 / 10);
/** Ce que l'on dépose en prenant une affiche ; rendu avec la prime. */
export const PART_DE_LA_CAUTION = 1 / 10;

/** Ce qu'un tableau affiche (`tableauDeQuetes.ts`). Ici, pour que la scène le lise sans charger le tableau. */
export const GENRES_D_AFFICHE = ["bounty_band", "threat", "escort", "survey", "hunt", "gather", "missing", "inquiry", "delivery", "guard", "rescue", "call"] as const;
export type GenreDAffiche = (typeof GENRES_D_AFFICHE)[number];
