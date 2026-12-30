import { estUnPeuple } from "./bandes";
import { PART_ORDINAIRE, PART_QUI_PESE } from "./vice";
import { z } from "zod";
import { SeededRng } from "../dice/rng";
import { applyDelta, clamp } from "../psyche/apply";
import { INTEREST_KEYS, type InterestKey } from "../psyche/interests";
import type { SettlementBlockData, SettlementHistoryPresent, SettlementShare } from "../schemas/blocks/settlement";
import { zArmesEcrites } from "./armes";
import { zFiscalEcrit } from "./finances";
import { MORES_AXES, type MoresAxis } from "./moeurs";
import { zPouvoirEcrit } from "./politiqueEnVille";
import { hostile } from "./puissances";
import { deriveSeed } from "./seed";

/**
 * V3.2-33 — Le régime d'une ville (specs/vie-du-monde.md §6, ADR 0115).
 *
 * Sept agrégats de −100 à +100, comme les pôles de psyché : stabilité,
 * emprise, légitimité, cohésion, prospérité, criminalité, corruption. Plus
 * deux à quatre groupes d'intérêt tirés des métiers (Victoria 3), dont la
 * satisfaction pèse sur la légitimité.
 *
 * Chaque agrégat a un **équilibre**, réglé par le MJ, et une **valeur du
 * jour**, que les événements et les intrigues déplacent. La valeur revient
 * lentement vers l'équilibre : on ne stocke que la valeur à la semaine du
 * dernier choc, et la valeur d'aujourd'hui se CALCULE (règle 16). Une ville
 * sans événement s'est remise en quelques mois.
 *
 * Secret de MJ (décision 8 de la spec) : le bloc `regime` est toujours
 * réservé au MJ ; les joueurs n'en perçoivent que des signes.
 *
 * Module PUR.
 */

export const REGIME_AGGREGATES = [
  "stability",
  "grip",
  "legitimacy",
  "cohesion",
  "prosperity",
  "crime",
  "corruption",
] as const;
export type RegimeAggregate = (typeof REGIME_AGGREGATES)[number];
export type RegimeValues = Record<RegimeAggregate, number>;

const zValue = z.number().int().min(-100).max(100);
const zValues = z.object({
  stability: zValue.default(0),
  grip: zValue.default(0),
  legitimacy: zValue.default(0),
  cohesion: zValue.default(0),
  prosperity: zValue.default(0),
  crime: zValue.default(0),
  corruption: zValue.default(0),
});
const NEUTRAL = (): RegimeValues => ({ stability: 0, grip: 0, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 0, corruption: 0 });

export const zInterestGroup = z.object({
  /** La clé du métier dont le groupe est tiré (bloc `settlement`, `trades`). */
  key: z.string().trim().min(1).max(64),
  satisfaction: zValue,
});
export type InterestGroup = z.infer<typeof zInterestGroup>;

/**
 * V3.2-40 — la norme d'une ville sur un centre d'intérêt (specs/vie-du-monde.md
 * §10.3), de −100 (condamné) à +100 (valorisé). Réglée par le MJ ; seules
 * les valeurs non nulles sont stockées. L'emprise dit à quel point on la
 * fait respecter (`facade.ts`).
 */
export const zInterestNorm = z.object({
  key: z.enum(INTEREST_KEYS),
  value: zValue.refine((v) => v !== 0, "Une norme à zéro ne se stocke pas."),
});
export type InterestNorm = z.infer<typeof zInterestNorm>;

/** Les semaines de chocs gardées : une année de jeu et de la marge, tout calendrier compris. */
export const SHOCK_WEEKS = 80;

