import { ENSEIGNES_DE_RELAIS_FR } from "../../i18n/relaisFr";
import { SeededRng } from "../dice/rng";
import type { CranDuTrafic } from "../worldgen/history/sim/crans";
import { deriveSeed } from "../worldgen/seed";
import type { TronconDeVoyage } from "./etat";

/**
 * V4-214 (specs/histoire-du-monde.md §13.2) — Les relais d'une route : des
 * auberges à une journée de marche l'une de l'autre, là où il passe assez de
 * monde pour les faire vivre. Tirés à graine fixe (monde, lien, rang) : la même
 * route a toujours les mêmes. Le poste de péage attend V4-87. Fonctions pures.
 */

/** Une journée de marche chargée. */
export const KM_ENTRE_RELAIS = 30;
/** Pas de relais aux portes d'une ville : ses auberges suffisent. */
const KM_DES_PORTES = 8;

export interface Relais {
  rang: number;
  /** Km depuis le bout du lien dont l'identifiant est le premier dans l'ordre alphabétique. */
  km: number;
  nom: string;
}

export function relaisDuLien(p: { graine: number; from: string; to: string; km: number; cran: CranDuTrafic }): Relais[] {
  if (p.cran === "desert" || p.cran === "peu_frequente") return [];
  const lien = p.from < p.to ? `${p.from}|${p.to}` : `${p.to}|${p.from}`;
  const parite = deriveSeed(p.graine, "relais", lien) % 2;
  const out: Relais[] = [];
  const vus = new Set<string>();
  for (let rang = 1; rang * KM_ENTRE_RELAIS <= p.km - KM_DES_PORTES; rang++) {
    // Sur une route ordinaire, un relais sur deux seulement.
    if (p.cran === "ordinaire" && rang % 2 !== parite) continue;
    const rng = new SeededRng(deriveSeed(p.graine, "relais", lien, rang));
    const { sujets, suites } = ENSEIGNES_DE_RELAIS_FR;
    let nom = "";
    do nom = `Relais ${sujets[rng.nextInt(sujets.length)]} ${suites[rng.nextInt(suites.length)]}`;
    while (vus.has(nom));
    vus.add(nom);
    out.push({ rang, km: rang * KM_ENTRE_RELAIS, nom });
  }
  return out;
}

/** Où se trouve un relais sur ce tronçon, dans le sens de la marche. */
export function kmDuRelais(relais: Relais, t: Pick<TronconDeVoyage, "from" | "to" | "km">): number {
  return t.from < t.to ? relais.km : t.km - relais.km;
}

/** Après tant de minutes de marche, un relais croisé en chemin fait une bonne étape. */
export const MINUTES_AVANT_L_ETAPE = 6 * 60;

/**
 * Le relais où s'arrêter pour la nuit : celui qu'on vient d'atteindre (`de` à
 * `a`, en km du tronçon) après six heures de marche ; `null` sinon.
 */
export function relaisDEtape(relais: readonly Relais[], t: Pick<TronconDeVoyage, "from" | "to" | "km">, de: number, a: number, minutesCeJour: number): { relais: Relais; km: number } | null {
  if (minutesCeJour < MINUTES_AVANT_L_ETAPE) return null;
  for (const r of relais) {
    const km = kmDuRelais(r, t);
    if (km > de && km <= a) return { relais: r, km };
  }
  return null;
}

/** Au soir, le relais à moins d'une demi-heure, devant ou derrière : on y dort plutôt qu'au bord du chemin. */
export function relaisDuSoir(relais: readonly Relais[], t: Pick<TronconDeVoyage, "from" | "to" | "km" | "kmh">, kmFaits: number): { relais: Relais; km: number } | null {
  let pris: { relais: Relais; km: number } | null = null;
  for (const r of relais) {
    const km = kmDuRelais(r, t);
    if (Math.abs(km - kmFaits) <= t.kmh / 2 && (pris === null || Math.abs(km - kmFaits) < Math.abs(pris.km - kmFaits))) pris = { relais: r, km };
  }
  return pris;
}
