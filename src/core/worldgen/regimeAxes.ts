import { z } from "zod";
import type { Groupe, FormeDeSociete } from "./groupes";
import { INSTITUTIONS, type CleDInstitution } from "./societe";
import type { CleDeTrace } from "./reponses";
import type { LoiDeSuccession } from "./succession";
import { rangDeValeur, type Valeur } from "./valeurs";

/**
 * V4-277 (`specs/societes.md` §2.4 à §2.6, ADR 0200) — le régime d'un État :
 * dix axes fermés, jamais un mot. Huit sont gardés (un régime dépend du
 * chemin), deux se lisent (l'échelle, l'emprise). Le nom du régime, qui juge et
 * qui a quels droits se déduisent. Les tables sont des choix maison, sauf
 * mention contraire dans la spécification.
 *
 * Module PUR.
 */

/** Le réglage `politique` d'un monde : le pouvoir d'avant ce ticket (des édits nés des crises, des révoltes), ou des régimes qui bougent et des lois qu'on conteste. */
export const CRANS_DE_POLITIQUE = ["simple", "alive"] as const;
export type CranDePolitique = (typeof CRANS_DE_POLITIQUE)[number];

// ——— Les dix axes ———————————————————————————————————————————————————————————

/** L'ordre des valeurs est celui des données gardées (rang) : on ajoute à la fin, on ne retire jamais. */
export const AXES_DU_REGIME = {
  /** Qui fait la loi. */
  lawmaker: ["one", "council", "representatives", "assembly", "custom", "revealed"],
  /** Qui a voix. */
  voice: ["none", "house_heads", "owners", "arms", "initiates", "adults"],
  /** Qui est des nôtres. */
  belonging: ["blood", "soil", "oath", "faith", "species", "purchase"],
  /** Comment on désigne ; pour un trône, sa loi de succession (V4-44). */
  selection: ["birth", "election", "lot", "cooptation", "trial", "purchase", "gods"],
  /** Le peuple vote-t-il les lois. */
  popular_vote: ["never", "by_power", "by_people", "assembly"],
  /** En combien de mains sont les pouvoirs : juger, armer, lever l'impôt, tenir le culte. */
  powers: ["one", "two", "three", "four", "scattered"],
  /** Combien de temps on garde sa charge. */
  term: ["life", "fixed", "revocable", "imperative"],
  /** Ce qui le dit juste. */
  legitimacy_source: ["tradition", "law", "person", "faith", "force", "people"],
} as const;
export type AxeDuRegime = keyof typeof AXES_DU_REGIME;
/** L'ordre des huit entiers gardés. */
export const CLES_D_AXES = Object.keys(AXES_DU_REGIME) as AxeDuRegime[];
export type ValeurDAxe<A extends AxeDuRegime> = (typeof AXES_DU_REGIME)[A][number];
export type Regime = { [A in AxeDuRegime]: ValeurDAxe<A> };

/** Les deux axes qui se lisent : l'échelle, sur les tutelles et les pactes ; l'emprise, sur l'agrégat `grip`. */
export const ECHELLES = ["city", "league", "kingdom", "empire"] as const;
export type Echelle = (typeof ECHELLES)[number];
export const EMPRISES = ["lets_be", "watches", "mobilizes"] as const;
export type Emprise = (typeof EMPRISES)[number];

export function echelleDe(e: { villes: number; tutelles: number; ligue: boolean }): Echelle {
  if (e.tutelles > 0 && e.villes > 1) return "empire";
  if (e.ligue) return "league";
  return e.villes > 1 ? "kingdom" : "city";
}
/** `grip` de −1 à 1 : une ville ordinaire (0,1 à 0,3) est laissée à elle-même. */
export const empriseDe = (grip: number): Emprise => (grip < 0.35 ? "lets_be" : grip < 0.7 ? "watches" : "mobilizes");

/** La poigne d'un État, de 0 à 1 : le goût de l'autorité dans sa capitale, et la stabilité qui permet de se faire obéir. */
export function poigneDe(liberte: number, stabilite: number): number {
  return Math.min(1, Math.max(0, 0.5 - liberte / 2 + (stabilite - 0.6) / 4));
}