export const zRegimeBlockData = z.object({
  __v: z.literal(1),
  equilibrium: zValues.default(NEUTRAL()),
  current: zValues.default(NEUTRAL()),
  /** La semaine de `current` ; `null` tant qu'aucun choc ne l'a déplacée (elle vaut alors l'équilibre). */
  asOfWeek: z.number().int().nullable().default(null),
  interestGroups: z
    .array(zInterestGroup)
    .max(4)
    .refine((g) => new Set(g.map((x) => x.key)).size === g.length, "Un groupe apparaît deux fois")
    .default([]),
  /** V3.2-40 — facultatif, donc sans changement de version. */
  norms: z
    .array(zInterestNorm)
    .max(INTEREST_KEYS.length)
    .refine((n) => new Set(n.map((x) => x.key)).size === n.length, "Une norme apparaît deux fois")
    .default([]),
  /**
   * V4-220 (specs/histoire-du-monde.md §13.8) — les chocs reçus depuis un peu
   * plus d'un an, sur les deux agrégats qui remontent à l'histoire : des faits
   * datés (la semaine), que le pas annuel additionne. Facultatif, donc sans
   * changement de version.
   */
  shocks: z.array(z.object({ week: z.number().int(), aggregate: z.enum(["prosperity", "stability"]), delta: z.number().finite() })).max(2 * SHOCK_WEEKS).optional(),
  /** V4-277 (specs/societes.md §2.13) — le pouvoir écrit par le MJ : des axes du régime, des lois posées ou retirées. Ne vaut que dans une capitale. */
  power: zPouvoirEcrit.optional(),
  /** V4-340 (specs/societes.md §7.10) — l'impôt et les armes écrits par le MJ, axe par axe. Ne valent que dans une capitale. */
  fiscal: zFiscalEcrit.optional(),
  arms: zArmesEcrites.optional(),
});
export type RegimeBlockData = z.infer<typeof zRegimeBlockData>;

export const DEFAULT_REGIME_BLOCK_DATA: RegimeBlockData = {
  __v: 1,
  equilibrium: NEUTRAL(),
  current: NEUTRAL(),
  asOfWeek: null,
  interestGroups: [],
  norms: [],
};

/** Les normes en dictionnaire, pour `applyFacades`. */
export function normsRecord(r: Pick<RegimeBlockData, "norms">): Partial<Record<InterestKey, number>> {
  return Object.fromEntries(r.norms.map((n) => [n.key, n.value]));
}

/** Demi-vie d'un écart à l'équilibre : la moitié du choc s'efface en six semaines. */
const HALF_LIFE_WEEKS = 6;
/** Poids de la satisfaction moyenne des groupes d'intérêt sur l'équilibre de la légitimité. */
const GROUPS_WEIGHT = 0.4;
/** Ce que coûte l'emprise répressive à la légitimité, à l'équilibre (spec §6.1, Tropico). */
const GRIP_COST = 0.25;

/**
 * L'équilibre effectif : celui du MJ, plus ce que les groupes d'intérêt et
 * la répression font à la légitimité. Calculé, jamais stocké.
 */
export function effectiveEquilibrium(r: RegimeBlockData): RegimeValues {
  const out = { ...r.equilibrium };
  const groups = r.interestGroups;
  const meanSatisfaction = groups.length === 0 ? 0 : groups.reduce((s, g) => s + g.satisfaction, 0) / groups.length;
  const gripCost = Math.max(0, r.equilibrium.grip) * GRIP_COST;
  out.legitimacy = clamp(Math.round(out.legitimacy + meanSatisfaction * GROUPS_WEIGHT - gripCost), -100, 100);
  return out;
}

/** Les agrégats à la semaine `week` : l'écart au dernier choc fond vers l'équilibre. */
export function regimeAt(r: RegimeBlockData, week: number): RegimeValues {
  const eq = effectiveEquilibrium(r);
  if (r.asOfWeek === null) return eq;
  const elapsed = Math.max(0, week - r.asOfWeek);
  const remains = Math.pow(0.5, elapsed / HALF_LIFE_WEEKS);
  const out = NEUTRAL();
  for (const a of REGIME_AGGREGATES) {
    // `|| 0` : un écart fondu à « −0 » est un zéro comme un autre.
    out[a] = clamp(Math.round(eq[a] + (r.current[a] - eq[a]) * remains), -100, 100) || 0;
  }
  return out;
}

/**
 * Un choc sur un agrégat (un événement, une étape d'intrigue) : on part de
 * la valeur du jour, on applique le delta amorti comme un pôle de psyché
 * (`applyDelta`), et on date le résultat. L'équilibre ne bouge jamais : seul
 * le MJ le règle.
 */
export function applyRegimeEffect(r: RegimeBlockData, week: number, aggregate: RegimeAggregate, delta: number): RegimeBlockData {
  const today = regimeAt(r, week);
  const next = { ...r, current: { ...today, [aggregate]: applyDelta(today[aggregate], delta) }, asOfWeek: week };
  return aggregate === "prosperity" || aggregate === "stability" ? { ...next, shocks: withShock(r.shocks ?? [], week, aggregate, delta) } : next;
}

