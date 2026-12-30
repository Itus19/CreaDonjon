import type { Groupe } from "./groupes";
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
}

/** Ce que la loi ôte, de 0 à 1 ; ce qu'elle donne d'un côté ne rachète pas ce qu'elle prend de l'autre. */
export const cransPerdus = (e: EffetsDeLoi): number => ECHELLES_DE_LOI.reduce((n, k) => n + Math.max(0, -e[k]), 0);

/** Le tort qu'une loi fait à un groupe, de 0 à 1 ; 0 pour qui n'y perd rien, quoi qu'il en pense. */
export function tortDe(l: Loi, g: Groupe, m: Pick<MesuresDeContestation, "valeurs" | "declin">): number {
  const perdu = cransPerdus(effetsSur(l, g));
  if (perdu === 0) return 0;
  const norme = normeHeurtee(l);
  const violee = norme !== null && (m.valeurs[rangDeValeur(norme)] ?? 0) >= VALEUR_HAUTE;
  return borner(perdu / CRANS_D_UN_TORT_ENTIER + (violee ? NORME_VIOLEE : 0) + (m.declin ? ATTENTE_DECUE : 0));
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

/** Risque = prudence × chance d'être pris ; la chance suit le zèle de la garde. */
export const risqueDe = (g: Groupe, zele: number): number => prudenceDe(g) * borner(zele);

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
  return { groupe: g, loi: l, tort, grief, elan: grief - risqueDe(g, m.zele) - seuilDe(g, m) };
}
export const agit = (g: Grief): boolean => g.elan > 0;

/** Les griefs d'une ville, le plus pressant d'abord ; à égalité, l'ordre des lois puis des groupes. */
export function griefsDe(lois: readonly Loi[], groupes: readonly Groupe[], m: MesuresDeContestation): Grief[] {
  return lois.flatMap((l) => groupes.flatMap((g) => griefContre(l, g, m) ?? [])).sort((a, b) => b.elan - a.elan);
}
