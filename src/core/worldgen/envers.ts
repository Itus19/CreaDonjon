import type { FamilleDeDenree } from "../economie/familles";
import { cranDeLaReprobation, CRANS, type Cran, type Pratique } from "./coutumes";
import type { Groupe } from "./groupes";
import type { UsagesDeLIntime } from "./intime";
import { effetsSur, ECHELLES_DE_LOI, estVise, type Cible, type Loi } from "./lois";
import { aVoix, empriseDe, poidsDuGroupe, type Regime } from "./regimeAxes";
import type { CleDeTrace } from "./reponses";
import { FORMES_DE_SERVITUDE, INTERDITE, statutDeForme } from "./servitude";
import { INSTITUTIONS, type Classe, type CleDInstitution } from "./societe";
import { rangDeValeur, type Valeur } from "./valeurs";
import { COMMERCES_DE_L_OMBRE, ENCADRE, INTERDIT } from "./vice";

/**
 * V4-336 (`specs/societes.md` §6, ADR 0204) — l'envers de la loi : ce qui reste
 * d'un interdit, où cela vit, à quel prix, et tenu par qui. Une seule règle pour
 * treize genres d'interdit, et **rien n'est gardé** (règle 16) : ni lieu, ni
 * réseau, ni effectif. Ce module ne crée aucune loi, il lit celles qui existent.
 *
 * La règle tient en trois grandeurs de 0 à 1 : la demande (ce que les gens
 * veulent), le soutien (qui tient à l'interdit) et le zèle de la garde.
 *
 * **Rien de ceci ne va au client** hors d'une découverte (règles 5 et 11) : le
 * résultat sert le moteur et le MJ. Module PUR.
 */

/** Le réglage du monde : `simple` (le défaut), les morceaux d'avant tels quels ; `alive`, la règle vaut pour les treize genres. */
export const REGLAGES_DE_L_OMBRE = ["simple", "alive"] as const;
export type ReglageDeLOmbre = (typeof REGLAGES_DE_L_OMBRE)[number];

/** Liste fermée (§6.2). `knowledge` (V4-345) : un savoir que la ville garde, et qu'il est interdit d'en sortir. */
export const GENRES_D_INTERDIT = ["goods", "substance", "vice", "faith", "current", "magic", "custom", "union", "love", "knowledge", "dissent", "people", "flight"] as const;
export type GenreDInterdit = (typeof GENRES_D_INTERDIT)[number];

export interface Interdit {
  genre: GenreDInterdit;
  /** Unique dans son genre : une famille de denrées, un commerce, une foi, une pratique, un peuple… */
  cle: string;
  /** Depuis combien d'années ; `null` : depuis toujours, ou l'on n'en sait rien. */
  ans: number | null;
}
export const cleDeLInterdit = (i: Pick<Interdit, "genre" | "cle">): string => `${i.genre}:${i.cle}`;

// ——— Ce qu'on lit d'une ville ————————————————————————————————————————————————

/** Une ville voisine, ou un lien qui y mène, vus d'ici. */
export interface LienDeLEnvers {
  /** La ville au bout. */
  ville: string;
  jours: number;
  /** Elle dépend d'un autre État. */
  autreEtat: boolean;
  /** Personne ne tient bien ce chemin : on peut s'y cacher. */
  malGarde: boolean;
  /** Ce qu'on y interdit (`cleDeLInterdit`). */
  interdits: ReadonlySet<string>;
}

