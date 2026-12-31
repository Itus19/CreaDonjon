import type { EncounterBudgetBand, EncounterBudgetRow } from "../../../rules/encounter";
import { encounterBudget, encounterCost, generateRandomEncounter } from "../../../rules/encounter";
import { RANGS, type Rang } from "../../../rules/rangs";
import { difficulteTiree } from "../../../voyage/rencontre";
import { SeededRng } from "../../../dice/rng";
import { fichesDesTypes, type FicheDeMonstre, type TypeDeMenace } from "../../../threats/creatures";
import type { GenreDePuissance } from "../../puissances";
import { deriveSeed } from "../../seed";
import type { AbstractWorld } from "../../world";
import type { GenreDeLieu, LieuDAventure } from "../lieuxAventure";
import { creaturesDuLieu, type Occupant } from "../pagesDesLieux";

/**
 * V4-357 (`specs/histoire-du-monde.md` §32.4) — le danger d'un niveau. Au
 * réglage `mesuree`, c'est le budget de rencontre des règles au niveau du
 * personnage, jamais au-dessus ; au réglage `monde`, c'est celui du lieu, lu
 * en rang de guilde, qui ne regarde pas qui entre et prévient toujours.
 *
 * Aucun chiffre de combat ici (règle 8) : le budget et les créatures viennent
 * du ruleset, les paliers des rangs de `rules/rangs.ts`. Module PUR.
 */

/** Le rang du premier niveau, et le moindre rang du fond d'un lieu profond (choix maison). */
const DU_GENRE: Readonly<Record<GenreDeLieu, readonly [seuil: Rang, fond: Rang]>> = {
  camp: [0, 0],
  village: [0, 0],
  lazaret: [0, 2],
  mine: [0, 3],
  temple: [1, 3],
  forteresse: [1, 3],
  ville_morte: [1, 3],
  tombeau: [1, 4],
  antre: [2, 5],
};

/**
 * Le rang de danger d'un niveau, d'après le genre du lieu et sa profondeur : chaque niveau en vaut un de plus. V4-360 : un lieu
 * plus profond qu'il n'y a de rangs les étale jusqu'à son fond, pour qu'on y descende d'abord à sa mesure.
 */
export function indiceDuNiveau(lieu: Pick<LieuDAventure, "genre">, rang: number, profondeur: number): Rang {
  const [seuil, fond] = DU_GENRE[lieu.genre];
  const reste = RANGS.length - 1 - seuil;
  const ici = seuil + (profondeur > RANGS.length ? Math.floor(((rang - 1) * reste) / (profondeur - 1)) : rang - 1);
  return Math.min(RANGS.length - 1, rang > 1 && rang === profondeur ? Math.max(fond, ici) : ici) as Rang;
}

/** Le rang où se mesure quelqu'un de ce niveau. */
export const rangDuPersonnage = (niveau: number): Rang => Math.max(0, RANGS.filter((r) => r.niveau <= niveau).length - 1) as Rang;

/** Ce qu'un niveau dangereux montre à son entrée, du moindre au pire. */
export const ALERTES = ["tracks", "bones", "guild_plate", "carved_warning"] as const;
export type Alerte = (typeof ALERTES)[number];
export const alerteDuRang = (rang: Rang): Alerte => (rang <= 1 ? "tracks" : rang === 2 ? "bones" : rang <= 4 ? "guild_plate" : "carved_warning");

export interface Danger {
  rang: Rang;
  /** Les niveaux des personnes à qui se mesure la rencontre : la compagnie, ou celle de quatre que vise ce rang. */
  niveaux: readonly number[];
  palier: EncounterBudgetBand;
  /** L'indice de dangerosité le plus haut d'une créature. */
  plafond: number;
  /** Au réglage `monde`, ce que le lieu veut au moins : la première créature est au-dessus de cet indice, s'il y en a une. */
  plancher: number;
}

export function dangerDuNiveau(p: { lieu: LieuDAventure; rang: number; profondeur: number; letalite: AbstractWorld["letalite"]; /** Le personnage d'abord, puis ses compagnons. */ niveaux: readonly number[]; graine: number }): Danger {
  const fond = p.rang === p.profondeur;
  const palier: EncounterBudgetBand = p.rang === 1 ? "low" : fond ? "high" : "moderate";
  if ((p.letalite ?? "mesuree") === "mesuree") {
    const personnage = p.niveaux[0] ?? 1;
    // Un lieu d'un seul niveau garde la difficulté tirée d'hier (V4-43).
    const dHier = p.profondeur === 1 ? difficulteTiree("normal", deriveSeed(p.graine, "occupants", p.lieu.id)) : palier;
    return { rang: rangDuPersonnage(personnage), niveaux: p.niveaux, palier: dHier, plafond: Math.max(0.5, personnage), plancher: 0 };
  }
  const rang = indiceDuNiveau(p.lieu, p.rang, p.profondeur);
  return { rang, niveaux: Array.from({ length: 4 }, () => RANGS[rang]!.niveau), palier: fond && p.rang > 1 ? "high" : "moderate", plafond: RANGS[rang]!.fpMax, plancher: rang === 0 ? 0 : RANGS[rang - 1]!.fpMax };
}

/** Des hors-la-loi du ruleset : des humanoïdes que seul leur métier désigne. */
const HORS_LA_LOI: ReadonlySet<string> = new Set(["bandit", "scout", "tough", "bandit-captain", "veteran", "tough-boss", "gladiator", "assassin"]);
/** Une créature suit qui vaut au plus tant de fois son indice de dangerosité. */
const PART_DE_LA_SUITE = 5;
/** Un combat reste lisible, et la base n'écrit pas une meute de trente. */
export const CREATURES_MAX = 8;