/** Huit rangs, dans l'ordre de `CLES_D_AXES`. */
export const zRegimeGarde = z.tuple(CLES_D_AXES.map((a) => z.number().int().min(0).max(AXES_DU_REGIME[a].length - 1)) as [z.ZodNumber, ...z.ZodNumber[]]);
export type RegimeGarde = readonly number[];

export const regimeEnRangs = (r: Regime): number[] => CLES_D_AXES.map((a) => (AXES_DU_REGIME[a] as readonly string[]).indexOf(r[a]));
export const regimeDepuisRangs = (rangs: RegimeGarde): Regime => Object.fromEntries(CLES_D_AXES.map((a, k) => [a, AXES_DU_REGIME[a][rangs[k]!]!])) as Regime;

// ——— Les vestiges ———————————————————————————————————————————————————————————

/** Ce qu'un régime tombé laisse : l'axe, son ancienne valeur, l'année. Le plus récent d'abord. */
export type Vestige = readonly [axe: number, valeur: number, annee: number];
export const VESTIGES_MAX = 3;

/** Déplace un axe et garde l'ancienne valeur en vestige ; `null` quand rien ne bouge. */
export function deplacerLeRegime<A extends AxeDuRegime>(
  regime: Regime,
  vestiges: readonly Vestige[],
  axe: A,
  valeur: ValeurDAxe<A>,
  annee: number,
): { regime: Regime; vestiges: Vestige[] } | null {
  if (regime[axe] === valeur) return null;
  const k = CLES_D_AXES.indexOf(axe);
  const rang = (v: string) => (AXES_DU_REGIME[axe] as readonly string[]).indexOf(v);
  // Un seul vestige par axe, et ce qui revient en vigueur n'est plus un reste.
  const autres = vestiges.filter(([a]) => a !== k);
  return { regime: { ...regime, [axe]: valeur }, vestiges: [[k, rang(regime[axe]), annee] as const, ...autres].slice(0, VESTIGES_MAX) };
}

// ——— Le départ ——————————————————————————————————————————————————————————————

const SELECTION_DU_TRONE: Record<LoiDeSuccession, Regime["selection"]> = { primogeniture: "birth", partition: "birth", election: "election", designation: "cooptation" };

/** Une table, pas un tirage. `orders` dépend de la liberté : voir `regimeDeDepart`. */
const DEPARTS: Record<Exclude<FormeDeSociete, "orders">, Regime> = {
  // Aucun mandat : on suit qui l'on veut, on le quitte quand on veut.
  bands: { lawmaker: "custom", voice: "house_heads", belonging: "blood", selection: "cooptation", popular_vote: "never", powers: "scattered", term: "revocable", legitimacy_source: "tradition" },
  lineages: { lawmaker: "custom", voice: "house_heads", belonging: "blood", selection: "birth", popular_vote: "never", powers: "scattered", term: "life", legitimacy_source: "tradition" },
  castes: { lawmaker: "one", voice: "house_heads", belonging: "blood", selection: "birth", popular_vote: "never", powers: "two", term: "life", legitimacy_source: "faith" },
  slave: { lawmaker: "council", voice: "owners", belonging: "blood", selection: "birth", popular_vote: "never", powers: "one", term: "life", legitimacy_source: "force" },
  temple: { lawmaker: "revealed", voice: "initiates", belonging: "faith", selection: "gods", popular_vote: "never", powers: "one", term: "life", legitimacy_source: "faith" },
  merchant: { lawmaker: "council", voice: "owners", belonging: "purchase", selection: "cooptation", popular_vote: "never", powers: "two", term: "fixed", legitimacy_source: "law" },
  scribal: { lawmaker: "one", voice: "initiates", belonging: "soil", selection: "birth", popular_vote: "never", powers: "three", term: "life", legitimacy_source: "law" },
};

const ORDRES_SANS_PARTAGE: Regime = { lawmaker: "one", voice: "none", belonging: "blood", selection: "birth", popular_vote: "never", powers: "one", term: "life", legitimacy_source: "tradition" };
const ORDRES_ORDINAIRES: Regime = { ...ORDRES_SANS_PARTAGE, voice: "owners", powers: "two" };
const ORDRES_A_ETATS: Regime = { ...ORDRES_ORDINAIRES, lawmaker: "representatives", popular_vote: "by_power", legitimacy_source: "law" };
const ORDRES_EN_ASSEMBLEE: Regime = { lawmaker: "assembly", voice: "arms", belonging: "soil", selection: "lot", popular_vote: "assembly", powers: "four", term: "fixed", legitimacy_source: "people" };