/** Les mesures d'une ville, d'où qu'elles viennent : l'histoire simulée ou la page. */
export interface VilleDeLEnvers {
  population: number;
  /** Les vingt-huit valeurs, dans l'ordre de `VALEURS` ; `null` pèse zéro. */
  valeurs: readonly (number | null)[];
  groupes: readonly Groupe[];
  /** `null` dans un monde au réglage politique « simple ». */
  regime: Regime | null;
  /** De −1 à 1. */
  emprise: number;
  /** Celui de `loiDeLaVille`, de 0 à 1 : il compte déjà l'emprise et la corruption. */
  zele: number;
  denrees: readonly { famille: FamilleDeDenree; politique: "ban" | "licensed"; ans: number | null }[];
  /** Ce qui manque de chaque famille sur l'étal, de 0 à 1 ; absent : on ne connaît pas le marché. */
  manque?: Partial<Record<FamilleDeDenree, number>>;
  /** Le statut des quatre commerces de l'ombre (rangs de `STATUTS_LEGAUX`) ; `null` : aucune loi connue. */
  commerces: readonly number[] | null;
  usages: UsagesDeLIntime | null;
  /** Les fois de la ville ; `courant` : née d'une autre, dont elle s'écarte. */
  fois: readonly { cle: string; part: number; cachee: boolean; courant: boolean }[];
  /** Les pratiques que la ville punit, et ce qu'en diraient ses valeurs seules. */
  punies: readonly { pratique: Pratique; sansLaLoi: Cran }[];
  /** Le délit de magie en pleine rue et celui d'union hors de l'usage y ont une peine. */
  magiePunie: boolean;
  unionsPunies: boolean;
  /** Ses traces, et depuis combien d'années. */
  traces: ReadonlyMap<CleDeTrace, number | null>;
  /** Ce que la loi fait de chaque forme de servitude (rangs de `FORMES_DE_SERVITUDE`), et la part de gens tenus. */
  servitude: readonly number[] | null;
  asservis: number;
  /** Le grief du groupe le plus lésé (§2.9), de 0 à 1. */
  grief: number;
  /** Une bande de contrebandiers tient un de ses chemins. */
  contrebandiers: boolean;
  /** V4-345 : les savoirs que son État ou une guilde y garde (`estGarde`). Absent dans l'histoire et au réglage `savoirs` simple. */
  gardes?: readonly string[];
  /** V4-387 : la parenté vit ici, et une limite des naissances y cache des enfants. */
  foyers?: boolean;
  /** V4-338 : un village de fugitifs vit sur un de ses chemins. */
  fugitifs?: boolean;
  port: boolean;
  liens: readonly LienDeLEnvers[];
}

const borner = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const val = (v: Pick<VilleDeLEnvers, "valeurs">, cle: Valeur) => v.valeurs[rangDeValeur(cle)] ?? 0;

// ——— Les interdits d'une ville ——————————————————————————————————————————————

/** Aucune voie légale pour s'opposer, sous une emprise qui surveille au moins. */
const oppositionInterdite = (v: VilleDeLEnvers): boolean =>
  v.traces.has("hidden_resistance") || (v.regime !== null && v.regime.voice === "none" && v.regime.popular_vote === "never" && empriseDe(v.emprise) !== "lets_be");

/** Un peuple à qui l'on refuse un droit d'appartenance (`droitsDe`, §2.6). */
const peuplesEcartes = (v: VilleDeLEnvers): boolean => v.traces.has("persecution") || v.regime?.belonging === "blood" || v.regime?.belonging === "species";

/** V4-387 — ce n'est pas une pratique du §1.4 : un enfant de plus que la loi n'en permet. */
export const ENFANTS_CACHES = "extra_child";

