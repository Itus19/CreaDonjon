import { z } from "zod";
import { MORES_AXES, type Mores, type MoresAxis } from "./moeurs";
import type { TracePresente } from "./reponses";
import { COMMERCES_DE_L_OMBRE, INTERDIT, LIBRE } from "./vice";

/**
 * V4-49 (specs/histoire-du-monde.md §29) — les usages de l'intime d'une
 * société : quatre axes de plus que ses mœurs, de −1 à 1 dans la simulation,
 * en dixièmes partout ailleurs. Ils se tirent, dérivent et voyagent comme
 * elles (`history/sim/moeurs.ts`), à côté d'elles : `MORES_AXES` garde ses six
 * axes, donc aucune histoire ne change de mœurs.
 *
 * Tout le reste se déduit des quatre axes et des mœurs (`usagesDeLIntime`) :
 * qui arrange les unions, ce que vaut une séparation, un enfant né hors union,
 * le travail du sexe. Rien n'est stocké (règle 16), rien ne se montre en
 * nombres.
 *
 * Module PUR.
 */
export const INTIMATE_AXES = [
  /** Un seul lien (−) ou plusieurs, ou libres (+). */
  "couple",
  /** Les unions arrangées (−) ou choisies (+). */
  "union_choice",
  /** Les amours entre personnes de même genre réprimées (−) ou ordinaires (+). */
  "acceptance",
  /** Le plaisir suspect (−) ou célébré (+). */
  "pleasure",
] as const;
export type IntimateAxis = (typeof INTIMATE_AXES)[number];
export const NB_INTIMES = INTIMATE_AXES.length;

const zDixieme = z.number().int().min(-10).max(10);
/** Les axes de l'intime d'une ville en dixièmes, dans l'ordre d'`INTIMATE_AXES`. */
export const zIntimates = z.tuple([zDixieme, zDixieme, zDixieme, zDixieme]);
export type Intimates = z.infer<typeof zIntimates>;

/**
 * Vers quoi les mœurs tirent chaque axe de l'intime : une société éprise de
 * liberté laisse choisir, une société pieuse se méfie du plaisir. Un penchant,
 * jamais une règle : une ville pieuse où les amours se vivent au grand jour existe.
 */
export const PENCHANT_DES_MOEURS: Record<IntimateAxis, Partial<Record<MoresAxis, number>>> = {
  couple: { novelty: 0.4, freedom: 0.3, piety: -0.3 },
  union_choice: { freedom: 0.7, novelty: 0.3 },
  acceptance: { openness: 0.5, freedom: 0.3, piety: -0.2 },
  pleasure: { piety: -0.6, novelty: 0.4 },
};

// ——— Les usages ——————————————————————————————————————————————————————————

/** Ce que chaque usage peut être, du plus strict au plus libre. */
export const USAGES = {
  couple: ["one", "several", "free"],
  arranged_by: ["state", "temple", "families", "persons"],
  acceptance: ["repressed", "unspoken", "tolerated", "ordinary"],
  modesty: ["strict", "reserved", "open"],
  pleasure: ["suspect", "private", "celebrated"],
  separation: ["forbidden", "judged", "free"],
  children: ["outcast", "lesser", "equal"],
  sex_work: ["forbidden", "tolerated", "recognised"],
} as const;
export type Usage = keyof typeof USAGES;
export type UsagesDeLIntime = { [U in Usage]: (typeof USAGES)[U][number] };
export const CLES_DES_USAGES = Object.keys(USAGES) as Usage[];

/** Ce dont les usages dépendent : la part du présent d'une ville qu'ils lisent. */
export interface SocieteIntime {
  intimates?: Intimates | undefined;
  mores?: Mores | undefined;
  traces?: readonly Pick<TracePresente, "key">[] | undefined;
  /** V4-217 : la loi de l'État sur les commerces de l'ombre. */
  vice?: { laws: readonly number[] } | undefined;
  /** V4-270 : les valeurs nouvelles ; la pudeur se lit sur la valeur `modesty` quand elle existe. */
  values?: readonly number[] | undefined;
}