/** Les axes dont les valeurs se rangent du moins au plus : eux seuls peuvent s'écarter d'un cran au départ. */
const AXES_A_CRANS = ["popular_vote", "powers", "term"] as const;

/**
 * Le régime d'un État qui naît, lu à sa capitale. `u`, de 0 à 1, vient de la
 * graine de l'État : un écart d'un cran sur un axe au plus, pour que deux
 * États de même forme ne soient pas jumeaux.
 */
export function regimeDeDepart(forme: FormeDeSociete, valeurs: readonly (number | null)[], u: number, trone?: LoiDeSuccession): Regime {
  const val = (cle: Valeur) => valeurs[rangDeValeur(cle)] ?? 0;
  let base: Regime;
  if (forme !== "orders") base = DEPARTS[forme];
  else {
    const libre = val("freedom");
    base = libre <= -0.2 ? ORDRES_SANS_PARTAGE : libre < 0.4 ? ORDRES_ORDINAIRES : val("mutual_aid") >= 0.4 && val("warlike") >= 0 ? ORDRES_EN_ASSEMBLEE : ORDRES_A_ETATS;
    base = { ...base, belonging: val("piety") >= 0.5 ? "faith" : val("openness") > 0 ? "soil" : "blood" };
  }
  if (trone && base.selection === "birth" && (base.lawmaker === "one" || base.lawmaker === "representatives")) base = { ...base, selection: SELECTION_DU_TRONE[trone] };

  // La moitié des États suivent la table ; les autres s'en écartent d'un cran, sur un axe qui en a.
  if (u < 0.5) return base;
  const pas = Math.min(2 * AXES_A_CRANS.length - 1, Math.floor((u - 0.5) * 2 * 2 * AXES_A_CRANS.length));
  const axe = AXES_A_CRANS[pas >> 1]!;
  // Des pouvoirs émiettés entre des maisons ne sont pas « un cran de plus » que quatre mains : on n'y arrive, et l'on n'en sort, que par un fait.
  const valeurs_: readonly string[] = axe === "powers" ? AXES_DU_REGIME.powers.slice(0, 4) : AXES_DU_REGIME[axe];
  const rang = valeurs_.indexOf(base[axe]) + (pas % 2 === 0 ? 1 : -1);
  return valeurs_.includes(base[axe]) && rang >= 0 && rang < valeurs_.length ? { ...base, [axe]: valeurs_[rang] } : base;
}

// ——— Le nom —————————————————————————————————————————————————————————————————

/** Les quatorze noms, dans l'ordre où l'on essaie : le plus particulier d'abord. */
export const NOMS_DE_REGIME = [
  "mobilization",
  "federation",
  "chiefless",
  "species_rule",
  "theocracy",
  "mage_rule",
  "people_rule",
  "soldier_rule",
  "tyranny",
  "assembly_democracy",
  "merchant_republic",
  "house_rule",
  "estates_monarchy",
  "royalty",
] as const;
export type NomDeRegime = (typeof NOMS_DE_REGIME)[number];

export const MOT_DU_REGIME: Record<NomDeRegime, string> = {
  mobilization: "régime de mobilisation",
  federation: "fédération",
  chiefless: "peuple sans chef",
  species_rule: "pouvoir d'une espèce",
  theocracy: "théocratie",
  mage_rule: "pouvoir des mages",
  people_rule: "pouvoir d'un peuple",
  soldier_rule: "régime de soldats",
  tyranny: "tyrannie",
  assembly_democracy: "démocratie d'assemblée",
  merchant_republic: "république marchande",
  house_rule: "pouvoir des maisons",
  estates_monarchy: "monarchie à états",
  royalty: "royauté",
};

/** Ce que l'histoire dit d'un État et que ses axes ne portent pas. */
export interface FaitsDuRegime {
  echelle: Echelle;
  emprise: Emprise;
  /** Une école de magie, une magie courante ou une puissance qui en use. */
  magie: boolean;
  /** Une milice née de soldats licenciés, et un ennemi désigné au-dedans. */
  milice: boolean;
  ennemiInterieur: boolean;
}