/** Tout ce que cette ville interdit, dans l'ordre de `GENRES_D_INTERDIT`. */
export function interditsDe(v: VilleDeLEnvers): Interdit[] {
  const out: Interdit[] = [];
  const ajouter = (genre: GenreDInterdit, cle: string, ans: number | null = null) => {
    if (!out.some((i) => i.genre === genre && i.cle === cle)) out.push({ genre, cle, ans });
  };
  const depuis = (t: CleDeTrace) => v.traces.get(t) ?? null;

  for (const d of v.denrees) if (d.politique === "ban" && d.famille !== "drugs") ajouter("goods", d.famille, d.ans);
  const drogues = v.denrees.find((d) => d.politique === "ban" && d.famille === "drugs");
  if (drogues || v.commerces?.[0] === INTERDIT) ajouter("substance", "drugs", drogues?.ans ?? null);
  for (const [k, c] of COMMERCES_DE_L_OMBRE.entries()) if (c !== "drugs" && v.commerces?.[k] === INTERDIT) ajouter("vice", c);
  if (v.usages?.sex_work === "forbidden") ajouter("vice", "brothels");
  for (const f of v.fois) if (f.cachee) ajouter(f.courant ? "current" : "faith", f.cle, depuis("inquisition"));
  if (v.traces.has("magic_ban")) ajouter("magic", "practice", depuis("magic_ban"));
  else if (v.magiePunie) ajouter("magic", "public");
  for (const p of v.punies) ajouter("custom", p.pratique);
  for (const d of v.denrees) if (d.politique === "licensed") ajouter("custom", `trade_${d.famille}`, d.ans);
  if (v.foyers && v.traces.has("birth_law")) ajouter("custom", ENFANTS_CACHES, depuis("birth_law"));
  if (v.unionsPunies) ajouter("union", "beyond_custom");
  if (v.traces.has("one_spouse")) ajouter("union", "second", depuis("one_spouse"));
  if (v.usages?.acceptance === "repressed") ajouter("love", "same_gender");
  if (oppositionInterdite(v)) ajouter("dissent", "power", depuis("strong_rule"));
  if (peuplesEcartes(v)) for (const g of v.groupes) if (g.genre === "people") ajouter("people", g.cle, depuis("persecution"));
  for (const s of v.gardes ?? []) ajouter("knowledge", s);
  if (v.asservis > 0) ajouter("flight", "bondage");
  ajouter("flight", "sentence");
  if (v.traces.has("debt_bondage") || (v.servitude && statutDeForme(v.servitude, "debt_bondage") !== INTERDITE)) ajouter("flight", "debt", depuis("debt_bondage"));
  return out.sort((a, b) => GENRES_D_INTERDIT.indexOf(a.genre) - GENRES_D_INTERDIT.indexOf(b.genre));
}

// ——— La demande —————————————————————————————————————————————————————————————

/** Ce que les gens veulent d'une chose, d'après le jugement qu'ils en auraient sans la loi (choix maison ; « privée » vaut 0,6 dans la spec). */
export const DEMANDE_DU_CRAN: Readonly<Record<Cran, number>> = { due: 1, accepted: 0.8, private: 0.6, frowned: 0.4, shunned: 0.2, punished: 0.1, unthinkable: 0 };

/**
 * Ce qui n'est pas une pratique du §1.4 se juge de la même façon : une base et
 * quelques valeurs, `+` plus rejeté, `−` plus voulu. Choix maison.
 */
const PENCHANTS = {
  drugs: { base: 0.05, poids: { purity: 0.3, decorum: 0.3, labour: 0.3, pleasure: -0.4, merriment: -0.3 } },
  gambling: { base: 0, poids: { labour: 0.3, decorum: 0.2, piety: 0.2, merriment: -0.4, commerce: -0.2 } },
  brothels: { base: 0.1, poids: { piety: 0.3, modesty: -0.3, pleasure: -0.5 } },
  pits: { base: 0.1, poids: { concord: 0.4, warlike: -0.5, merriment: -0.2 } },
  magic: { base: 0, poids: { novelty: -0.4, knowledge: -0.4, purity: 0.3, piety: 0.2 } },
  trade: { base: -0.1, poids: { freedom: -0.4, commerce: -0.3, law: 0.3 } },
  beyond_custom: { base: 0.15, poids: { union_choice: -0.6, kinship: 0.3, piety: 0.2 } },
  second: { base: 0.2, poids: { couple: -0.8, piety: 0.2 } },
  // V4-345 : on veut d'un savoir gardé là où l'on aime apprendre, le neuf et le commerce.
  guarded: { base: 0.1, poids: { knowledge: -0.4, novelty: -0.3, commerce: -0.2 } },
  // V4-387 : on garde un enfant de plus là où la famille compte et où l'on tient à sa liberté.
  extra_child: { base: 0, poids: { kinship: -0.4, freedom: -0.3, piety: -0.2 } },
  bondage: { base: 0, poids: { freedom: -0.6, mutual_aid: -0.3, rank: 0.3 } },
  sentence: { base: 0.3, poids: { freedom: -0.4, mutual_aid: -0.2, law: 0.3 } },
  debt: { base: 0.2, poids: { mutual_aid: -0.4, oath: 0.4, commerce: 0.2 } },
} as const satisfies Record<string, { base: number; poids: Partial<Record<Valeur, number>> }>;

