import type { AbstractWorld } from "../worldgen/world";
import { itineraire, type OptionsDeVoyage } from "./itineraire";
import { etapesInverses } from "./etapes";
import { ouvrirVoyage, type TronconDeVoyage, type Voyage } from "./route";
import type { Pace } from "./terrain";
import { HEURES_DE_MARCHE, rythmeTenu, vitesseDuMoyen, type Moyen } from "./vitesse";

/**
 * V3.2-235 (ADR 0139) — Changer de plan en route : faire demi-tour, changer
 * de cap, de moyen de transport ou de rythme. Toujours écrit par le joueur ;
 * le moteur recalcule depuis l'endroit exact où se trouve le personnage
 * (le tronçon en cours et les km déjà faits). En mer, le navire tient sa
 * route : on ne change rien avant le port. Fonctions pures.
 */

export type RefusDeDetour = "en_mer" | "meme_cap" | "meme_lieu" | "lieu_inconnu" | "hors_reseau";

type Ciels = ReadonlyMap<string, { biome: string; climate?: Record<string, unknown>; seed: number }>;

/** Le voyage qui reprend après un changement : rien d'arrêté, ni imprévu ni racket en attente. */
const reparti = (v: Voyage): Voyage => ({ ...v, arret: null, imprevu: undefined, racket: undefined });

/** Le tronçon pris dans l'autre sens : mêmes km, même page de route, ciel et pays traversés inversés. */
function inverse(t: TronconDeVoyage, names: ReadonlyMap<string, string>): TronconDeVoyage {
  return { ...t, from: t.to, to: t.from, toName: names.get(t.from) ?? t.from, ...(t.ciel ? { ciel: { from: t.ciel.to, to: t.ciel.from } } : {}), ...etapesInverses(t) };
}

/** La vitesse d'un tronçon de terre pour ce moyen et ce rythme (borné par le terrain et la route). */
function kmhSurTerre(t: TronconDeVoyage, moyen: Moyen, rythme: Pace): { rythme: Pace; kmh: number } {
  const tenu = t.terrain ? rythmeTenu(rythme, t.terrain, t.kind === "road") : rythme;
  return { rythme: tenu, kmh: vitesseDuMoyen(tenu, moyen) };
}

/**
 * Faire demi-tour : retour vers le dernier lieu passé. Au départ d'un lieu
 * (aucun km fait sur le tronçon), le voyage s'arrête là : `{ surPlace }`.
 */
export function demiTour(v: Voyage, names: ReadonlyMap<string, string>): { voyage: Voyage } | { surPlace: string } | { refus: RefusDeDetour } {
  const t = v.troncons[v.index];
  if (!t) return { refus: "lieu_inconnu" };
  if (t.kind === "sea" && v.kmFaits > 0) return { refus: "en_mer" };
  if (v.kmFaits === 0) return { surPlace: t.from };
  const retour = inverse(t, names);
  return {
    voyage: reparti({ ...v, destinationSiteId: retour.to, destinationName: retour.toName, troncons: [retour], index: 0, kmFaits: t.km - v.kmFaits }),
  };
}

/** Heures écoulées pour un tronçon partiel (la marche ne prend que 8 heures sur 24). */
const ecoule = (t: TronconDeVoyage, km: number) => (km / t.kmh) * (t.kind === "sea" ? 1 : 24 / HEURES_DE_MARCHE);

/**
 * Changer de cap : un nouveau lieu, depuis l'endroit où l'on est. Le moteur
 * compare repartir en arrière ou finir le tronçon, puis prend le plus court.
 */