const cran = <T,>(v: number, seuils: readonly number[], mots: readonly T[]): T => mots[seuils.filter((s) => v >= s).length]!;

/** Le travail du sexe : la loi des maisons closes (V4-217) l'emporte sur l'usage ; là où elle ne dit rien, l'usage reste, sans rien interdire. */
function travailDuSexe(usage: UsagesDeLIntime["sex_work"], laws: readonly number[] | undefined): UsagesDeLIntime["sex_work"] {
  const loi = laws?.[COMMERCES_DE_L_OMBRE.indexOf("brothels")];
  if (loi === undefined) return usage;
  if (loi === INTERDIT) return "forbidden";
  return loi !== LIBRE ? "recognised" : usage === "forbidden" ? "tolerated" : usage;
}

/** L'usage `couple` seul, d'après son axe (−1 à 1) et la réponse qui a libéré les unions : l'histoire le lit pour chaque ville (V4-328). */
export const usageDuCouple = (axe: number, unionsLibres: boolean): UsagesDeLIntime["couple"] => (axe >= 0.5 ? "free" : unionsLibres || axe >= 0.2 ? "several" : "one");

/** Les usages d'une ville ; `null` pour une histoire plus ancienne, dont on ne sait rien. */
export function usagesDeLIntime(s: SocieteIntime | null | undefined): UsagesDeLIntime | null {
  if (!s?.intimates) return null;
  const [couple, choix, accueil, plaisir] = s.intimates.map((v) => v / 10) as [number, number, number, number];
  const axe = (a: MoresAxis): number => (s.mores ? s.mores[MORES_AXES.indexOf(a)]! / 10 : 0);
  const garde = (cle: TracePresente["key"]): boolean => s.traces?.some((t) => t.key === cle) === true;
  return {
    couple: usageDuCouple(couple, garde("free_unions")),
    // Qui arrange : le pouvoir là où on obéit, le temple là où on prie, sinon les familles.
    arranged_by: garde("imposed_unions") ? "state" : choix >= 0.1 || garde("free_unions") ? "persons" : axe("freedom") <= -0.45 ? "state" : axe("piety") >= 0.4 ? "temple" : "families",
    acceptance: cran(accueil, [-0.45, -0.1, 0.25], USAGES.acceptance),
    // V4-270 : la pudeur se lit sur la valeur du corps couvert ou montré ; dans un monde plus ancien, elle se déduit comme avant.
    modesty: cran(s.values ? s.values[0]! / 10 /* `modesty`, rang 0 de NOUVELLES_VALEURS */ : 0.6 * plaisir + 0.2 * axe("novelty") - 0.2 * axe("piety"), [-0.25, 0.2], USAGES.modesty),
    pleasure: cran(plaisir, [-0.3, 0.3], USAGES.pleasure),
    separation: cran(0.5 * choix + 0.4 * axe("freedom") - 0.4 * axe("piety"), [-0.25, 0.2], USAGES.separation),
    children: cran(0.4 * couple + 0.4 * axe("mutual_aid") + 0.2 * plaisir, [-0.25, 0.1], USAGES.children),
    sex_work: travailDuSexe(cran(0.6 * plaisir - 0.3 * axe("piety") + 0.2 * axe("freedom"), [-0.25, 0.2], USAGES.sex_work), s.vice?.laws),
  };
}

// ——— Ce qu'ils admettent —————————————————————————————————————————————————

/** Une union, telle que la société la regarde. */
export interface Union {
  memeGenre: boolean;
  /** L'une des deux personnes est déjà unie à quelqu'un. */
  dejaUni: boolean;
}

/**
 * `wed` : on la célèbre ; `together` : on vit ensemble, sans noces ;
 * `refused` : la société n'en veut pas.
 */