const demandeDuPenchant = (v: VilleDeLEnvers, cle: keyof typeof PENCHANTS): number => {
  const { base, poids } = PENCHANTS[cle];
  const reprobation = (Object.entries(poids) as [Valeur, number][]).reduce<number>((r, [k, p]) => r + p * val(v, k), base);
  return DEMANDE_DU_CRAN[cranDeLaReprobation(reprobation, CRANS)];
};

/** Le manque d'une denrée dont on ne connaît pas l'étal. */
const MANQUE_ORDINAIRE = 0.5;
/** La part des gens que cette loi vise un jour : ceux de `drawPenchant` (dix sur cent vers leur genre, treize vers tous, dont la moitié ici). La même partout : seule change la place qu'on leur fait. */
const PART_DES_AMOURS = 0.165;
/** Une ville où l'on garde en secret la fidélité à l'ancien maître a au moins ce grief-là. */
const GRIEF_DE_LA_RESISTANCE = 0.4;

/** Ce que les gens veulent vraiment, de 0 à 1 (§6.3). */
export function demandeDeLInterdit(v: VilleDeLEnvers, i: Pick<Interdit, "genre" | "cle">): number {
  switch (i.genre) {
    case "goods":
      return borner(v.manque?.[i.cle as FamilleDeDenree] ?? MANQUE_ORDINAIRE);
    case "substance":
      return demandeDuPenchant(v, "drugs");
    case "vice":
    case "union":
    case "flight":
      return i.cle in PENCHANTS ? demandeDuPenchant(v, i.cle as keyof typeof PENCHANTS) : 0;
    case "magic":
      return demandeDuPenchant(v, "magic");
    case "custom": {
      const punie = v.punies.find((p) => p.pratique === i.cle);
      return punie ? DEMANDE_DU_CRAN[punie.sansLaLoi] : i.cle.startsWith("trade_") ? demandeDuPenchant(v, "trade") : i.cle === ENFANTS_CACHES ? demandeDuPenchant(v, "extra_child") : 0;
    }
    case "faith":
    case "current":
      return borner(v.fois.find((f) => f.cle === i.cle)?.part ?? 0);
    case "people":
      return borner(v.groupes.find((g) => g.genre === "people" && g.cle === i.cle)?.part ?? 0);
    case "love":
      return PART_DES_AMOURS;
    case "dissent":
      return borner(Math.max(v.grief, v.traces.has("hidden_resistance") ? GRIEF_DE_LA_RESISTANCE : 0));
    case "knowledge":
      return demandeDuPenchant(v, "guarded");
  }
}

// ——— Le soutien —————————————————————————————————————————————————————————————

