import { SeededRng } from "../dice/rng";
import type { PratiqueGardee } from "../schemas/runtimeState";
import { deriveSeed } from "../worldgen/seed";
import { SANS_AGE } from "../worldgen/longevite";
import type { CatalogueDeCompetences, CompetenceDuJeu } from "./competences";
import { longeviteSousDons, type DonsPortes } from "./dons";
import { accorder, niveauDe } from "./pratique";

/**
 * V5-28 (`specs/regles-sans-classes.md` §4, ADR 0221) — les âges de la vie et
 * le jet de vieillesse. Le corps s'use : on retire des heures, on ne garde
 * jamais un malus. Le dé est lancé ici, à graine fixe : la même année de la
 * même personne se rejoue pareille. Module PUR.
 */

export type AgeDeLaVie = "childhood" | "prime" | "mature" | "old" | "great";

/** Où commence chaque âge, en part de la longévité. */
const DEBUTS: readonly (readonly [AgeDeLaVie, number])[] = [["great", 1], ["old", 0.7], ["mature", 0.45], ["prime", 0.15], ["childhood", 0]];
/** Les tranches franchies depuis la force de l'âge : ce qu'elles ajoutent au DD. */
const TRANCHES: Readonly<Record<AgeDeLaVie, number>> = { childhood: 0, prime: 0, mature: 1, old: 2, great: 3 };
const DD_DE_BASE = 10;
const DD_PAR_ANNEE_DE_TROP = 2;
/** En maturité, un jet tous les cinq ans ; ensuite, un par an. */
const PAS_EN_MATURITE = 5;
/** Une vie de plus que cela est « sans âge » : l'entité grandit, puis rien ne l'use. */
export const estSansAge = (vie: number): boolean => vie >= SANS_AGE;

/** La longévité de qui vit dans une partie sans vieillesse (réglage `aging`) : ses dons la multiplient sans jamais la finir. */
const VIE_SANS_FIN = Infinity;
/** La longévité que joue la partie : celle de l'espèce, ou une vie que l'âge n'use pas. */
export const vieDansLaPartie = (vie: number, vieillesse = true): number => (vieillesse ? vie : VIE_SANS_FIN);

/** `vie` : la longévité de cette personne ; `adulte`, l'âge adulte de son espèce, qui clôt l'enfance de qui n'a pas d'âge. */
export function ageDeLaVie(age: number, vie: number, adulte = 18): AgeDeLaVie {
  if (estSansAge(vie)) return age < adulte ? "childhood" : "prime";
  return DEBUTS.find(([, part]) => age >= vie * part)?.[0] ?? "childhood";
}

/** Vigueur, Réflexes et Puissance, les armes et le corps : ce qu'un livre n'enseigne pas loin (`book_max`), hors de la Volonté. */
export const duCorps = (c: Pick<CompetenceDuJeu, "core" | "book_max">): boolean => (c.core ? c.core !== "will" : c.book_max !== undefined);

/** Ce que l'âge change à l'apprentissage : l'enfance prend vite les langues et le corps, la vieillesse apprend le corps à moitié, sauf dans une partie sans vieillesse. */
export function facteurDeLAge(age: AgeDeLaVie, c: { corps: boolean; langue: boolean }, vieillesse = true): number {
  if (age === "childhood") return c.corps || c.langue ? 1.5 : 1;
  return vieillesse && (age === "old" || age === "great") && c.corps ? 0.5 : 1;
}

/** Ce qu'une année a pris : un niveau d'une compétence, et ce qu'il en reste. `rust` : faute de pratique (Mémoire courte). */
export interface NiveauPerdu {
  age: number;
  key: string;
  name: string;
  level: number;
  rust?: true;
}

export interface VieQuiPasse {
  /** Qui, pour la graine. */
  id: string;
  graine: number;
  /** La longévité de l'espèce ; ses dons la changent ici. */
  vie: number;
  dons: DonsPortes;
  catalogue: CatalogueDeCompetences;
}

/** Le DD de l'année, ou `null` s'il ne se lance rien. */
function ddDeLAnnee(age: number, vie: number, plusTot: boolean): number | null {
  if (estSansAge(vie)) return null;
  const reel = ageDeLaVie(age, vie);
  // « Vieillesse précoce » : une tranche plus tôt, sans jamais avancer la mort.
  const tranche = !plusTot ? reel : reel === "prime" ? "mature" : reel === "mature" ? "old" : reel;
  if (tranche === "childhood" || tranche === "prime") return null;
  if (tranche === "mature" && age % PAS_EN_MATURITE !== 0) return null;
  return DD_DE_BASE + TRANCHES[tranche] + (reel === "great" ? DD_PAR_ANNEE_DE_TROP * Math.ceil(age - vie) : 0);
}

