import type { Groupe } from "./groupes";
import { aVoix, AXES_DU_REGIME, CLES_D_AXES, type AxeDuRegime, type Regime, type Vestige } from "./regimeAxes";

/**
 * V4-277 (`specs/societes.md` §2.4) — ce qui déplace un régime : des faits du
 * journal, et rien d'autre. Aucun dé, aucun tirage : le même fait sur le même
 * régime fait toujours la même chose. Toute la table est un choix maison.
 *
 * Module PUR.
 */

/** Du plus lourd au plus léger : quand une année en porte plusieurs, un seul déplace, et c'est le premier. */
export const FAITS_DU_REGIME = [
  /** La mort de la personne sur qui tout reposait. */
  "leader_dead",
  /** Une révolte gagnée contre un petit cercle : qui la menait prend le pouvoir. */
  "leader_crowned",
  /** V4-341 : l'armée a pris le pouvoir. */
  "coup",
  /** Une contestation qui a obtenu une charte. */
  "charter_won",
  /** Une puissance s'assied et règne (V4-42). */
  "power_rules",
  "defeat",
  /** Un tribunal de la foi, un schisme, une foi d'État nouvelle, là où l'on croit fort. */
  "holy_law",
  /** Une persécution, une purge. */
  "purge",
  /** Un trésor vide et une guerre à payer : qui a besoin d'un impôt consenti convoque. */
  "consent",
  /** Un tribut, une régie, un monopole : le pouvoir se passe d'assemblée. */
  "rent",
  /** Un trésor vide, et des riches sans voix. */
  "voice_bought",
  /** Une longue guerre sans défaite : qui l'a portée veut voix. */
  "arms_served",
] as const;
export type FaitDuRegime = (typeof FAITS_DU_REGIME)[number];

/** Ceux-là n'attendent pas : ils brisent un régime, ils ne l'usent pas. */
const SANS_ATTENDRE: ReadonlySet<FaitDuRegime> = new Set(["leader_dead", "leader_crowned", "coup", "charter_won", "power_rules"]);
/** Un régime qui vient de changer tient au moins une génération avant qu'un fait ordinaire le déplace encore. */
export const REPOS_DU_REGIME = 20;

export type Deplacement = { [A in AxeDuRegime]: { axe: A; valeur: Regime[A] } }[AxeDuRegime];
const vers = <A extends AxeDuRegime>(axe: A, valeur: Regime[A]) => ({ axe, valeur }) as Deplacement;

const MAIN_DE_PLUS: Record<Regime["powers"], Regime["powers"] | null> = { one: "two", two: "three", three: "four", four: null, scattered: null };
const MAIN_DE_MOINS: Record<Regime["powers"], Regime["powers"] | null> = { one: null, two: "one", three: "two", four: "three", scattered: null };

/** Les pas qu'un fait voudrait faire, dans l'ordre ; le premier qui change quelque chose est fait. */
const PAS: Record<FaitDuRegime, (r: Regime) => readonly (Deplacement | false | null)[]> = {
  leader_dead: (r) => [r.legitimacy_source === "person" && vers("legitimacy_source", r.lawmaker === "one" ? "tradition" : "law")],
  leader_crowned: () => [vers("lawmaker", "one"), vers("legitimacy_source", "person")],
  coup: () => [vers("lawmaker", "one"), vers("legitimacy_source", "force")],
  charter_won: (r) => {
    const main = MAIN_DE_PLUS[r.powers];
    return [main && vers("powers", main), r.lawmaker === "one" && vers("lawmaker", "council"), vers("legitimacy_source", "law")];
  },
  power_rules: () => [vers("lawmaker", "one"), vers("legitimacy_source", "force")],
  // Ni la coutume ni les dieux ne perdent une guerre : là, on garde qui fait la loi.
  defeat: (r) => {
    const main = MAIN_DE_MOINS[r.powers];
    return [["council", "representatives", "assembly"].includes(r.lawmaker) && vers("lawmaker", "one"), main && vers("powers", main), r.lawmaker === "one" && vers("term", "life")];
  },
  holy_law: () => [vers("legitimacy_source", "faith"), vers("lawmaker", "revealed")],
  purge: (r) => [r.voice === "adults" && vers("voice", "owners"), r.belonging !== "faith" && r.belonging !== "species" && vers("belonging", "blood")],
  consent: (r) => [(r.lawmaker === "one" || r.lawmaker === "council") && vers("lawmaker", "representatives")],
  rent: (r) => [r.lawmaker === "representatives" && vers("lawmaker", "one")],
  voice_bought: (r) => [(r.voice === "none" || r.voice === "house_heads" || r.voice === "arms") && vers("voice", "owners"), r.belonging === "blood" && vers("belonging", "purchase")],
  arms_served: (r) => [(r.voice === "none" || r.voice === "house_heads") && vers("voice", "arms")],
};

/** Des gens en armes et l'entraide gardent l'assemblée de tous, même battue. */
export interface CeQuiTient {
  entraide: number;
  guerrier: number;
}
const TIENT = 0.2;

/** L'année du dernier déplacement : celle du vestige le plus récent. */
export const dernierDeplacement = (vestiges: readonly Vestige[]): number | null => vestiges[0]?.[2] ?? null;

/** Ce que les faits de l'année font d'un régime ; `null` : rien ne bouge. */
export function deplacementDe(faits: ReadonlySet<FaitDuRegime>, r: Regime, vestiges: readonly Vestige[], annee: number, m: CeQuiTient): { fait: FaitDuRegime; pas: Deplacement } | null {
  const dernier = dernierDeplacement(vestiges);
  const repose = dernier !== null && annee - dernier < REPOS_DU_REGIME;
  for (const fait of FAITS_DU_REGIME) {
    if (!faits.has(fait) || (repose && !SANS_ATTENDRE.has(fait))) continue;
    if (fait === "defeat" && r.lawmaker === "assembly" && m.entraide >= TIENT && m.guerrier >= 0) continue;
    const pas = PAS[fait](r).find((p): p is Deplacement => Boolean(p) && r[(p as Deplacement).axe] !== (p as Deplacement).valeur);
    if (pas) return { fait, pas };
  }
  return null;
}

/** Un vestige donne raison à un groupe quand il avait voix sous l'ancien régime et ne l'a plus : il invoque la vieille charte. */
export function vestigeDonneRaison(g: Groupe, r: Regime, vestiges: readonly Vestige[]): boolean {
  if (vestiges.length === 0 || aVoix(g, r)) return false;
  return vestiges.some(([axe, valeur]) => {
    const cle = CLES_D_AXES[axe]!;
    return aVoix(g, { ...r, [cle]: AXES_DU_REGIME[cle][valeur] } as Regime);
  });
}