/** La loi du catalogue (§2.7) qui porte cet interdit : elle dit qui y gagne. `null` : aucune, on lit `QUI_Y_TIENT`. */
function loiDeLInterdit(v: VilleDeLEnvers, i: Pick<Interdit, "genre" | "cle">): Loi | null {
  switch (i.genre) {
    case "goods":
      return { sorte: "edict", politique: "ban", famille: i.cle as FamilleDeDenree };
    case "substance":
      return { sorte: "vice", commerce: "drugs", statut: "banned" };
    case "vice":
      return { sorte: "vice", commerce: i.cle as "gambling" | "brothels" | "pits", statut: "banned" };
    case "magic":
      return { sorte: "trace", trace: "magic_ban" };
    case "custom":
      return i.cle === ENFANTS_CACHES ? { sorte: "trace", trace: "birth_law" } : i.cle.startsWith("trade_") ? { sorte: "edict", politique: "licensed", famille: i.cle.slice("trade_".length) as FamilleDeDenree } : null;
    case "union":
      return i.cle === "second" ? { sorte: "trace", trace: "one_spouse" } : null;
    case "dissent":
      return { sorte: "trace", trace: "strong_rule" };
    case "flight": {
      const forme = i.cle === "debt" ? "debt_bondage" : i.cle === "bondage" && v.servitude ? FORMES_DE_SERVITUDE.find((f) => statutDeForme(v.servitude!, f) !== INTERDITE) : undefined;
      return forme ? { sorte: "bondage", forme } : null;
    }
    default:
      return null;
  }
}

/** Qui a réclamé l'interdit, ou y tient, sans qu'une ligne du catalogue le dise (choix maison, d'après la table de `demandeDe`). */
const QUI_Y_TIENT: Readonly<Partial<Record<GenreDInterdit, readonly Cible[]>>> = {
  faith: ["first_faith", "clergy", "temple"],
  current: ["first_faith", "clergy", "temple"],
  magic: ["clergy"],
  custom: ["clergy", "temple", "houses"],
  union: ["clergy", "temple", "houses"],
  love: ["clergy", "temple", "houses"],
  // Des rivaux de métier : on prend leur place, leur étal, leur maison.
  people: ["owners", "guild"],
  flight: ["owners", "arms"],
  // Qui tient un savoir tient un pouvoir.
  knowledge: ["guild", "owners"],
};
/** Le clergé réclame l'interdit du vin là où l'on prie beaucoup (`demandeDe`). */
const PIETE_QUI_RECLAME = 0.3;

const classeDe = (g: Groupe): Classe | null => (g.genre === "class" ? (g.cle as Classe) : g.genre === "institution" ? INSTITUTIONS[g.cle as CleDInstitution].classe : null);

/** Ce groupe a-t-il réclamé cet interdit, ou y gagne-t-il ? */
export function soutientLInterdit(g: Groupe, v: VilleDeLEnvers, i: Pick<Interdit, "genre" | "cle">): boolean {
  // Personne ne soutient ce qui le vise lui-même.
  if ((i.genre === "faith" || i.genre === "current" || i.genre === "people") && g.cle === i.cle) return false;
  const loi = loiDeLInterdit(v, i);
  if (loi) {
    const e = effetsSur(loi, g);
    if (ECHELLES_DE_LOI.reduce((n, k) => n + e[k], 0) > 0) return true;
  }
  if (i.genre === "goods" && i.cle === "drink" && classeDe(g) === "clergy" && val(v, "piety") >= PIETE_QUI_RECLAME) return true;
  if (i.genre === "custom" && i.cle.startsWith("trade_")) return false;
  // `estVise` ne lit la loi que pour un édit ou un refus ; ici, seule la cible compte.
  return (QUI_Y_TIENT[i.genre] ?? []).some((qui) => estVise(g, qui, { sorte: "trace", trace: "strong_rule" }));
}

/** Qui n'a pas voix pèse la moitié de son nombre : on ne l'écoute pas, mais on compte avec lui. */
const poidsDe = (g: Groupe, regime: Regime | null): number => (regime ? (aVoix(g, regime) ? poidsDuGroupe(g, regime) : g.part / 2) : g.part * (0.5 + 0.5 * g.rang) * (g.secret ? 0.5 : 1));