type Shock = NonNullable<RegimeBlockData["shocks"]>[number];

/** V4-220 — le choc rejoint ceux de sa semaine ; les plus vieux que `SHOCK_WEEKS` s'oublient. */
function withShock(shocks: readonly Shock[], week: number, aggregate: Shock["aggregate"], delta: number): Shock[] {
  const same = shocks.find((s) => s.week === week && s.aggregate === aggregate);
  const next = same ? shocks.map((s) => (s === same ? { ...s, delta: s.delta + delta } : s)) : [...shocks, { week, aggregate, delta }];
  return next.filter((s) => s.week > week - SHOCK_WEEKS).slice(-2 * SHOCK_WEEKS);
}

/** Les deux à quatre métiers les plus présents de la ville deviennent ses groupes d'intérêt, satisfaits à 0. */
export function deriveInterestGroups(trades: readonly SettlementShare[]): InterestGroup[] {
  return [...trades]
    .sort((a, b) => b.share - a.share || a.key.localeCompare(b.key))
    .slice(0, 4)
    .map((t) => ({ key: t.key, satisfaction: 0 }));
}

const PROSPERITY_BY_WEALTH: Record<SettlementBlockData["wealth"], number> = { modeste: -20, correcte: 5, reputee: 30 };

/**
 * Un régime de départ lu sur la ville : la richesse fait la prospérité, la
 * taille fait la criminalité et la corruption, un peu de bruit à graine fixe
 * fait le reste. Le MJ le corrige ensuite à la main ; la chronique (couche 3)
 * le fixera un jour.
 */
export function initialRegime(settlement: SettlementBlockData): RegimeBlockData {
  const rng = new SeededRng(deriveSeed(settlement.seed, "regime"));
  const noise = () => rng.nextInt(21) - 10;
  // De 0 (hameau) à 1 (grande capitale), sur une échelle logarithmique.
  const size = clamp(Math.log10(Math.max(1, settlement.population) / 100) / 3, 0, 1);
  const equilibrium: RegimeValues = {
    stability: clamp(15 + noise(), -100, 100),
    grip: clamp(Math.round(10 + 20 * size) + noise(), -100, 100),
    legitimacy: clamp(10 + noise(), -100, 100),
    cohesion: clamp(Math.round(25 - 20 * size) + noise(), -100, 100),
    prosperity: clamp(PROSPERITY_BY_WEALTH[settlement.wealth] + noise(), -100, 100),
    crime: clamp(Math.round(-30 + 50 * size) + noise(), -100, 100),
    corruption: clamp(Math.round(-20 + 30 * size) + noise(), -100, 100),
  };
  const h = settlement.history_present;
  if (h) ajouterLHeritage(equilibrium, h, settlement.population);
  return { __v: 1, equilibrium, current: { ...equilibrium }, asOfWeek: null, interestGroups: deriveInterestGroups(settlement.trades), norms: [] };
}

/** V3.2-195 — la stabilité de l'État qui donne l'équilibre ordinaire de la ville (15) ; chaque dixième de plus ou de moins vaut 10 points. */
const STABILITE_DE_REFERENCE = 0.6;

/**
 * V4-35 (specs/histoire-du-monde.md §14.5) — ce que des mœurs extrêmes font à
 * l'équilibre : là où l'on aime obéir, l'emprise est forte et le pouvoir
 * reconnu ; l'entraide et la piété tiennent les gens ensemble.
 */
const MOEURS_DU_REGIME: ReadonlyArray<readonly [RegimeAggregate, MoresAxis, number]> = [
  ["grip", "freedom", -20],
  ["legitimacy", "freedom", -10],
  ["cohesion", "mutual_aid", 15],
  ["cohesion", "piety", 5],
  ["crime", "mutual_aid", -8],
];

/** V4-217 — l'écart au poids ordinaire du vice où il corrompt au plus. */
const VICE_AU_PLUS = 0.08;

/**
 * V3.2-195 (spec §7.5) — l'équilibre d'une ville tirée d'une carte hérite du
 * présent de l'histoire : la stabilité de son État, une famine (la
 * prospérité tombe, le crime monte), une épidémie, une guerre, des réfugiés
 * (la cohésion se tend), V4-35 : ses mœurs. Une famine ou une épidémie finie récemment pèse à
 * moitié. Les chiffres vivent ici, jamais dans un prompt (règle 8).
 */
