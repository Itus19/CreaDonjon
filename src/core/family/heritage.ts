import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { usagesDeLIntime } from "../worldgen/intime";
import { loisQueLUsageContredit, parenteDeLaVille, partDesFoyersAPlusieurs, partSansConjoint, SEUIL_DE_VALEUR, type CranDeParente, type Parente } from "../worldgen/parente";
import { villeDeParenteDeLaPage } from "../worldgen/parenteEnVille";
import { rangDeValeur } from "../worldgen/valeurs";
import { AGE_ADULTE } from "./ages";
import { nomDuProche, parseKinId, type CalculFamilial, type Foyer, type Genre, type KinLink, type ParenteDuFoyer, type Proche } from "./family";

/**
 * V4-329 (`specs/societes.md` §4.4, §4.7, §4.8, ADR 0202) — ce que la parenté
 * d'une ville fait d'une maison : qui hérite, qui l'on adopte, qui vit sous le
 * toit, quel nom on porte, et les trois torts qui en naissent.
 *
 * Tout se recalcule, rien n'est gardé (règle 16). Sans parenté (`null`), c'est
 * la maison d'avant : l'aîné·e, le nom de l'ancre.
 *
 * Module PUR.
 */

/** La parenté qu'un foyer lit, d'après la page de sa ville ; `null` : ce monde n'en a pas. */
export function parenteDuFoyer(ville: SettlementBlockData | undefined): ParenteDuFoyer | null {
  const v = ville && villeDeParenteDeLaPage(ville);
  if (!v) return null;
  const parente = parenteDeLaVille(v, ville.kinship);
  return {
    parente,
    plusieurs: partDesFoyersAPlusieurs(v, parente),
    seuls: partSansConjoint(v, parente),
    lignage: (v.valeurs[rangDeValeur("kinship")] ?? 0) > SEUIL_DE_VALEUR,
    enfants: usagesDeLIntime(ville.history_present)!.children,
    valeurs: v.valeurs,
    ...(loisQueLUsageContredit(v.lois, parente).includes("one_spouse") ? { uneSeuleReconnue: true as const } : {}),
  };
}

// ——— Hériter ————————————————————————————————————————————————————————————————

/** Ce qu'une maison retient de la parenté de sa ville pour savoir qui hérite. */
export type RegleDHeritage = Pick<ParenteDuFoyer, "lignage" | "enfants"> & { inheritance: CranDeParente<"inheritance">; authority: CranDeParente<"authority"> };

export const regleDHeritage = (p: ParenteDuFoyer): RegleDHeritage => ({ lignage: p.lignage, enfants: p.enfants, inheritance: p.parente.inheritance, authority: p.parente.authority });

/** Un seul prend la maison ; ailleurs elle se partage, se garde ensemble, ou n'est à personne. */
export const UN_SEUL_HERITIER: ReadonlySet<RegleDHeritage["inheritance"]> = new Set(["eldest", "youngest", "daughter"]);

/** Ce qu'il faut savoir de quelqu'un pour dire son droit. */
export type Pretendant = Pick<Proche, "id" | "age" | "genre" | "horsUnion" | "adopte">;

/** Avant les autres enfants (0), après eux (1) ou jamais (`null`) : l'adoption et la naissance hors union. */
function rangDuDroit(p: Pretendant, r: RegleDHeritage): 0 | 1 | 2 | null {
  if (p.horsUnion) return r.enfants === "outcast" ? null : r.enfants === "lesser" ? 2 : 0;
  return p.adopte && r.lignage ? 1 : 0;
}

const parAge = (a: Pretendant, b: Pretendant) => (b.age ?? 0) - (a.age ?? 0) || a.id.localeCompare(b.id);

/**
 * Les enfants qui ont un droit, dans l'ordre où la règle les appelle. Qui
 * passe après les autres n'est appelé que si personne n'est devant : c'est
 * vrai aussi d'un partage.
 */
export function enfantsAppeles<T extends Pretendant>(enfants: readonly T[], regle: RegleDHeritage | null): T[] {
  const tries = [...enfants].sort(parAge);
  if (!regle) return tries;
  const droits = tries.flatMap((p) => {
    const rang = rangDuDroit(p, regle);
    return rang === null ? [] : [{ p, rang }];
  });
  const premier = Math.min(...droits.map((d) => d.rang));
  const appeles = droits.filter((d) => d.rang === premier).map((d) => d.p);
  if (regle.inheritance === "youngest") return appeles.reverse();
  if (regle.inheritance === "daughter") return [...appeles.filter((p) => p.genre === "f"), ...appeles.filter((p) => p.genre !== "f")];
  return appeles;
}