export type AccueilDUneUnion = "wed" | "together" | "refused";

export function accueilDeLUnion(u: UsagesDeLIntime, union: Union): AccueilDUneUnion {
  if (union.dejaUni && u.couple === "one") return "refused";
  if (union.memeGenre && (u.acceptance === "repressed" || u.acceptance === "unspoken")) return "refused";
  if (union.memeGenre && u.acceptance === "tolerated") return "together";
  return "wed";
}

/** Les unions qu'on célèbre ou qu'on admet ici, parmi les quatre formes possibles. */
export function unionsAdmises(u: UsagesDeLIntime): { memeGenre: boolean; dejaUni: boolean; accueil: AccueilDUneUnion }[] {
  return [false, true].flatMap((dejaUni) => [false, true].map((memeGenre) => ({ memeGenre, dejaUni, accueil: accueilDeLUnion(u, { memeGenre, dejaUni }) }))).filter((x) => x.accueil !== "refused");
}

/** Deux personnes qui se voient sans être unies l'une à l'autre. */
export interface Liaison {
  memeGenre: boolean;
  /** L'une des deux est unie à quelqu'un d'autre. */
  adultere: boolean;
}

/** Ce qui suit une liaison qui se sait : rien, des bavardages, un scandale, ou la loi. */
export const SUITES = ["none", "gossip", "scandal", "punished"] as const;
export type SuiteDUneLiaison = (typeof SUITES)[number];

/**
 * La suite d'une liaison quand elle se sait. `punie` : la loi de la ville
 * (V4-47) a une peine pour ces unions ; sans elle, le pire est un scandale.
 */
export function suiteDUneLiaison(u: UsagesDeLIntime, liaison: Liaison, punie: boolean): SuiteDUneLiaison {
  const deGenre = liaison.memeGenre ? { ordinary: 0, tolerated: 0, unspoken: 1, repressed: 3 }[u.acceptance] : 0;
  const deFoi = liaison.adultere ? { free: 0, several: 1, one: u.pleasure === "suspect" ? 3 : 2 }[u.couple] : 0;
  const dHonneur = !liaison.adultere && u.modesty === "strict" ? 1 : 0;
  const gravite = Math.max(deGenre, deFoi, dHonneur);
  return SUITES[gravite === 3 && !punie ? 2 : gravite]!;
}

// ——— Ce qu'ils pèsent au loin ————————————————————————————————————————————

/**
 * Les naissances : des unions arrangées se font plus tôt, une société qui se
 * méfie du plaisir en a un peu moins. À 4 % près, d'après les axes bruts (−1 à 1).
 */
export const facteurDesNaissances = (choix: number, plaisir: number): number => 1 - 0.025 * choix + 0.015 * plaisir;

/** Là où les familles arrangent les unions, une alliance entre deux trônes se noue plus souvent (×0,7 à ×1,3). */
export const facteurDesAlliances = (choix: number): number => 1 - 0.3 * choix;

/**
 * Ce que les usages font à la fréquence des événements de l'intime (V3.2-34) :
 * on ne s'embrasse au marché que là où cela ne choque pas, on n'arrête
 * quelqu'un pour cela que là où on réprime. 1 partout ailleurs ; sans usages
 * connus, ni l'un ni l'autre n'arrive.
 */
export function facteurDeLIntime(evenement: string, s: SocieteIntime | null | undefined): number {
  const u = usagesDeLIntime(s);
  switch (evenement) {
    case "noces":
      return u?.couple === "free" ? 0.5 : 1;
    case "couple_au_grand_jour":
      return u?.modesty === "open" ? 1.5 : 0;
    case "liaison_decouverte":
      return u === null ? 0 : u.couple === "free" ? 0.2 : u.modesty === "strict" ? 2 : 1;
    case "union_punie":
      return u !== null && u.pleasure === "suspect" && u.acceptance === "repressed" ? 1 : 0;
    case "mariage_notable":
      return u !== null && u.arranged_by !== "persons" ? 1.4 : 1;
    default:
      return 1;
  }
}

