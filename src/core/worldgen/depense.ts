import { REGLES_DE_LEVEE, type Levy } from "./armes";
import type { Groupe } from "./groupes";
import { denreesDuMetier } from "./lois";
import { aVoix, poidsDuGroupe, type Regime } from "./regimeAxes";
import type { CleDeTrace } from "./reponses";

/**
 * V4-341 (`specs/societes.md` §7.3 à §7.5, ADR 0205) — ce qu'un pouvoir fait de
 * l'impôt : les postes qu'il finance sur son surplus, dans quel ordre, ce qu'il
 * coupe quand ses coffres sont vides, et ce que tout cela fait au tort d'un
 * impôt. Aucun dé : à mesures égales, un pouvoir dépense toujours de même.
 * Les nombres sont des choix maison (§7.10).
 *
 * Module PUR.
 */

/** Les postes payés sur le surplus. L'armée et la dette, les deux premiers de la spécification, sont déjà dans les comptes. L'ordre est celui des données gardées. V4-387 : `childcare`, les enfants gardés, là seulement où la parenté vit. */
export const POSTES = ["guard", "granaries", "roads", "splendour", "dole", "care", "childcare"] as const;
export type Poste = (typeof POSTES)[number];
/** Ce que coûte un poste, en années de recette par an. */
export const PRIX_D_UN_POSTE = 0.1;
/** Au-dessus, un trésor paie tous ses postes même une année sans surplus. */
const TRESOR_A_L_AISE = 2;

const ARMES = new Set(["arms", "military_order"]);
const NEGOCE = new Set(["merchant_guild", "craft_guilds"]);

/** Ce que ce groupe attend du pouvoir, le plus voulu d'abord ; vide pour qui porte les armes : c'est l'armée qu'il veut, et elle se paie à part. */
export function postesVoulus(g: Pick<Groupe, "genre" | "cle" | "secret">): readonly Poste[] {
  if (g.secret || g.genre === "band" || g.genre === "bonded" || g.genre === "body") return [];
  if (g.genre === "faith") return ["splendour"];
  if (g.genre === "house") return ["guard", "splendour"];
  if (g.genre === "trade") return denreesDuMetier(g.cle).includes("spices") ? ["roads"] : ["granaries"];
  if (g.genre === "people") return ["granaries"];
  if (g.genre === "age_set") return g.cle === "elders" ? ["granaries", "care"] : [];
  if (ARMES.has(g.cle)) return [];
  if (NEGOCE.has(g.cle)) return g.cle === "craft_guilds" ? ["roads", "childcare"] : ["roads"];
  switch (g.cle) {
    case "owners":
    case "town_council":
      return ["guard", "roads"];
    case "temple_order":
      return ["splendour", "childcare"];
    case "clergy":
    case "faith_tribunal":
      return ["splendour"];
    case "school":
      return ["care"];
    case "relief_house":
      return ["granaries", "care"];
    case "workers":
      return ["granaries", "dole", "childcare"];
    case "outcasts":
      return ["granaries", "dole"];
    default:
      return [];
  }
}

/** Les usages qu'un poste tient en vie : sans lui dix ans, ils s'éteignent. */
export const TRACES_D_UN_POSTE: Readonly<Partial<Record<Poste, readonly CleDeTrace[]>>> = { granaries: ["public_granaries"], care: ["quarantine", "medicine"] };
/** Un usage survit tant d'années à l'argent qui le tenait. */
export const ANS_SANS_LE_POSTE = 10;

export interface MomentDeLaDepense {
  regime: Regime;
  /** Une épidémie court : tout le monde veut le soin. */
  epidemie: boolean;
  /** Le pouvoir vit d'une rente (§7.4). */
  rente: boolean;
  /** Les postes dont la capitale porte déjà quelque chose : un usage, une maison de secours. */
  entretient: ReadonlySet<Poste>;
  /** V4-387 — la parenté vit : on peut y payer la garde des enfants. */
  foyers?: boolean;
}

/**
 * L'ordre des postes d'un pouvoir : le soin d'abord pendant une épidémie, puis
 * ce que veulent les groupes qui ont voix, le plus lourd d'abord. Il entretient
 * ensuite ce qu'il tient déjà, et paie sa garde s'il lui reste de quoi. Là où
 * personne n'a voix, la cour choisit : sa garde et son faste.
 */