const adulteVivant = (p: Proche) => p.vivant && (p.age === null || p.age >= AGE_ADULTE);

/** Celles et ceux de la fratrie qu'on appelle faute d'enfant : les sœurs d'abord là où la maison passe par les filles. */
function fratrieAppelee(foyer: Foyer, exclus: ReadonlySet<string>, regle: RegleDHeritage | null): Proche[] {
  const adultes = foyer.proches.filter((p) => p.lien === "sibling" && adulteVivant(p) && !exclus.has(p.id)).sort(parAge);
  return regle?.inheritance === "daughter" ? [...adultes.filter((p) => p.genre === "f"), ...adultes.filter((p) => p.genre !== "f")] : adultes;
}

export interface Heritage {
  /** Qui prend la maison ; `null` : personne en particulier, ou personne du tout. */
  unique: string | null;
  /** Toutes celles et ceux qui en reçoivent une part, l'aîné·e d'abord. */
  parts: string[];
  /** Quelqu'un que la maison adopte, faute d'enfant : il ou elle prend la place d'un enfant. */
  adopte: string | null;
}

/** Une maison qui ne se partage pas et n'a aucun enfant vivant cherche à qui la laisser (§4.4). */
export const maisonQuiAdopte = (foyer: Foyer, regle: RegleDHeritage): boolean =>
  (regle.inheritance === "eldest" || regle.inheritance === "undivided") && enfantsAppeles(foyer.proches.filter((p) => p.lien === "child" && p.vivant), regle).length === 0;

/** Une maison sans enfant qui ne se partage pas adopte une nièce ou un neveu adulte, avant de passer à la fratrie (§4.4). */
function adopterPourLaMaison(calc: CalculFamilial, foyer: Foyer, exclus: ReadonlySet<string>): string | null {
  const neveux = foyer.proches
    .filter((p) => p.lien === "sibling" && !exclus.has(p.id))
    .sort(parAge)
    .flatMap((p) => calc.familleDe(p.id).proches.filter((q) => q.lien === "child" && !q.horsUnion && adulteVivant(q)));
  return neveux.sort(parAge)[0]?.id ?? null;
}

/**
 * Qui hérite d'une personne, selon la règle de sa ville. Sans règle, celle
 * d'avant : l'aîné·e adulte, sinon l'aîné·e, sinon l'aîné·e de la fratrie. Un
 * membre déshérité est toujours passé. Sans `calc`, on n'adopte personne.
 */
export function heritiersDe(foyer: Foyer, regle: RegleDHeritage | null, calc?: CalculFamilial): Heritage {
  const desherites = new Set(foyer.secrets.flatMap((s) => (s.kind === "branche_desheritee" ? [s.membreId] : [])));
  const enfants = enfantsAppeles(foyer.proches.filter((p) => p.lien === "child" && p.vivant && !desherites.has(p.id)), regle);
  const fratrie = fratrieAppelee(foyer, desherites, regle);
  const cran = regle?.inheritance ?? "eldest";
  if (cran === "none") return { unique: null, parts: [], adopte: null };
  const adopte = regle && calc && enfants.length === 0 && (cran === "eldest" || cran === "undivided") ? adopterPourLaMaison(calc, foyer, desherites) : null;
  if (cran === "undivided") return { unique: null, parts: [...enfants.map((p) => p.id), ...(adopte ? [adopte] : []), ...fratrie.map((p) => p.id)], adopte };
  if (cran === "partition") return { unique: null, parts: (enfants.length > 0 ? enfants : fratrie).map((p) => p.id), adopte: null };
  // La maison qui passe par les filles : une fille, même jeune, sinon une sœur, sinon un fils.
  const filles = cran === "daughter" ? enfants.filter((p) => p.genre === "f") : enfants;
  const unique =
    filles.find(adulteVivant)?.id ?? filles[0]?.id ?? (cran === "daughter" ? fratrie.find((p) => p.genre === "f")?.id : undefined) ?? enfants.find(adulteVivant)?.id ?? enfants[0]?.id ?? adopte ?? fratrie[0]?.id ?? null;
  return { unique, parts: unique ? [unique] : [], adopte: unique === adopte ? adopte : null };
}

// ——— Les torts que la règle fait ———————————————————————————————————————————————

/** Les trois torts du §4.7 : ils ne viennent de personne en particulier, mais de l'usage. */
export const TORTS_DE_FAMILLE = ["passed_over", "left_dependent", "set_apart"] as const;
export type TortDeFamille = { kind: (typeof TORTS_DE_FAMILLE)[number]; victimId: string; tenantId: string };