const fichesDe = <F extends FicheDeMonstre>(occupant: Occupant, plafond: number, fiches: readonly F[]): F[] =>
  occupant === "brigands" ? fiches.filter((f) => f.xp > 0 && f.challengeRating <= plafond && HORS_LA_LOI.has(f.key)).sort((a, b) => a.challengeRating - b.challengeRating || (a.key < b.key ? -1 : 1)) : creaturesDuLieu(occupant, plafond, fiches);

const TYPE_DE_LA_PUISSANCE: Readonly<Partial<Record<GenreDePuissance, TypeDeMenace>>> = { dragon: "dragon", undead_lord: "undead", fiend: "fiend" };
/** Un mage hors du commun est une personne : seule sa fiche le dit. */
const MAGES: ReadonlySet<string> = new Set(["mage", "archmage"]);
const laPuissance = <F extends FicheDeMonstre>(genre: GenreDePuissance, plafond: number, fiches: readonly F[]): F[] => {
  const type = TYPE_DE_LA_PUISSANCE[genre];
  return type ? fichesDesTypes([type], plafond, fiches) : fiches.filter((f) => MAGES.has(f.key) && f.challengeRating <= plafond).sort((a, b) => a.challengeRating - b.challengeRating);
};

/**
 * Les créatures d'un groupe, prises aux fiches du ruleset : jamais au-dessus
 * du plafond, jamais au-delà du budget des règles. Vide si le ruleset n'a rien
 * qui tienne, ou pas de table de budget.
 */
export function creaturesDuGroupe<F extends FicheDeMonstre>(p: { occupant: Occupant; danger: Danger; fiches: readonly F[]; table: readonly EncounterBudgetRow[] | null; graine: number; /** V4-360 : la puissance qui mène ce groupe, au fond d'un grand donjon. */ puissance?: GenreDePuissance }): { fiche: F; combien: number }[] {
  const { danger, table } = p;
  if (!table || danger.niveaux.length === 0 || danger.niveaux.some((n) => !table.some((r) => r.level === n))) return [];
  const budget = encounterBudget(danger.niveaux, danger.palier, table);
  // V4-360 : celle qui creuse, telle que le ruleset la donne ; la plus forte qui tienne dans le budget.
  const elle = p.puissance && laPuissance(p.puissance, danger.plafond, p.fiches).filter((f) => f.xp <= budget).at(-1);
  const possibles = fichesDe(p.occupant, danger.plafond, p.fiches).filter((f) => f.xp <= budget);
  if (possibles.length === 0) return elle ? [{ fiche: elle, combien: 1 }] : [];
  const rng = new SeededRng(deriveSeed(p.graine, "creatures"));
  const aLaMesure = possibles.filter((f) => f.challengeRating > danger.plancher);
  // Au réglage « monde », qui mène le groupe est à la mesure du lieu ; à défaut, ce que le ruleset a de plus fort.
  const mene = elle ? elle : danger.plancher === 0 ? possibles[rng.nextInt(possibles.length)]! : aLaMesure.length > 0 ? aLaMesure[rng.nextInt(aLaMesure.length)]! : possibles.at(-1)!;
  // Ceux qui le suivent sont de sa trempe : pas une nuée de homoncules derrière un golem.
  const trempe = possibles.filter((f) => f.challengeRating >= mene.challengeRating / PART_DE_LA_SUITE);
  const suite = trempe[rng.nextInt(trempe.length)]!;
  const reste = budget - encounterCost([{ xp: mene.xp, count: 1 }]);
  const compte = new Map<string, number>([[mene.key, 1]]);
  let total = 1;
  for (const { entryKey, count } of generateRandomEncounter(reste, [...new Map([mene, suite].map((f) => [f.key, { entryKey: f.key, xp: f.xp }])).values()], rng)) {
    const pris = Math.min(count, CREATURES_MAX - total);
    // V4-360 : elle a une suite, mais pas de double.
    if (pris > 0 && entryKey === elle?.key) continue;
    if (pris > 0) compte.set(entryKey, (compte.get(entryKey) ?? 0) + pris);
    total += Math.max(0, pris);
  }
  return [...compte].map(([key, combien]) => ({ fiche: key === elle?.key ? elle : possibles.find((f) => f.key === key)!, combien }));
}

/** V5-46 — les fiches d'où vient celle qui mène ce groupe. */
export const basesDuGroupe = <F extends FicheDeMonstre>(p: { occupant: Occupant; danger: Danger; fiches: readonly F[]; puissance: GenreDePuissance | null }): F[] =>
  p.puissance ? laPuissance(p.puissance, p.danger.plafond, p.fiches) : fichesDe(p.occupant, p.danger.plafond, p.fiches);

/** Une créature qui pense assez pour vouloir quelque chose, et le dire (choix maison ; les bêtes des règles sont à 3 au plus). */
export const PENSE_DES = 6;
/** Des gens pensent ; une bête, un mort ou un gardien, selon la fiche. */
export const pense = (occupant: Occupant, fiches: readonly Pick<FicheDeMonstre, "intelligence">[]): boolean => occupant === "brigands" || occupant === "adeptes" || fiches.some((f) => (f.intelligence ?? 0) >= PENSE_DES);
