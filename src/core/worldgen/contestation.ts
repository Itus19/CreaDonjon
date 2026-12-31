import { cransDeLImpot, type ImpotRessenti } from "./depense";
import type { FormeDeSociete, Groupe } from "./groupes";
import type { Emprise, Regime } from "./regimeAxes";
import { effetsSur, ECHELLES_DE_LOI, normeHeurtee, type EffetsDeLoi, type Loi } from "./lois";
import { rangDeValeur } from "./valeurs";

/**
 * V4-277 (`specs/societes.md` §2.9, ADR 0200) — du tort à l'acte. Le grief et
 * le seuil suivent Epstein (2002, « Modeling civil violence », relu) ; la
 * chance d'être pris dissuade, jamais la dureté de la peine (Nagin 2013, relu).
 * Tout le reste est un choix maison. Aucun dé : à mesures égales, un groupe
 * agit ou se tait toujours de même.
 *
 * Module PUR.
 */

/** Quatre crans perdus sur les quatre échelles font un tort entier. */
const CRANS_D_UN_TORT_ENTIER = 4;
const NORME_VIOLEE = 0.2;
const ATTENTE_DECUE = 0.2;
/** Une valeur est haute au-dessus : de quoi se dire trahi. */
const VALEUR_HAUTE = 0.3;
/** Le seuil d'Epstein. */
export const SEUIL = 0.1;
/** Ce qu'une organisation entière, une ouverture, et une voisine qui conteste déjà retirent au seuil. */
const PAR_L_ORGANISATION = 0.5;
const PAR_L_OUVERTURE = 0.05;
const PAR_L_EXEMPLE = 0.03;

/** Un tort léger (un seul cran perdu, sans norme violée ni attente déçue) ne fait descendre personne dans la rue : on supplie, et c'est tout. */
const TORT_LEGER = 0.3;

const borner = (v: number) => Math.min(1, Math.max(0, v));

/** Ce qu'une ville donne à peser. Tout va de 0 à 1, sauf les valeurs. */
export interface MesuresDeContestation {
  valeurs: readonly (number | null)[];
  /** 1 : tout le monde reconnaît ce pouvoir. */
  legitimite: number;
  /** 1 : une garde partout, à qui rien n'échappe. */
  zele: number;
  /** La prospérité de la ville a baissé en dix ans. */
  declin: boolean;
  /** Une crise, un trône en trouble, une guerre, une stabilité basse, un vestige qui donne raison. */
  ouverture: boolean;
  /** Le même groupe conteste dans une ville voisine. */
  exemple: boolean;
  /** V4-330 : la ville compte bien des gens sans conjoint ou sans part d'héritage ; qui travaille y risque plus volontiers. */
  sansAttaches?: boolean;
  /** V4-341 : ce que l'État rend de l'impôt, et qui le perçoit ; absent là où les finances sont simples. */
  impot?: ImpotRessenti;
}

/** Ce que la loi ôte, de 0 à 1 ; ce qu'elle donne d'un côté ne rachète pas ce qu'elle prend de l'autre. */
export const cransPerdus = (e: EffetsDeLoi): number => ECHELLES_DE_LOI.reduce((n, k) => n + Math.max(0, -e[k]), 0);

/** Le tort qu'une loi fait à un groupe, de 0 à 1 ; 0 pour qui n'y perd rien, quoi qu'il en pense. */
export function tortDe(l: Loi, g: Groupe, m: Pick<MesuresDeContestation, "valeurs" | "declin" | "impot">): number {
  const pris = cransPerdus(effetsSur(l, g));
  const perdu = l.sorte === "fiscal" && m.impot ? cransDeLImpot(pris, g, m.impot) : pris;
  if (perdu === 0) return 0;
  const norme = normeHeurtee(l);
  const violee = norme !== null && (m.valeurs[rangDeValeur(norme)] ?? 0) >= VALEUR_HAUTE;
  const tort = borner(perdu / CRANS_D_UN_TORT_ENTIER + (violee ? NORME_VIOLEE : 0) + (m.declin ? ATTENTE_DECUE : 0));
  // V4-341 : d'un impôt supportable, on se plaint sans en faire une affaire.
  return l.sorte === "fiscal" && tort < TORT_LEGER ? 0 : tort;
}

/** Grief = dureté vécue × illégitimité (Epstein). */
export const griefDe = (tort: number, legitimite: number): number => tort * (1 - borner(legitimite));

/** Ce qu'un groupe craint d'y perdre : qui n'a rien ou porte les armes risque plus volontiers ; qui possède, moins ; qui est tenu, encore moins. */
export function prudenceDe(g: Groupe): number {
  if (g.genre === "band" || g.secret) return 0.15;
  if (g.genre === "bonded") return 0.8;
  if (g.genre === "age_set" && g.cle === "young") return 0.15;
  if ((g.genre === "class" && g.cle === "arms") || (g.genre === "institution" && g.cle === "military_order")) return 0.2;
  return 0.25 + 0.35 * g.bourse;
}