/**
 * Qui la règle lèse à la mort de quelqu'un, et qui en profite : celles et ceux
 * qu'un seul héritier écarte, qui survit et dépend désormais de l'héritier,
 * l'enfant que la ville met à l'écart. Des adultes seulement : un enfant
 * attend (`specs/intrigues.md` §13.1).
 */
export function tortsDeFamille<T extends Pretendant & { lien: KinLink; vivant: boolean }>(proches: readonly T[], tenantId: string | null, regle: RegleDHeritage | null, adulte: (p: T) => boolean): TortDeFamille[] {
  if (!regle || !tenantId) return [];
  const seul = UN_SEUL_HERITIER.has(regle.inheritance);
  const enVie = proches.filter((p) => p.vivant && p.id !== tenantId && adulte(p)).sort(parAge);
  const enfants = enVie.filter((p) => p.lien === "child");
  const ecartes = enfants.filter((p) => p.horsUnion && regle.enfants === "outcast");
  return [
    ...(seul ? enfants.filter((p) => !ecartes.includes(p)).map((p) => ({ kind: "passed_over" as const, victimId: p.id, tenantId })) : []),
    ...(seul && regle.authority === "father" ? enVie.filter((p) => p.lien === "spouse" && p.genre === "f").map((p) => ({ kind: "left_dependent" as const, victimId: p.id, tenantId })) : []),
    ...ecartes.map((p) => ({ kind: "set_apart" as const, victimId: p.id, tenantId })),
  ];
}

// ——— Le toit ————————————————————————————————————————————————————————————————

export interface Toit {
  /** Toutes celles et ceux qui vivent là, dans un ordre stable. */
  membres: string[];
  /** Les couples (ou les unions à plusieurs) de la maison. */
  couples: string[][];
}

/** Une grande maison compte trois à cinq couples (§4.7). */
const COUPLES_MIN = 3;
const COUPLES_MAX = 5;
/** On ne remonte pas plus loin que les arrière-grands-parents pour les trouver. */
const REMONTER = 3;

const enVieDe = (f: Foyer, lien: KinLink) => f.proches.filter((p) => p.lien === lien && p.vivant);
const unisDe = (f: Foyer) => [...enVieDe(f, "spouse"), ...(f.coConjoints ?? []).filter((p) => p.vivant)];

/** Le couple d'une personne, ses enfants et ceux de ses coconjoints qui vivent encore avec lui. */
function menageDe(calc: CalculFamilial, id: string, restent: (p: Proche) => boolean) {
  const f = calc.familleDe(id);
  const adultes = [id, ...unisDe(f).map((p) => p.id)].sort();
  const enfants = [...enVieDe(f, "child"), ...(f.autresEnfants ?? []).filter((p) => p.vivant)].filter(restent).map((p) => p.id);
  return { adultes, enfants, couple: adultes.length > 1 };
}

const mineur = (p: Proche) => p.age !== null && p.age < AGE_ADULTE;
const sansUnion = (calc: CalculFamilial, p: Proche) => mineur(p) || unisDe(calc.familleDe(p.id)).length === 0;

/** Le parent par qui passe la maison : la mère là où l'on vit chez les siens à elle ou quand le nom passe par elle. */
const parentDeLaLigne = (f: Foyer, ligne: Genre) => f.proches.find((p) => p.lien === "parent" && p.genre === ligne) ?? f.proches.find((p) => p.lien === "parent");