/**
 * Le soutien, de 0 à 1 : la part du poids des groupes qui tiennent à l'interdit,
 * par ce qu'ils savent agir ensemble. Une même personne est d'une classe, d'un
 * métier et d'une foi à la fois : on compare donc les groupes d'un même genre
 * entre eux, et le genre le plus favorable l'emporte (un temple puissant suffit
 * à porter une loi que les métiers ignorent).
 */
export function soutienDeLInterdit(v: VilleDeLEnvers, i: Pick<Interdit, "genre" | "cle">): number {
  const parGenre = new Map<string, { pour: number; total: number }>();
  for (const g of v.groupes) {
    const x = parGenre.get(g.genre) ?? { pour: 0, total: 0 };
    const poids = poidsDe(g, v.regime);
    x.total += poids;
    if (soutientLInterdit(g, v, i)) x.pour += poids * g.organisation;
    parGenre.set(g.genre, x);
  }
  return borner(Math.max(0, ...[...parGenre.values()].map((x) => (x.total > 0 ? x.pour / x.total : 0))));
}

// ——— La règle ———————————————————————————————————————————————————————————————

/** Une loi que personne ne soutient ne tient qu'à moitié, même sous une garde zélée. */
const SANS_SOUTIEN = 0.5;
/** Ce que la pression retire à la demande : fort d'abord, moitié moins ensuite (Miron et Zwiebel 1991, relu : tombé au tiers, remonté aux deux tiers). */
const MORSURE_DU_DEBUT = 0.7;
const MORSURE_ENSUITE = 0.35;
/** Combien d'années l'interdit mord fort. */
export const ANS_DE_MORSURE = 10;

/** Sans la poussière des nombres à virgule : 0,8 × 0,75 doit valoir 0,6 et tomber du bon côté d'un seuil. */
const net = (v: number) => Math.round(v * 1e9) / 1e9;

/** La pression de l'interdit : `p = z × (0,5 + 0,5 × s)`. */
export const pressionDe = (zele: number, soutien: number): number => net(borner(zele) * (SANS_SOUTIEN + (1 - SANS_SOUTIEN) * borner(soutien)));

/** Ce qui se pratique encore, ou ce qui se montre encore ; `ans` : l'âge de l'interdit, `null` s'il est ancien. */
export const resteDe = (demande: number, pression: number, ans: number | null): number => net(borner(demande) * (1 - (ans !== null && ans < ANS_DE_MORSURE ? MORSURE_DU_DEBUT : MORSURE_ENSUITE) * borner(pression)));

/** Du grand jour au for intérieur (§6.4). L'ordre est celui des degrés : serrer descend d'un rang, desserrer remonte. */
export const DEGRES_DE_L_OMBRE = ["open_secret", "district", "front", "network", "inward"] as const;
export type DegreDeLOmbre = (typeof DEGRES_DE_L_OMBRE)[number];
export const rangDuDegre = (d: DegreDeLOmbre): number => DEGRES_DE_L_OMBRE.indexOf(d);
/** La pression sous laquelle on reste à chaque degré ; au-delà du dernier seuil, le for intérieur.
 * Le premier valait 0,2 : aucune ville tirée n'y descendait (V4-337). À 0,25, une loi que personne ne soutient se pratique
 * au grand jour dès que la garde est moins zélée que l'ordinaire. */
export const SEUILS_DE_L_OMBRE = [0.25, 0.4, 0.6, 0.8] as const;
/** Il faut plus de monde que cela pour qu'une rue ait sa réputation. */
export const AMES_D_UN_QUARTIER = 2_000;

/** Où cela vit sous cette pression ; une petite ville n'a pas de quartier, et passe du premier au troisième degré. */
export function degreDeLOmbre(pression: number, population: number): DegreDeLOmbre {
  const degre = DEGRES_DE_L_OMBRE[SEUILS_DE_L_OMBRE.filter((s) => pression >= s).length]!;
  return degre === "district" && population <= AMES_D_UN_QUARTIER ? "front" : degre;
}