/** Ce que des gens sans attaches ôtent au risque du groupe « qui travaille » (§4.7, choix maison). Rien sur la sûreté de la ville : la thèse est discutée. */
const SANS_ATTACHES = 0.05;

/** Risque = prudence × chance d'être pris ; la chance suit le zèle de la garde. */
export function risqueDe(g: Groupe, zele: number, sansAttaches = false): number {
  const risque = prudenceDe(g) * borner(zele);
  return sansAttaches && g.genre === "class" && g.cle === "workers" ? Math.max(0, risque - SANS_ATTACHES) : risque;
}

export function seuilDe(g: Groupe, m: Pick<MesuresDeContestation, "ouverture" | "exemple">): number {
  return Math.max(0, SEUIL * (1 - PAR_L_ORGANISATION * g.organisation) - (m.ouverture ? PAR_L_OUVERTURE : 0) - (m.exemple ? PAR_L_EXEMPLE : 0));
}

export interface Grief {
  groupe: Groupe;
  loi: Loi;
  tort: number;
  grief: number;
  /** Ce qui dépasse le seuil ; le groupe agit au-dessus de 0. */
  elan: number;
}

/** Ce que ce groupe a contre cette loi ; `null` s'il n'y perd rien. */
export function griefContre(l: Loi, g: Groupe, m: MesuresDeContestation): Grief | null {
  const tort = tortDe(l, g, m);
  if (tort === 0) return null;
  const grief = griefDe(tort, m.legitimite);
  return { groupe: g, loi: l, tort, grief, elan: grief - risqueDe(g, m.zele, m.sansAttaches) - seuilDe(g, m) };
}
export const agit = (g: Grief): boolean => g.elan > 0;

/** Les griefs d'une ville, le plus pressant d'abord ; à égalité, l'ordre des groupes puis des lois. `raison` : un vestige lui donne raison, ce qui lui est une ouverture. */
export function griefsDe(lois: readonly Loi[], groupes: readonly Groupe[], m: MesuresDeContestation, raison: (g: Groupe) => boolean = () => false): Grief[] {
  return groupes.flatMap((g) => {
    const siennes = m.ouverture || !raison(g) ? m : { ...m, ouverture: true };
    return lois.flatMap((l) => griefContre(l, g, siennes) ?? []);
  }).sort((a, b) => b.elan - a.elan);
}

// ——— L'échelle ——————————————————————————————————————————————————————————————

/** Les degrés, du murmure à la révolte. L'ordre est celui des données gardées. */
export const DEGRES = ["murmur", "everyday", "petition", "tax_refusal", "strike", "riot", "revolt"] as const;
export type Degre = (typeof DEGRES)[number];
export const SUPPLIQUE = DEGRES.indexOf("petition");
export const GREVE = DEGRES.indexOf("strike");
export const EMEUTE = DEGRES.indexOf("riot");
export const REVOLTE = DEGRES.indexOf("revolt");

/** Au-delà de vingt points perdus en un an (0,1 sur une échelle de 0 à 1), la légitimité tombe d'un coup, et la colère flambe. */
export const CHUTE_SOUDAINE = 0.1;
/** Sous une garde zélée, les degrés bas se cachent. */
const GARDE_ZELEE = 0.55;
export const seCache = (degre: number, zele: number): boolean => zele >= GARDE_ZELEE && degre <= SUPPLIQUE;

/** Le plus haut degré : sans rangs, on raille puis on part ; entre maisons, le tort finit devant les aînés, pas dans la rue. */
export const degreMax = (forme: FormeDeSociete, tort: number): number => (forme === "bands" || tort < TORT_LEGER ? SUPPLIQUE : forme === "lineages" ? GREVE : REVOLTE);
/** Une supplique restée sans réponse tant d'années s'oublie. */
export const SUPPLIQUE_OUBLIEE = 15;

/** Le degré d'une contestation un an plus tard ; `null` : elle s'éteint. */
export function degreSuivant(degre: number, c: { agit: boolean; chute: number; max: number }): number | null {
  if (degre < 0) return degre + 1;
  if (!c.agit) return degre === 0 ? null : degre - 1;
  return Math.min(c.max, degre + (c.chute > CHUTE_SOUDAINE ? 2 : 1));
}

// ——— Les issues —————————————————————————————————————————————————————————————

/** `coup` (V4-341) : le pouvoir tombe, et c'est son armée qui le prend. */
export const ISSUES = ["conceded", "withdrawn", "bought", "repressed", "charter", "secession", "departure", "coup"] as const;
export type Issue = (typeof ISSUES)[number];

/** Entre combien de mains la loi doit passer : plus il y en a, moins elle bouge, dans un sens comme dans l'autre. */
export function mainsDe(r: Regime): number {
  const loi = { one: 0, council: 0.5, representatives: 1, assembly: 1, custom: 1, revealed: 0 }[r.lawmaker];
  const vote = r.popular_vote === "never" ? 0 : 0.5;
  return { one: 1, two: 2, three: 3, four: 4, scattered: 3 }[r.powers] + loi + vote;
}