export function ordreDesPostes(groupes: readonly Groupe[], m: MomentDeLaDepense): Poste[] {
  const out: Poste[] = [];
  const vouloir = (p: Poste) => {
    // Le grain se distribue à qui il faut ménager, et seulement sur une rente (§5.5).
    if (p === "dole" && (!m.rente || m.regime.voice === "none")) return;
    if (p === "childcare" && !m.foyers) return;
    if (!out.includes(p)) out.push(p);
  };
  if (m.epidemie) vouloir("care");
  const poids = new Map<Poste, number>();
  for (const g of groupes) if (aVoix(g, m.regime)) postesVoulus(g).forEach((p, rang) => poids.set(p, (poids.get(p) ?? 0) + poidsDuGroupe(g, m.regime) / (1 + rang)));
  if (poids.size === 0) for (const p of ["guard", "splendour"] as const) vouloir(p);
  for (const [p] of [...poids].sort((a, b) => b[1] - a[1] || POSTES.indexOf(a[0]) - POSTES.indexOf(b[0]))) vouloir(p);
  for (const p of POSTES) if (m.entretient.has(p)) vouloir(p);
  vouloir("guard");
  return out;
}

/** Combien de postes il paie cette année : ce que le surplus permet, tous si le trésor est à l'aise, moins ceux qu'il a dû couper. */
export function postesPayes(voulus: number, surplus: number, tresor: number, coupes: number): number {
  const permis = tresor >= TRESOR_A_L_AISE ? voulus : Math.floor(Math.max(0, surplus) / PRIX_D_UN_POSTE + 1e-9);
  return Math.max(0, Math.min(permis, voulus - coupes));
}

/** Les coupes tombent une par an tant que le trésor est sous zéro, et se défont de même : le dernier poste de la liste part le premier. */
export const coupesDeLAnnee = (coupes: number, tresor: number, voulus: number): number => (tresor < 0 ? Math.min(voulus, coupes + 1) : Math.max(0, coupes - 1));

// ——— Le tort de l'impôt ———————————————————————————————————————————————————————

/** Ce qu'une contestation lit des finances d'un État. */
export interface ImpotRessenti {
  /** Le poids du percepteur sur le tort. */
  percepteur: number;
  paye: ReadonlySet<Poste>;
  /** Des postes qu'il payait et ne paie plus depuis moins de dix ans : des acquis retirés. */
  coupe: ReadonlySet<Poste>;
  /** L'impôt a été allégé après une contestation. */
  remise: boolean;
}
/** On paie l'impôt depuis toujours : il pèse moitié moins qu'une loi qui prendrait autant. */
const PAR_HABITUDE = 0.5;
/** Un acquis retiré pèse autant que le pire effet d'une loi. */
const CRANS_D_UN_ACQUIS_RETIRE = 2;

/**
 * Les crans que l'impôt fait perdre à ce groupe : ce que l'assiette lui prend,
 * moins un par poste payé qu'il voulait (on paie de meilleur gré quand le
 * pouvoir tient sa part), au poids du percepteur et de l'habitude ; plus ce
 * qu'on lui a retiré, qui pèse entier.
 */
export function cransDeLImpot(crans: number, g: Pick<Groupe, "genre" | "cle" | "secret">, i: ImpotRessenti): number {
  const voulus = postesVoulus(g);
  const rendus = voulus.filter((p) => i.paye.has(p)).length + (i.remise ? 1 : 0);
  const retires = voulus.some((p) => i.coupe.has(p)) ? CRANS_D_UN_ACQUIS_RETIRE : 0;
  return Math.max(0, crans - rendus) * i.percepteur * PAR_HABITUDE + retires;
}

// ——— L'armée et le pouvoir ————————————————————————————————————————————————————

/** Au bout de tant d'années sans solde, une armée se mutine. */
export const ANS_SANS_SOLDE = 2;
/** Ces armées vivent de leur solde ou de leur corps, et restent là quand on ne les paie plus. Des compagnies louées s'en vont. */
export const seMutine = (levy: Levy): boolean => levy === "paid" || levy === "slave_soldiers";
/** Elle n'obéit pas d'abord à qui règne, et n'est pas non plus l'assemblée en armes. */
export const peutPrendreLeTrone = (levy: Levy): boolean => !["raiser", "commons"].includes(REGLES_DE_LEVEE[levy].obeit);
/** Une armée des communes ne tire pas sur les siens. */
export const tireSurLesSiens = (levy: Levy): boolean => REGLES_DE_LEVEE[levy].obeit !== "commons";

/** Les champs attendent : au-delà, une levée de tous faiblit. */
const ANS_DE_GUERRE_SUPPORTES = 2;
/** Ce que vaut l'armée au combat (facteur de `forceDe`). `venus` : la part de ses obligés dont la maison vient. */
export function forceDeLaLevee(levy: Levy, m: { ansDeGuerre: number; tresor: number; venus: number }): number {
  const r = REGLES_DE_LEVEE[levy];
  // Une compagnie qu'on ne paie plus ne se bat plus.
  if (levy === "mercenaries" && m.tresor < 0) return 0;
  const force = r.forceLasse !== undefined && m.ansDeGuerre > ANS_DE_GUERRE_SUPPORTES ? r.forceLasse : r.force;
  return levy === "sworn" ? force * m.venus : force;
}