/** Un degré plus bas dans l'ombre : ce que fait une rafle, ou une loi qui se serre. Une petite ville n'a toujours pas de quartier. */
export function plusBas(d: DegreDeLOmbre, population: number): DegreDeLOmbre {
  const suivant = DEGRES_DE_L_OMBRE[Math.min(DEGRES_DE_L_OMBRE.length - 1, rangDuDegre(d) + 1)]!;
  return suivant === "district" && population <= AMES_D_UN_QUARTIER ? "front" : suivant;
}

/** Le DD d'une recherche à chaque degré (§6.7) ; `null` : ce qu'on tait ne se trouve pas, cela se confie. */
export const DD_DU_DEGRE: Readonly<Record<DegreDeLOmbre, number | null>> = { open_secret: 10, district: 12, front: 15, network: 18, inward: null };

/** Ce qu'on est ne se réprime pas : le reste dit ce qui se montre, et le surplus se tait (§6.3). */
const CE_QU_ON_EST: ReadonlySet<GenreDInterdit> = new Set(["faith", "current", "people", "love", "dissent"]);
/** Ce qui se vend, et qu'on peut donc couper. */
const CE_QUI_SE_VEND: ReadonlySet<GenreDInterdit> = new Set(["goods", "substance"]);
/** La chance qu'une marchandise soit altérée sous une pression entière : à 0,6, une dose sur trois (§6.11). */
const PART_COUPEE = 0.55;

/** Qui le tient, du plus sûr au plus fragile (§6.5). */
export const TENANTS_DE_L_OMBRE = ["themselves", "shadow_company", "smugglers", "persons"] as const;
export type TenantDeLOmbre = (typeof TENANTS_DE_L_OMBRE)[number];

export interface Envers {
  interdit: Interdit;
  demande: number;
  soutien: number;
  pression: number;
  /** Ce qui se pratique encore ; pour ce qu'on est, ce qui se montre encore. */
  reste: number;
  /** Ce qui ne se montre plus et vit au for intérieur ; 0 pour une pratique : elle, elle a cessé. */
  tu: number;
  degre: DegreDeLOmbre;
  /** Ce que l'interdit fait au prix de ce qui se paie ; `null` pour une denrée, dont le prix reste celui de `facteurAuNoir`. */
  facteurDuPrix: number | null;
  /** La chance qu'une marchandise soit altérée ; 0 pour ce qui n'en est pas une. */
  alteree: number;
  tenant: TenantDeLOmbre;
}

/** Le groupe que cet interdit vise, quand il en est un : il s'organise en secret. */
function groupeVise(v: VilleDeLEnvers, i: Interdit): boolean {
  if (i.genre === "faith" || i.genre === "current") return v.fois.some((f) => f.cle === i.cle);
  if (i.genre === "people") return v.groupes.some((g) => g.genre === "people" && g.cle === i.cle);
  if (i.genre === "dissent") return v.traces.has("hidden_resistance");
  return i.genre === "flight" && i.cle === "bondage" && v.groupes.some((g) => g.genre === "bonded" && g.secret);
}

/** Les bandes et les compagnies ne trafiquent que de ce qui passe de main en main : une marchandise, un commerce, une personne en fuite. */
const DU_TRAFIC: ReadonlySet<GenreDInterdit> = new Set(["goods", "substance", "vice", "magic", "knowledge", "flight"]);

function tenantDe(v: VilleDeLEnvers, i: Interdit): TenantDeLOmbre {
  if (groupeVise(v, i)) return "themselves";
  if (!DU_TRAFIC.has(i.genre)) return "persons";
  if (v.groupes.some((g) => g.genre === "institution" && g.cle === "smugglers")) return "shadow_company";
  return v.contrebandiers ? "smugglers" : "persons";
}

