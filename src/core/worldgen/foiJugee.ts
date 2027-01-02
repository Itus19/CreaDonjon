import { ACTES_DE_FOI, avisDeLaFoi, CLES_D_ACTES, type ActeDeFoi, type FoiLue } from "../rules/foi";
import { graviteDuDelit, type DelitDeLoi } from "./loi";
import type { MoresAxis } from "./moeurs";
import { NB_VALEURS, rangDeValeur, type Valeur } from "./valeurs";

/**
 * V5-80 (`specs/histoire-du-monde.md` §25.8) — une foi jugée à ses rites.
 * Aucune foi n'est mauvaise en soi : seul compte l'écart entre ce qu'elle
 * demande et le lieu où on la suit. Deux choses pèsent : ce que les gens d'ici
 * pensent des actes qu'elle honore ou condamne (leurs valeurs, dans les mêmes
 * poids que `ACTES_DE_FOI`), et ceux de ces actes que leur loi punit.
 *
 * La même règle sert l'histoire (une cour juge une foi) et le jeu (une ville
 * juge celle du personnage). Module PUR.
 */
/** Les actes de foi que la loi d'une ville peut punir. Une offrande de sang y compte comme des coups. */
const DELIT_DE_L_ACTE: Partial<Record<ActeDeFoi, DelitDeLoi>> = { murder: "murder", strike: "assault", blood_gift: "assault", steal: "theft", swindle: "fraud", profane: "sacrilege", channel: "public_magic" };

/** Ce qu'une foi demande, réduit à ce qu'il faut pour la juger n'importe où : une constante et un poids par valeur, puis ses actes qui peuvent être des délits. */
export interface PenchantDeFoi {
  fond: number;
  poids: number[];
  delits: { acte: ActeDeFoi; delit: DelitDeLoi; force: number; base: number; valeurs: [number, number][] }[];
}

export function penchantDeLaFoi(foi: FoiLue): PenchantDeFoi {
  const avis = avisDeLaFoi(foi);
  const poids = new Array<number>(NB_VALEURS).fill(0);
  const delits: PenchantDeFoi["delits"] = [];
  let fond = 0;
  let total = 0;
  for (const acte of CLES_D_ACTES) {
    const a = avis[acte];
    if (a.avis === "indifferent") continue;
    const force = (a.avis === "valorise" ? a.points : -a.points) / 5;
    const def: { base: number; poids?: Partial<Record<Valeur, number>> } = ACTES_DE_FOI[acte];
    total += Math.abs(force);
    fond += force * def.base;
    for (const [v, p] of Object.entries(def.poids ?? {})) poids[rangDeValeur(v as Valeur)]! += force * p;
    const delit = DELIT_DE_L_ACTE[acte];
    if (delit && force > 0) delits.push({ acte, delit, force, base: def.base, valeurs: Object.entries(def.poids ?? {}).map(([v, x]): [number, number] => [rangDeValeur(v as Valeur), x]) });
  }
  if (total > 0) {
    fond /= total;
    for (let v = 0; v < NB_VALEURS; v++) poids[v]! /= total;
  }
  return { fond, poids, delits };
}

/** Ce que pèsent l'accord des valeurs et les rites que la loi punit, sur l'échelle de `rapportDe` *(choix maison, réglés sur dix mondes)*. */
const POIDS_DE_L_ACCORD = 1.5;
/** Presque toutes les fois honorent le soin et condamnent le meurtre, comme tout le monde : cet accord-là ne leur vaut rien. */
const ACCORD_ORDINAIRE = 0.34;
const POIDS_DES_DELITS = 0.5;
/** Un acte dont personne ne pense rien est encore à moitié un crime quand la loi le dit. */
const TIEDEUR = 0.5;
const JUGEMENT_MAX = 0.7;

export interface JugementDeFoi {
  /** De −0,7 (ses rites y sont des crimes) à 0,7 (elle dit tout haut ce que ce lieu pense). */
  note: number;
  /** Les actes qu'elle honore et que la loi d'ici punit, le plus lourd d'abord. */
  delits: ActeDeFoi[];
}

/** `valeur` : ce que tient le lieu, de −1 à 1, par rang de valeur. `gravite` : combien sa loi punit un délit, de 0 à 1. */
export function jugerUneFoi(p: PenchantDeFoi, lieu: { valeur: (rang: number) => number; gravite: (d: DelitDeLoi) => number }): JugementDeFoi {
  let accord = p.fond;
  for (let v = 0; v < NB_VALEURS; v++) if (p.poids[v] !== 0) accord += p.poids[v]! * lieu.valeur(v);
  // Là où les gens approuvent l'acte, la loi a beau le punir : on n'en veut guère à qui l'honore.
  const reprouve = (d: PenchantDeFoi["delits"][number]) => Math.max(0, Math.min(1, TIEDEUR - d.valeurs.reduce((s, [v, x]) => s + x * lieu.valeur(v), d.base)));
  const punis = p.delits.map((d) => ({ acte: d.acte, x: d.force * lieu.gravite(d.delit) * reprouve(d) })).filter((d) => d.x > 0);
  const crimes = Math.min(1, punis.reduce((s, d) => s + d.x, 0));
  const note = Math.max(-JUGEMENT_MAX, Math.min(JUGEMENT_MAX, POIDS_DE_L_ACCORD * (accord - ACCORD_ORDINAIRE) - POIDS_DES_DELITS * crimes));
  return { note, delits: punis.sort((a, b) => b.x - a.x).map((d) => d.acte) };
}

/** La gravité d'un délit dans l'histoire, d'où l'on ne connaît que les mœurs d'une cour. */
export const graviteSelonLesMoeurs = (moeurs: (axe: MoresAxis) => number) => (d: DelitDeLoi): number => graviteDuDelit(d, moeurs);