/** Le toit vu depuis une personne, sans chercher si elle vit sous celui d'un autre. */
function toitDepuis(calc: CalculFamilial, ego: string, parente: Parente): Toit {
  const membres = new Set<string>();
  const couples = new Map<string, string[]>();
  const loger = (id: string, restent: (p: Proche) => boolean) => {
    const m = menageDe(calc, id, restent);
    for (const x of [...m.adultes, ...m.enfants]) membres.add(x);
    if (m.couple) couples.set(m.adultes.join("|"), m.adultes);
  };
  const f = calc.familleDe(ego);
  if (parente.residence === "longhouse") {
    // Tout le lignage de la ligne : on part d'un aïeul et l'on descend, jusqu'à trois couples au moins et cinq au plus.
    const ligne: Genre = parente.descent === "mother" ? "f" : "m";
    const aieux = [ego];
    for (let i = 0; i < REMONTER; i++) {
      const p = parentDeLaLigne(calc.familleDe(aieux[0]!), ligne);
      if (!p) break;
      aieux.unshift(p.id);
    }
    const vus = new Set<string>();
    const descendre = (id: string, vivant: boolean, generations: number) => {
      if (vus.has(id)) return;
      vus.add(id);
      const g = calc.familleDe(id);
      if (vivant && (couples.size < COUPLES_MAX || unisDe(g).length === 0)) loger(id, (p) => sansUnion(calc, p));
      if (generations === 0) return;
      for (const e of g.proches.filter((p) => p.lien === "child" && !mineur(p))) if (couples.size < COUPLES_MAX) descendre(e.id, e.vivant, generations - 1);
    };
    // Du plus proche au plus lointain : la maison s'arrête au premier aïeul qui réunit assez de monde.
    descendre(ego, true, 0);
    for (let i = aieux.length - 2; i >= 0 && couples.size < COUPLES_MIN; i--) {
      const fils = calc.familleDe(aieux[i + 1]!).proches.find((p) => p.id === aieux[i]);
      descendre(aieux[i]!, fils?.vivant === true, aieux.length - 1 - i);
    }
  } else {
    loger(ego, (p) => sansUnion(calc, p));
    const cote: Genre | null = parente.residence === "his" ? "m" : parente.residence === "hers" ? "f" : null;
    const chez = cote === null ? null : f.genre === cote || unisDe(f).length === 0 ? f : (() => {
      const elu = enVieDe(f, "spouse").find((p) => p.genre === cote);
      return elu ? calc.familleDe(elu.id) : null;
    })();
    // Un couple « à part » n'emmène personne ; sans union, on reste chez ses parents, quel que soit l'usage.
    const parents = chez ?? (unisDe(f).length === 0 ? f : null);
    for (const p of parents ? enVieDe(parents, "parent") : []) loger(p.id, (q) => sansUnion(calc, q));
  }
  return { membres: [...membres].sort(), couples: [...couples.values()].sort((a, b) => a[0]!.localeCompare(b[0]!)) };
}

/**
 * Qui vit sous le même toit que cette personne. Deux personnes d'une même
 * maison calculées à part y trouvent les mêmes gens : on demande d'abord à
 * l'ancre dont elles descendent si elles vivent chez elle.
 */
export function toitDe(calc: CalculFamilial, personne: string, parente: Parente): Toit {
  const ancres = [personne];
  for (let i = 0; i < 8; i++) {
    const origine = calc.ancreDOrigine(ancres[0]!);
    const ancre = origine !== ancres[0]! ? origine : (parseKinId(ancres[0]!)?.ancre ?? null);
    if (ancre === null || ancres.includes(ancre)) break;
    ancres.unshift(ancre);
  }
  for (const a of ancres) {
    const t = toitDepuis(calc, a, parente);
    if (t.membres.includes(personne)) return t;
  }
  return { membres: [personne], couples: [] };
}

// ——— Le nom —————————————————————————————————————————————————————————————————

/** Comment un proche porte le nom de l'ancre : le sien, un autre, ou les deux accolés. */
export type NomDeMaison = "same" | "own" | "joined";

/**
 * Le nom suit la filiation (§4.8) : un enfant porte celui de son père, de sa
 * mère, ou les deux ; un conjoint et l'autre parent gardent le leur. Sans
 * parenté, tout le monde porte le nom de l'ancre, comme avant.
 */
export function nomQuePorte(lien: KinLink, genre: Genre | undefined, genreDeLAncre: Genre | undefined, descent: CranDeParente<"descent"> | null): NomDeMaison {
  if (descent === null || lien === "sibling") return "same";
  if (lien === "spouse") return "own";
  if (descent === "both") return lien === "child" ? "joined" : genre === "f" ? "own" : "same";
  const porteur: Genre = descent === "mother" ? "f" : "m";
  return (lien === "child" ? genreDeLAncre : genre) === porteur ? "same" : "own";
}

/** Le nom d'un proche qui devient page. `accole` : le nom de l'ancre, puis celui de l'autre parent. */
export function nommerLeProche(nomTire: string, nomDeLAncre: string | null, porte: NomDeMaison = "same"): string {
  if (porte === "own") return nomTire.trim();
  const commun = nomDuProche(nomTire, nomDeLAncre);
  const sien = nomTire.trim().split(/\s+/).at(-1)!;
  if (porte === "same" || commun === nomTire.trim() || nomTire.trim().split(/\s+/).length < 2) return commun;
  // Une ancre au nom déjà double ne transmet que sa première moitié : un nom ne grandit pas à chaque génération.
  const [prenom, ...reste] = commun.split(" ");
  return `${prenom} ${reste.join(" ").split("-")[0]}-${sien}`;
}