const niveaux = (p: PratiqueGardee, key: string): number => niveauDe(p.hours[key] ?? 0);

/**
 * Vivre de `de` (exclu) à `a` (compris), anniversaire après anniversaire. Un
 * jet raté ôte un niveau à une compétence du corps tirée au sort ; au grand
 * âge, une Vigueur à zéro est la mort. `mort` : l'âge où elle vient.
 */
export function vivreJusqua(p: PratiqueGardee, qui: VieQuiPasse, de: number, a: number): { pratique: PratiqueGardee; pertes: NiveauPerdu[]; jets: number; mort: number | null } {
  const vie = longeviteSousDons(qui.vie, qui.dons);
  const marques = qui.dons.map(({ don }) => don.aging);
  const [avantage, plusTot, rouille] = [marques.some((m) => m?.advantage), marques.some((m) => m?.early), marques.some((m) => m?.rust)];
  const corps = qui.catalogue.filter(duCorps);
  const vigueur = qui.catalogue.find((c) => c.core === "vigor");
  const pertes: NiveauPerdu[] = [];
  let pratique = p;
  let jets = 0;
  const oter = (c: CompetenceDuJeu, age: number, rust = false) => {
    const level = niveaux(pratique, c.key) - 1;
    pratique = accorder(pratique, { key: c.key, level });
    pertes.push({ age, key: c.key, name: c.name, level, ...(rust ? { rust: true as const } : {}) });
  };
  for (let age = Math.floor(de) + 1; age <= a; age++) {
    if (rouille) {
      // Un an sans une heure de plus. La première année ne compare rien.
      const avant = pratique.aged?.hours;
      if (avant) for (const c of qui.catalogue) if (niveaux(pratique, c.key) > 0 && (pratique.hours[c.key] ?? 0) <= (avant[c.key] ?? 0)) oter(c, age, true);
      if (pratique.aged) pratique = { ...pratique, aged: { ...pratique.aged, hours: pratique.hours } };
    }
    const dd = ddDeLAnnee(age, vie, plusTot);
    if (dd === null) continue;
    const rng = new SeededRng(deriveSeed(qui.graine >>> 0, "vieillesse", qui.id, age));
    const d20 = () => rng.nextInt(20) + 1;
    const [premier, second] = [d20(), d20()];
    jets += 1;
    const de20 = avantage ? Math.max(premier, second) : premier;
    if (de20 + (vigueur ? niveaux(pratique, vigueur.key) : 0) < dd) {
      const restantes = corps.filter((c) => niveaux(pratique, c.key) > 0);
      if (restantes.length > 0) oter(restantes[rng.nextInt(restantes.length)]!, age);
    }
    if (ageDeLaVie(age, vie) === "great" && vigueur && niveaux(pratique, vigueur.key) === 0) return { pratique, pertes, jets, mort: age };
  }
  return { pratique, pertes, jets, mort: null };
}

/**
 * Régler ce que le temps a pris depuis la dernière fois. `jour` : un compteur
 * de jours qui avance (celui de la scène, ou celui du calendrier). La première
 * fois, on note seulement l'âge d'aujourd'hui : ce qui précède est déjà vécu.
 * `null` : pas d'année de plus, rien à écrire.
 */
export function regler(p: PratiqueGardee, qui: VieQuiPasse, temps: { ageConnu: number | null; jour: number; joursParAn: number; suspendu?: boolean }): ReturnType<typeof vivreJusqua> | null {
  const { ageConnu, jour, joursParAn } = temps;
  const depuis = p.aged;
  if (!depuis) return ageConnu === null ? null : { pratique: { ...p, aged: { age: Math.floor(ageConnu), day: jour } }, pertes: [], jets: 0, mort: null };
  // Une horloge ramenée en arrière (un tour annulé, un calendrier corrigé) ne rajeunit personne : on repart de là.
  if (jour < depuis.day) return { pratique: { ...p, aged: { ...depuis, day: jour } }, pertes: [], jets: 0, mort: null };
  const ans = Math.floor((jour - depuis.day) / joursParAn);
  if (ans < 1) return null;
  const jourRegle = depuis.day + ans * joursParAn;
  if (temps.suspendu) return { pratique: { ...p, aged: { ...depuis, day: jourRegle } }, pertes: [], jets: 0, mort: null };
  const r = vivreJusqua(p, qui, depuis.age, depuis.age + ans);
  return { ...r, pratique: { ...r.pratique, aged: { ...(r.pratique.aged ?? depuis), age: depuis.age + ans, day: jourRegle } } };
}