const REGLES_DES_NOMS: Record<NomDeRegime, (r: Regime, f: FaitsDuRegime) => boolean> = {
  mobilization: (r, f) =>
    r.lawmaker === "one" && (r.legitimacy_source === "person" || r.legitimacy_source === "people") && ferme(r) && f.emprise === "mobilizes" && f.milice && f.ennemiInterieur,
  federation: (_, f) => f.echelle === "league",
  chiefless: (r) => r.lawmaker === "custom" && r.voice === "house_heads",
  species_rule: (r) => r.belonging === "species",
  theocracy: (r) => r.lawmaker === "revealed",
  mage_rule: (r, f) => f.magie && r.voice === "initiates" && r.selection === "trial" && (r.lawmaker === "one" || r.lawmaker === "council"),
  people_rule: (r) => ferme(r) && r.legitimacy_source === "people",
  soldier_rule: (r) => r.voice === "arms" && r.legitimacy_source === "force" && (r.lawmaker === "one" || r.lawmaker === "council"),
  tyranny: (r) => r.lawmaker === "one" && r.legitimacy_source === "person",
  assembly_democracy: (r) => r.lawmaker === "assembly",
  merchant_republic: (r) => r.lawmaker === "council" && r.voice === "owners" && r.legitimacy_source === "law",
  house_rule: (r) => r.lawmaker === "one" && r.powers === "scattered",
  estates_monarchy: (r) => r.lawmaker === "representatives" && surUnTrone(r),
  royalty: (r) => r.lawmaker === "one" && surUnTrone(r) && ["tradition", "faith", "law"].includes(r.legitimacy_source),
};
/** On n'en est que de naissance ou de foi. */
const ferme = (r: Regime) => r.belonging === "blood" || r.belonging === "faith";
/** Une personne règne et ne rend pas sa charge : par la naissance, l'élection ou la désignation (V4-44). */
const surUnTrone = (r: Regime) => ["birth", "election", "cooptation"].includes(r.selection) && r.term === "life";

/** Le mot qui dit ce régime, déduit et jamais gardé ; `null` quand aucun ne convient : on dit alors qui fait la loi. */
export const nomDuRegime = (r: Regime, f: FaitsDuRegime): NomDeRegime | null => NOMS_DE_REGIME.find((n) => REGLES_DES_NOMS[n](r, f)) ?? null;

const QUI_FAIT_LA_LOI: Record<Regime["lawmaker"], string> = {
  one: "une seule personne y fait la loi",
  council: "un conseil restreint y fait la loi",
  representatives: "des représentants y votent la loi",
  assembly: "l'assemblée de tous y fait la loi",
  custom: "la coutume y tient lieu de loi",
  revealed: "la loi y vient des dieux",
};
const QUI_A_VOIX: Record<Regime["voice"], string> = {
  none: "personne d'autre n'a voix",
  house_heads: "les chefs de maison ont voix",
  owners: "il faut posséder pour avoir voix",
  arms: "qui porte les armes a voix",
  initiates: "il faut être initié pour avoir voix",
  adults: "toute personne adulte a voix",
};
/** « Une seule personne y fait la loi, et il faut posséder pour avoir voix. » */
export function phraseDuRegime(r: Regime): string {
  const [qui, voix] = [QUI_FAIT_LA_LOI[r.lawmaker], QUI_A_VOIX[r.voice]];
  return `${qui[0]!.toUpperCase()}${qui.slice(1)}, et ${voix}.`;
}

/** Quand l'emprise est forte et que la lettre promet un vote, le vote se tient et le résultat est connu. */
export const formesVidees = (r: Regime, emprise: Emprise): boolean => emprise !== "lets_be" && r.popular_vote !== "never" && (emprise === "mobilizes" || r.lawmaker === "one");

// ——— Le poids d'un groupe ———————————————————————————————————————————————————

const DU_CLERGE_OU_DES_LETTRES = (g: Groupe) =>
  g.genre === "class" ? g.cle === "clergy" : g.genre === "institution" && INSTITUTIONS[g.cle as CleDInstitution].classe === "clergy";