/** Ce qui reste d'un interdit ici. */
export function enversDe(v: VilleDeLEnvers, interdit: Interdit): Envers {
  const demande = demandeDeLInterdit(v, interdit);
  const soutien = soutienDeLInterdit(v, interdit);
  const pression = pressionDe(v.zele, soutien);
  const reste = resteDe(demande, pression, interdit.ans);
  return {
    interdit,
    demande,
    soutien,
    pression,
    reste,
    tu: CE_QU_ON_EST.has(interdit.genre) ? net(demande - reste) : 0,
    degre: degreDeLOmbre(pression, v.population),
    facteurDuPrix: interdit.genre === "goods" ? null : net(1 + pression),
    alteree: CE_QUI_SE_VEND.has(interdit.genre) ? net(PART_COUPEE * pression) : 0,
    tenant: tenantDe(v, interdit),
  };
}

// ——— Les refuges ————————————————————————————————————————————————————————————

/** Liste fermée (§6.6). `maroon`, le village de fugitifs, est le seul gardé : c'est une bande, posée par V4-338. */
export const GENRES_DE_REFUGE = ["franchise", "sanctuary", "border", "neighbour", "wilds", "ship", "maroon"] as const;
export type GenreDeRefuge = (typeof GENRES_DE_REFUGE)[number];
export interface Refuge {
  genre: GenreDeRefuge;
  /** La ville au bout, pour `border`, `neighbour` et `wilds`. */
  ville?: string;
  jours?: number;
}

/** Au-delà, la frontière est trop loin pour qui fuit à pied. */
const JOURS_DE_LA_FRONTIERE = 3;
/** Sous cette piété, la garde entre au temple comme ailleurs. */
const PIETE_BASSE = -0.3;
/** Le temple n'abrite pas de lui-même ce qu'il condamne. */
const CONTRE_LE_TEMPLE: ReadonlySet<GenreDInterdit> = new Set(["faith", "current"]);

/** Qui l'on accueille dans un village de fugitifs : qui fuit, et ceux qu'on chasse pour ce qu'ils sont. */
const AU_VILLAGE: ReadonlySet<GenreDInterdit> = new Set(["flight", "people"]);

/** Où aller quand la loi d'ici vous vise : les six refuges qui se déduisent, et le village de fugitifs que l'histoire a fait naître, dans l'ordre de `GENRES_DE_REFUGE`. */
export function refugesDe(v: VilleDeLEnvers, i: Pick<Interdit, "genre" | "cle">): Refuge[] {
  const out: Refuge[] = [];
  const plusProche = (voulu: (l: LienDeLEnvers) => boolean) => v.liens.filter(voulu).sort((a, b) => a.jours - b.jours || (a.ville < b.ville ? -1 : 1))[0];
  const vers = (genre: GenreDeRefuge, l: LienDeLEnvers | undefined) => {
    if (l) out.push({ genre, ville: l.ville, jours: l.jours });
  };

  // Un quartier réservé tolère les plaisirs voisins ; un peuple qui a son quartier y est chez lui.
  const quartierReserve = (i.genre === "vice" || i.genre === "substance") && (v.commerces ?? []).includes(ENCADRE);
  const quartierDuPeuple = i.genre === "people" && v.traces.has("diaspora") && !v.traces.has("persecution");
  if (quartierReserve || quartierDuPeuple) out.push({ genre: "franchise" });
  if (!CONTRE_LE_TEMPLE.has(i.genre) && val(v, "piety") > PIETE_BASSE && v.groupes.some((g) => g.genre === "institution" && g.cle === "temple_order")) out.push({ genre: "sanctuary" });
  vers("border", plusProche((l) => l.autreEtat && l.jours < JOURS_DE_LA_FRONTIERE));
  vers("neighbour", plusProche((l) => !l.interdits.has(cleDeLInterdit(i))));
  vers("wilds", plusProche((l) => l.malGarde));
  if (v.port) out.push({ genre: "ship" });
  if (v.fugitifs && AU_VILLAGE.has(i.genre)) out.push({ genre: "maroon" });
  return out;
}