/** La chance par an qu'une loi passe, une fois la crise là : une main seule décide dans l'année, une assemblée en un à trois ans. */
export const chanceDePasser = (r: Regime): number => 1 / (1 + 0.35 * (mainsDe(r) - 1));

/** Ce qui blesse un pouvoir dépend de ce qui le dit juste (Weber, cité de mémoire : choix maison). */
export interface BlessuresDuPouvoir {
  troneDispute: boolean;
  /** Un pouvoir sans partage là où la loi devait le tenir. */
  charteViolee: boolean;
  defaite: boolean;
  famine: boolean;
  /** La foi du pouvoir n'est plus celle du plus grand nombre. */
  foiPerdue: boolean;
}
const BLESSURE = 0.15;
export function blessureDe(source: Regime["legitimacy_source"], b: BlessuresDuPouvoir): number {
  const touche = { tradition: b.troneDispute, law: b.charteViolee, person: false, faith: b.foiPerdue, force: b.defaite, people: b.famine }[source];
  return touche ? BLESSURE : 0;
}

/** Plus le cercle qui a voix est étroit, plus le pouvoir s'achète et achète. */
export const corruptionDe = (r: Regime): number => ({ none: 0.6, house_heads: 0.5, owners: 0.55, arms: 0.5, initiates: 0.5, adults: 0.2 })[r.voice];

export interface MomentDeLIssue {
  degre: number;
  regime: Regime;
  emprise: Emprise;
  /** Le groupe a voix ici. */
  voix: boolean;
  /** Ce que le pouvoir perd quand ce groupe s'arrête : sa part des gens, et sa capacité à agir ensemble. */
  part: number;
  organisation: number;
  /** En années de recette. */
  tresor: number;
  zele: number;
  legitimite: number;
  /** La loi peut s'adoucir en une autre (un interdit en licence). */
  adoucissable: boolean;
  /** Une voisine où aller, plus accueillante. */
  peutPartir: boolean;
  /** V4-341 : c'est l'armée qui conteste, et elle n'obéit pas d'abord à qui règne ; `solde`, c'est sa solde qu'elle réclame. */
  armee?: boolean;
  solde?: boolean;
}

/** La chance par an que le pouvoir réponde : une seule main répond vite, une assemblée prend un à trois ans. */
const REPONSE = 0.45;
const TRESOR_PLEIN = 2;
const PEUT_TOUT_ARRETER = 0.25;
const POUVOIR_FAIBLE = 0.5;

/**
 * Ce que le pouvoir fait d'une contestation cette année ; `null` : il ne
 * répond pas. `u` et `v` (0 à 1) : un tirage pour le moment, un pour départager.
 * La scission passe par la porte des révoltes, jamais par ici.
 */
export function issueDe(m: MomentDeLIssue, u: number, v: number): Exclude<Issue, "secession"> | null {
  if (m.degre < SUPPLIQUE || u >= REPONSE / (1 + 0.25 * (mainsDe(m.regime) - 1))) return null;
  // V4-341 (§7.5) : l'armée lésée d'un pouvoir qu'on ne croit plus juste le renverse.
  if (m.armee && m.degre >= EMEUTE && m.legitimite < POUVOIR_FAIBLE) return "coup";
  // Une solde se verse ou ne se verse pas : ni garde ni charte ne la remplacent.
  if (m.solde) return null;
  const ceder = (): Issue => (m.adoucissable && v < 0.5 ? "conceded" : "withdrawn");
  const issue = ((): Issue | null => {
    // Qui a voix porte son grief au vote : la loi tombe ou s'adoucit, sans que personne descende dans la rue. Sous une main qui mobilise, le vote est vide.
    if (m.voix && m.emprise !== "mobilizes") return ceder();
    if (m.degre < SUPPLIQUE + 1) return null;
    if (m.degre >= EMEUTE && m.legitimite < POUVOIR_FAIBLE && m.zele < GARDE_ZELEE) return "charter";
    if (m.tresor >= TRESOR_PLEIN && corruptionDe(m.regime) >= 0.5 && v < 0.5) return "bought";
    if (m.zele >= GARDE_ZELEE || m.emprise !== "lets_be") return "repressed";
    if (m.degre >= GREVE && m.part * (0.5 + m.organisation) >= PEUT_TOUT_ARRETER) return "withdrawn";
    if (mainsDe(m.regime) >= 3) return ceder();
    if (m.peutPartir) return "departure";
    return m.degre >= REVOLTE ? "repressed" : null;
  })();
  return issue as Exclude<Issue, "secession"> | null;
}

/**
 * Après l'issue, le degré qui reste ; `null` : c'est fini. Des meneurs achetés
 * ou pris laissent le grief entier, mais il se tait : un degré négatif est le
 * nombre d'années de silence avant le prochain murmure.
 */
export const degreApres = (i: Issue): number | null => (i === "bought" ? -10 : i === "repressed" ? -20 : null);