const DES_ARMES = (g: Groupe) =>
  g.genre === "class" ? g.cle === "arms" : g.genre === "institution" && INSTITUTIONS[g.cle as CleDInstitution].classe === "arms";

/** Ce groupe a-t-il voix ? Qui est tenu, qui vit hors la loi ou se cache n'en a jamais. */
export function aVoix(g: Groupe, r: Regime): boolean {
  if (g.secret || g.genre === "bonded" || g.genre === "band") return false;
  switch (r.voice) {
    case "none":
      return false;
    case "house_heads":
      return g.genre === "house" || (g.genre === "age_set" && g.cle === "elders");
    case "owners":
      return g.bourse >= 0.5;
    case "arms":
      return DES_ARMES(g);
    case "initiates":
      return DU_CLERGE_OU_DES_LETTRES(g);
    case "adults":
      return true;
  }
}

/** Son poids dans une décision : sa part des gens, par ce que le régime écoute. Nul sans voix. */
export function poidsDuGroupe(g: Groupe, r: Regime): number {
  if (!aVoix(g, r)) return 0;
  // Là où la charge s'achète ou se tient des biens, la bourse compte ; ailleurs, le nombre et le rang.
  const ecoute = r.selection === "purchase" || r.voice === "owners" ? g.bourse : r.voice === "adults" ? 1 : 0.5 + 0.5 * g.rang;
  return g.part * ecoute;
}

// ——— Qui juge ———————————————————————————————————————————————————————————————

export const JUGES = ["prince", "judge", "peers", "assembly", "temple", "ordeal", "houses"] as const;
export type Juge = (typeof JUGES)[number];
export const PHRASE_DU_JUGE: Record<Juge, string> = {
  prince: "le prince juge, ou son officier, et la faveur compte",
  judge: "un juge nommé applique la loi écrite",
  peers: "on y est jugé par ses pairs, et le renom pèse",
  assembly: "on y plaide devant l'assemblée",
  temple: "le temple juge, et la pénitence y remplace parfois la peine",
  ordeal: "l'épreuve ou le duel y tranche",
  houses: "les maisons s'arrangent entre elles : le prix du sang, ou la vendetta",
};

/** Qui juge ici. `foi` : c'est un délit de foi. `duel` : la pratique y est admise ou due (§1.4). */
export function justiceDe(r: Regime, forme: FormeDeSociete, valeurs: readonly (number | null)[], cas: { foi?: boolean; duel?: boolean } = {}): Juge {
  const val = (cle: Valeur) => valeurs[rangDeValeur(cle)] ?? 0;
  if (forme === "bands" || forme === "lineages") return "houses";
  if (r.lawmaker === "revealed" || cas.foi) return "temple";
  if (cas.duel && val("law") <= -0.2) return "ordeal";
  if (r.lawmaker === "assembly") return "assembly";
  if ((r.voice === "adults" || r.voice === "arms") && val("freedom") >= 0.3) return "peers";
  return r.powers !== "one" && r.powers !== "scattered" && val("law") >= 0.2 ? "judge" : "prince";
}

// ——— Qui a quels droits —————————————————————————————————————————————————————

export const DROITS = ["own", "inherit", "trade", "testify", "vote", "office", "bear_arms", "travel", "magic"] as const;
export type Droit = (typeof DROITS)[number];
/** Du moins au plus : aucun, à part, plein. */
export const REPONSES_DE_DROIT = ["none", "apart", "full"] as const;
export type ReponseDeDroit = (typeof REPONSES_DE_DROIT)[number];
export type Droits = Record<Droit, ReponseDeDroit>;

export const APPARTENANCES = ["ours", "resident", "guest", "outsider"] as const;
export type Appartenance = (typeof APPARTENANCES)[number];

/** Ce qui distingue une personne devant la loi. */
export interface PersonneDevantLaLoi {
  appartenance: Appartenance;
  /** Son genre n'est pas celui à qui vont les biens et les charges. Sans effet là où aucun genre n'est tenu à l'écart. */
  genreEcarte?: boolean;
  /** D'un peuple ou d'une espèce qu'une loi d'exception vise, ou qu'on n'admet pas parmi les siens. */
  minorite?: boolean;
  mineure?: boolean;
  foi?: "first" | "tolerated" | "hidden";
  servitude?: "bonded" | "freed";
  porteLesArmes?: boolean;
  possede?: boolean;
  initiee?: boolean;
  chefDeMaison?: boolean;
}