// ——— Les dire ————————————————————————————————————————————————————————————

const PHRASES: { [U in Usage]: Record<UsagesDeLIntime[U], string> } = {
  couple: {
    one: "On n'y a qu'un seul lien à la fois.",
    several: "On peut y avoir plusieurs liens, si tout le monde le sait.",
    free: "Les unions y sont libres : on vit avec qui l'on veut, le temps qu'on veut.",
  },
  arranged_by: {
    state: "Le pouvoir a son mot à dire sur chaque union.",
    temple: "Le temple arrange et bénit les unions.",
    families: "Les familles arrangent les unions.",
    persons: "Chaque personne choisit avec qui elle s'unit.",
  },
  acceptance: {
    repressed: "Les amours entre personnes de même genre y sont réprimées.",
    unspoken: "Les amours entre personnes de même genre se taisent.",
    tolerated: "Deux personnes de même genre peuvent vivre ensemble, sans noces.",
    ordinary: "Deux personnes de même genre s'unissent comme tout le monde.",
  },
  modesty: {
    strict: "Un geste tendre en public y choque.",
    reserved: "On garde les gestes tendres pour chez soi.",
    open: "On s'embrasse dans la rue sans que personne se retourne.",
  },
  pleasure: {
    suspect: "On se méfie du plaisir.",
    private: "Le plaisir est l'affaire de chaque couple.",
    celebrated: "Le plaisir se fête et se chante.",
  },
  separation: {
    forbidden: "Une union ne se défait pas.",
    judged: "Il faut l'accord d'un juge ou d'un prêtre pour défaire une union.",
    free: "On se sépare et on se remarie sans rendre de comptes.",
  },
  children: {
    outcast: "Un enfant né hors union n'a ni nom ni héritage.",
    lesser: "Un enfant né hors union hérite moins que les autres.",
    equal: "Un enfant né hors union vaut les autres.",
  },
  sex_work: {
    forbidden: "Les maisons closes y sont interdites.",
    tolerated: "On ferme les yeux sur les maisons closes.",
    recognised: "Le travail du sexe y est un métier reconnu.",
  },
};

/** Un usage en une phrase. */
export const phraseDeLUsage = <U extends Usage>(cle: U, u: UsagesDeLIntime): string => (PHRASES[cle] as Record<string, string>)[u[cle]]!;

/** Les usages d'une ville, une phrase chacun ; `seulement` : ceux que le personnage connaît. */
export function phrasesDesUsages(u: UsagesDeLIntime, seulement: readonly Usage[] = CLES_DES_USAGES): string[] {
  return CLES_DES_USAGES.filter((c) => seulement.includes(c)).map((c) => phraseDeLUsage(c, u));
}

/** Ceux qui frappent : au bout strict ou au bout libre de leur éventail, quatre au plus. Le récit n'a pas besoin des autres. */
export function usagesMarquants(u: UsagesDeLIntime, max = 4): Usage[] {
  return CLES_DES_USAGES.filter((c) => {
    const rang = (USAGES[c] as readonly string[]).indexOf(u[c]);
    // Un seul lien et des unions choisies sont l'ordinaire de presque partout.
    return (rang === 0 && c !== "couple") || (rang === USAGES[c].length - 1 && c !== "arranged_by");
  }).slice(0, max);
}

// ——— Ce que le personnage en sait ————————————————————————————————————————

const PREFIXE = "custom:";
export const facetteDeLUsage = (u: Usage): string => `${PREFIXE}${u}`;
/** Les usages dont ces facettes disent qu'il les connaît, dans l'ordre d'`USAGES`. */
export function usagesConnus(facettes: Iterable<string>): Usage[] {
  const sues = new Set(facettes);
  return CLES_DES_USAGES.filter((u) => sues.has(facetteDeLUsage(u)));
}