function ajouterLHeritage(eq: RegimeValues, h: SettlementHistoryPresent, population: number): void {
  const add = (a: RegimeAggregate, d: number) => {
    eq[a] = clamp(Math.round(eq[a] + d), -100, 100);
  };
  if (h.stability !== null) add("stability", (h.stability - STABILITE_DE_REFERENCE) * 100);
  if (h.famine) {
    const poids = h.famine.end === null ? 1 : 0.5;
    add("prosperity", -(10 + 30 * h.famine.force) * poids);
    add("stability", -8 * poids);
    add("crime", 6 * poids);
  }
  if (h.epidemic) {
    const poids = h.epidemic.end === null ? 1 : 0.5;
    add("prosperity", -6 * poids);
    add("stability", -6 * poids);
    add("cohesion", -4 * poids);
  }
  if (h.war) {
    add("stability", -5);
    add("grip", 5);
  }
  // V4-42 : la peur vide les marchés ; qui règne ou veille tient les gens.
  if (h.power) {
    const poids = h.power.seat ? 1 : 0.7;
    if (hostile(h.power.conduct)) {
      add("prosperity", -12 * poids);
      add("stability", -8 * poids);
    } else if (h.power.conduct === "rules") add("grip", 15 * poids);
    else add("stability", 5 * poids);
  }
  if (h.mores) for (const [agregat, axe, poids] of MOEURS_DU_REGIME) add(agregat, (poids * h.mores[MORES_AXES.indexOf(axe)]) / 10);
  // V4-216 (§13.8) : une bande vit des routes de la ville ; une compagnie qui attend un contrat n'y prend rien.
  if (h.bands?.some((b) => b.genre !== "mercenaires" && !estUnPeuple(b.genre))) add("crime", 8);
  // V4-217 (spec §13.8) : une ville où la drogue pèse a plus de crime et travaille moins ; le vice corrompt, au plus de 10.
  if (h.vice) {
    if (h.vice.users > PART_QUI_PESE) {
      add("crime", 10);
      add("prosperity", -5);
    }
    add("corruption", 10 * Math.min(1, Math.max(0, h.vice.weight - PART_ORDINAIRE.vice) / VICE_AU_PLUS));
  }
  // V4-338 : un trafic qui dure malgré l'interdit paie la garde ; au plus autant que le vice lui-même.
  if (h.shadow?.graft) add("corruption", h.shadow.graft);
  if (h.refugees > 0) add("cohesion", -Math.min(20, (200 * h.refugees) / Math.max(1, population)));
}

/** V4-220 — ce que le présent de l'histoire ajoute, seul, à l'équilibre d'une ville : zéro partout sans histoire. */
export function heritageDeLHistoire(present: SettlementHistoryPresent | undefined, population: number): RegimeValues {
  const out = NEUTRAL();
  if (present) ajouterLHeritage(out, present, population);
  return out;
}

type VilleEtHistoire = Pick<SettlementBlockData, "history_present" | "population">;

/**
 * V4-220 (specs/histoire-du-monde.md §13.8) — l'héritage vivant : ce que
 * l'équilibre d'une ville gagne ou perd quand son présent change. Une famine
 * finie rend la prospérité qu'elle avait prise, sans rien garder de plus.
 */
export function ecartDHeritage(avant: VilleEtHistoire, apres: VilleEtHistoire): RegimeValues {
  const a = heritageDeLHistoire(avant.history_present, avant.population);
  const b = heritageDeLHistoire(apres.history_present, apres.population);
  const out = NEUTRAL();
  for (const k of REGIME_AGGREGATES) out[k] = b[k] - a[k];
  return out;
}

/** Le régime d'une ville dont le présent vient de changer ; `null` quand son équilibre ne bouge pas. Un réglage du MJ reste sous l'écart. */
export function suivreLHistoire(r: RegimeBlockData, avant: VilleEtHistoire, apres: VilleEtHistoire): RegimeBlockData | null {
  const ecart = ecartDHeritage(avant, apres);
  if (REGIME_AGGREGATES.every((k) => ecart[k] === 0)) return null;
  const equilibrium = { ...r.equilibrium };
  for (const k of REGIME_AGGREGATES) equilibrium[k] = clamp(equilibrium[k] + ecart[k], -100, 100) || 0;
  return { ...r, equilibrium };
}