export interface VilleDevantLaLoi {
  regime: Regime;
  valeurs: readonly (number | null)[];
  traces: ReadonlySet<CleDeTrace>;
}

const PLEINS: Droits = { own: "full", inherit: "full", trade: "full", testify: "full", vote: "full", office: "full", bear_arms: "full", travel: "full", magic: "full" };

/** Le statut de la magie : libre, sous une école, ou interdite. Réservée au pouvoir ou au temple, elle est « à part » pour les autres. */
export function statutDeLaMagie(v: VilleDevantLaLoi): ReponseDeDroit {
  if (v.traces.has("magic_ban")) return "none";
  return v.traces.has("magic_school") || v.regime.lawmaker === "revealed" ? "apart" : "full";
}

/** Là où l'on arrange les unions et où la maison passe avant la personne, les biens et les charges vont à un seul genre. */
export function genresEgaux(valeurs: readonly (number | null)[]): boolean {
  const val = (cle: Valeur) => valeurs[rangDeValeur(cle)] ?? 0;
  return !(val("kinship") >= 0.3 && val("union_choice") <= -0.2 && val("rank") >= 0);
}

function aVoixEnPersonne(r: Regime, p: PersonneDevantLaLoi): boolean {
  switch (r.voice) {
    case "none":
      return false;
    case "house_heads":
      return p.chefDeMaison === true;
    case "owners":
      return p.possede === true;
    case "arms":
      return p.porteLesArmes === true;
    case "initiates":
      return p.initiee === true;
    case "adults":
      return true;
  }
}

/**
 * Les neuf droits d'une personne dans une ville. Chaque chose qui distingue ne
 * peut que retirer : la réponse la plus dure l'emporte.
 */
export function droitsDe(v: VilleDevantLaLoi, p: PersonneDevantLaLoi): Droits {
  const out: Droits = { ...PLEINS, magic: statutDeLaMagie(v) };
  const retirer = (reponse: ReponseDeDroit, ...droits: Droit[]) => {
    for (const d of droits) if (REPONSES_DE_DROIT.indexOf(reponse) < REPONSES_DE_DROIT.indexOf(out[d])) out[d] = reponse;
  };
  const ouverte = (v.valeurs[rangDeValeur("openness")] ?? 0) >= 0;

  if (!aVoixEnPersonne(v.regime, p)) retirer("none", "vote");
  if (p.appartenance !== "ours") retirer("none", "vote", "office");
  if (p.appartenance === "resident") retirer("apart", "own", ...(ouverte ? [] : (["trade", "testify"] as const)));
  if (p.appartenance === "guest") retirer("apart", "own", "trade", "inherit");
  if (p.appartenance === "outsider") {
    retirer(ouverte ? "apart" : "none", "own", "inherit", "testify");
    retirer("apart", "trade", "bear_arms", "travel");
  }
  if (v.traces.has("closed_gates") && p.appartenance !== "ours") retirer("apart", "trade", "travel");
  if (p.genreEcarte && !genresEgaux(v.valeurs)) {
    retirer("none", "vote", "office", "inherit");
    retirer("apart", "own", "testify");
  }
  if (p.minorite) {
    if (v.traces.has("persecution")) {
      retirer("none", "vote", "office", "bear_arms");
      retirer("apart", "own", "inherit", "trade", "testify", "travel");
    } else if (v.regime.belonging === "blood" || v.regime.belonging === "species") retirer("none", "vote", "office");
  }
  if (p.foi === "hidden") retirer("none", "vote", "office", "testify");
  if (p.foi === "tolerated" && v.regime.belonging === "faith") retirer("apart", "office", "vote");
  if (p.mineure) retirer("none", "own", "vote", "office", "bear_arms");
  if (p.servitude === "bonded") retirer("none", ...DROITS);
  if (p.servitude === "freed") {
    retirer("apart", ...DROITS);
    retirer("none", "office");
  }
  return out;
}