export function nouveauCap(
  v: Voyage,
  p: { world: AbstractWorld; destinationSiteId: string; destinationName: string; options: OptionsDeVoyage; names: ReadonlyMap<string, string>; ciels?: Ciels; /** V5-15 : le passage devant est fermé ; on ne finit pas ce tronçon, et la même destination peut se viser par ailleurs. */ devantFerme?: boolean }
): { voyage: Voyage } | { refus: RefusDeDetour } {
  const t = v.troncons[v.index];
  if (!t) return { refus: "lieu_inconnu" };
  if (p.destinationSiteId === v.destinationSiteId && !p.devantFerme) return { refus: "meme_cap" };
  if (t.kind === "sea" && v.kmFaits > 0) return { refus: "en_mer" };

  const ouvrir = (depuis: string) => {
    if (depuis === p.destinationSiteId) return { troncons: [] as TronconDeVoyage[], heures: 0 };
    const it = itineraire(p.world, depuis, p.destinationSiteId, p.options);
    if (!it.ok) return it.raison;
    const suite = ouvrirVoyage({ itineraire: it, originSiteId: depuis, destinationName: p.destinationName, names: p.names, moyen: v.moyen, ...(p.ciels ? { ciels: p.ciels } : {}) });
    return { troncons: suite.troncons, heures: it.heuresEcoulees };
  };

  type Choix = { troncons: TronconDeVoyage[]; kmFaits: number; heures: number };
  const candidats: Choix[] = [];
  if (v.kmFaits === 0) {
    const r = ouvrir(t.from);
    if (typeof r === "string") return { refus: r };
    if (r.troncons.length === 0) return { refus: "meme_lieu" };
    candidats.push({ troncons: r.troncons, kmFaits: 0, heures: r.heures });
  } else {
    const arriere = ouvrir(t.from);
    if (typeof arriere !== "string") candidats.push({ troncons: [inverse(t, p.names), ...arriere.troncons], kmFaits: t.km - v.kmFaits, heures: ecoule(t, v.kmFaits) + arriere.heures });
    const avant = p.devantFerme ? "hors_reseau" : ouvrir(t.to);
    if (typeof avant !== "string") candidats.push({ troncons: [t, ...avant.troncons], kmFaits: v.kmFaits, heures: ecoule(t, t.km - v.kmFaits) + avant.heures });
    if (candidats.length === 0) return { refus: typeof arriere === "string" ? arriere : "hors_reseau" };
  }
  const choisi = candidats.reduce((a, b) => (b.heures < a.heures ? b : a));
  return { voyage: reparti({ ...v, destinationSiteId: p.destinationSiteId, destinationName: p.destinationName, troncons: choisi.troncons, index: 0, kmFaits: choisi.kmFaits }) };
}

/** Changer de moyen de transport : les tronçons de terre qui restent prennent la vitesse du nouveau moyen. */
export function changerDeMoyen(v: Voyage, moyen: Moyen, rythme: Pace | null): { voyage: Voyage } | { refus: RefusDeDetour } {
  const t = v.troncons[v.index];
  if (t?.kind === "sea" && v.kmFaits > 0) return { refus: "en_mer" };
  return { voyage: { ...v, moyen, troncons: recalculer(v, moyen, rythme) } };
}

/** Changer de rythme : même moyen, nouvelle allure, toujours bornée par le terrain. */
export function changerDeRythme(v: Voyage, rythme: Pace): Voyage {
  return { ...v, troncons: recalculer(v, v.moyen, rythme) };
}

function recalculer(v: Voyage, moyen: Moyen, rythme: Pace | null): TronconDeVoyage[] {
  return v.troncons.map((t, k) => {
    if (k < v.index || t.kind === "sea") return t;
    // Sans rythme écrit, chacun garde l'allure choisie au départ (le rythme tenu ne dépasse jamais le choisi).
    return { ...t, ...kmhSurTerre(t, moyen, rythme ?? rythmeChoisi(v)) };
  });
}

/** Le rythme choisi au départ : le plus rapide tenu sur le voyage (le terrain ne fait que le brider). */
function rythmeChoisi(v: Voyage): Pace {
  const ordre: Pace[] = ["slow", "normal", "fast"];
  return v.troncons.reduce<Pace>((m, t) => (t.rythme && ordre.indexOf(t.rythme) > ordre.indexOf(m) ? t.rythme : m), "slow");
}
