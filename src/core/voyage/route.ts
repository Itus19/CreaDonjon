import { advanceTime, lightingAt, DAY_MINUTES, type GameTime } from "../rules/scene";
import type { Itineraire } from "./itineraire";
import type { Pace } from "./terrain";
import type { TronconDeVoyage, Voyage } from "./etat";
export { zTronconDeVoyage, zVoyage, type TronconDeVoyage, type Voyage } from "./etat";
import { cielDuTroncon } from "./etapes";
import { HEURES_DE_MARCHE, kmParHeureEnMer, extendedTravelDc, vitesseDuMoyen, type Moyen } from "./vitesse";

/**
 * V3.2-225 (ADR 0139) — Le voyage en cours, gardé dans la scène
 * (`scene.voyage`, JSON de `scene_states`, aucune migration), et le pas de
 * route : un tour fait avancer le voyage heure par heure jusqu'au soir, à la
 * nuit, au premier imprévu ou à l'arrivée. Fonctions pures.
 */

export type ArretDeRoute = "soir" | "nuit" | "imprevu" | "relais" | "ferme" | "arrivee";

const enMinutes = (t: GameTime) => t.day * DAY_MINUTES + t.hour * 60 + t.minute;

/** Le voyage qui commence, d'après un itinéraire calculé (V3.2-224). */
export function ouvrirVoyage(p: {
  itineraire: Extract<Itineraire, { ok: true }>;
  originSiteId: string;
  destinationName: string;
  names: ReadonlyMap<string, string>;
  moyen: Moyen;
  /** V3.2-228 — le ciel de chaque ville (biome, climat, graine), pour la météo de la route. */
  ciels?: ReadonlyMap<string, { biome: string; climate?: Record<string, unknown>; seed: number }>;
}): Voyage {
  const troncons = p.itineraire.troncons.map((t) => {
    const kmh = t.kind === "sea" ? kmParHeureEnMer() : vitesseDuMoyen(t.rythme ?? "normal", p.moyen);
    const from = p.ciels?.get(t.from);
    const to = p.ciels?.get(t.to);
    return { from: t.from, to: t.to, toName: p.names.get(t.to) ?? t.to, kind: t.kind, km: t.km, terrain: t.terrain, rythme: t.rythme, kmh, ...(from && to ? { ciel: { from, to } } : {}) };
  });
  const last = troncons[troncons.length - 1];
  return {
    originSiteId: p.originSiteId,
    destinationSiteId: last.to,
    destinationName: p.destinationName,
    moyen: p.moyen,
    troncons,
    index: 0,
    kmFaits: 0,
    minutesCeJour: 0,
    derniereMarche: null,
    arret: "depart",
  };
}

export interface PasDeRoute {
  voyage: Voyage;
  /** Minutes passées en route ce tour. */
  minutes: number;
  arret: ArretDeRoute;
  /** Les villes traversées en chemin (ni le départ, ni l'arrivée). */
  traversees: string[];
  /** Les heures de marche au-delà de 8 (9, 10…) qui demandent un JS de Constitution, avec leur DD. */
  heuresProlongees: { heure: number; dd: number }[];
  /** L'heure de l'arrêt. */
  fin: GameTime;
}

export type EffetImprevu = { arret: true } | { retardMinutes: number };

export interface OptionsDuPas {
  /** Marche forcée : passer les 8 heures et marcher de nuit. */
  forcer: boolean;
  /**
   * V3.2-226 — un imprévu tombe-t-il à la fin de cette heure de route ? Il
   * arrête la route, ou la retarde (un détour, une averse : du temps sans
   * distance). Absent : aucun imprévu.
   */
  imprevu?: (fin: GameTime, troncon: TronconDeVoyage, kmFaits: number) => EffetImprevu | null;
  /**
   * V4-214 — un relais fait-il étape sur l'heure qui vient de passer (`de` à `a`,
   * en km du tronçon) ? Rend où il se trouve. Jamais demandé en marche forcée.
   */
  etape?: (troncon: TronconDeVoyage, de: number, a: number, minutesCeJour: number) => number | null;
  /** Plafond d'un tour : une semaine (une traversée en mer se fait d'un trait, au port ou à l'imprévu). */
  maxMinutes?: number;
  /**
   * V4-92 — combien compte une minute de marche sur ce tronçon pour la
   * journée de voyage : 2 en haute altitude (`milieu.ts`), 1 sinon. Absent : 1.
   */
  facteurDeMarche?: (troncon: TronconDeVoyage, kmFaits: number) => number;
  /** V5-15 — ce que la saison ferme devant soi sur ce tronçon : où (en km). La marche forcée n'y change rien. */
  ferme?: (troncon: TronconDeVoyage, kmFaits: number, maintenant: GameTime) => number | null;
  /** V5-15 — ce que le vent (en mer) ou la neige (au col) fait à la vitesse, à cette heure. Absent : 1. */
  allure?: (troncon: TronconDeVoyage, kmFaits: number, maintenant: GameTime) => number;
}

/**
 * Un pas de route. Sur terre, la journée de marche dure 8 heures et
 * s'arrête à la nuit ; la marche forcée passe outre (chaque heure en trop
 * demande un JS de Constitution, lancé par le serveur). En mer, le navire
 * vogue jour et nuit : seul un imprévu ou le port arrête le pas.
 */
export function avancerLaRoute(voyage: Voyage, maintenant: GameTime, options: OptionsDuPas): PasDeRoute {
  const max = options.maxMinutes ?? 7 * DAY_MINUTES;
  let v: Voyage = { ...voyage };
  if (v.derniereMarche && enMinutes(maintenant) - enMinutes(v.derniereMarche) >= HEURES_DE_MARCHE * 60) v = { ...v, minutesCeJour: 0 };
  let time = maintenant;
  let minutes = 0;
  const traversees: string[] = [];
  const heuresProlongees: { heure: number; dd: number }[] = [];
  let arret: ArretDeRoute | null = null;

  while (arret === null) {
    const t = v.troncons[v.index];
    const enMer = t.kind === "sea";
    // Même forcée, une marche s'arrête après une journée entière sans repos.
    if (!enMer && options.forcer && v.minutesCeJour >= DAY_MINUTES) {
      arret = "soir";
      break;
    }
    if (!enMer && !options.forcer) {
      if (v.minutesCeJour >= HEURES_DE_MARCHE * 60) {
        arret = "soir";
        break;
      }
      if (lightingAt(time) === "dark") {
        arret = "nuit";
        break;
      }
    }
    if (minutes >= max) {
      arret = "soir";
      break;
    }
    const barriere = options.ferme?.(t, v.kmFaits, time) ?? null;
    if (barriere !== null && barriere - v.kmFaits < 0.05) {
      arret = "ferme";
      break;
    }
    const kmh = t.kmh * (options.allure?.(t, v.kmFaits, time) ?? 1);
    const resteKm = t.km - v.kmFaits;
    const pourFinir = Math.max(1, Math.ceil((resteKm / kmh) * 60));
    const jusquaLaBarriere = barriere === null ? 60 : Math.max(1, Math.ceil(((barriere - v.kmFaits) / kmh) * 60));
    // Une heure au plus, et jamais au-delà de la 8e heure de marche sans marche forcée.
    // V4-92 : en haute altitude, chaque heure de marche en compte deux pour la journée.
    const facteur = enMer ? 1 : Math.max(1, options.facteurDeMarche?.(t, v.kmFaits) ?? 1);
    const avantSoir = enMer || options.forcer ? 60 : Math.max(1, Math.ceil((HEURES_DE_MARCHE * 60 - v.minutesCeJour) / facteur));
    const pas = Math.min(60, pourFinir, avantSoir, max - minutes, jusquaLaBarriere);
    time = advanceTime(time, pas);
    minutes += pas;
    const avant = v.minutesCeJour;
    if (!enMer) v = { ...v, minutesCeJour: v.minutesCeJour + Math.round(pas * facteur), derniereMarche: time };
    // Chaque heure de marche entamée au-delà de la 8e, une fois.
    for (let h = Math.floor(avant / 60) + 1; h * 60 <= v.minutesCeJour; h++) {
      const dd = extendedTravelDc(h);
      if (dd !== null) heuresProlongees.push({ heure: h, dd });
    }
    if (pas === pourFinir) {
      if (v.index === v.troncons.length - 1) {
        v = { ...v, kmFaits: t.km };
        arret = "arrivee";
        break;
      }
      traversees.push(t.to);
      v = { ...v, index: v.index + 1, kmFaits: 0 };
    } else {
      const de = v.kmFaits;
      v = { ...v, kmFaits: Math.min(t.km, barriere ?? t.km, de + (kmh * pas) / 60) };
      const etape = enMer || options.forcer ? null : (options.etape?.(t, de, v.kmFaits, v.minutesCeJour) ?? null);
      if (etape !== null) {
        v = { ...v, kmFaits: etape };
        arret = "relais";
        break;
      }
    }
    const effet = options.imprevu?.(time, v.troncons[v.index], v.kmFaits) ?? null;
    if (effet && "arret" in effet) arret = "imprevu";
    else if (effet && effet.retardMinutes > 0) {
      time = advanceTime(time, effet.retardMinutes);
      minutes += effet.retardMinutes;
      if (v.troncons[v.index].kind !== "sea") v = { ...v, minutesCeJour: v.minutesCeJour + effet.retardMinutes, derniereMarche: time };
    }
  }

  return { voyage: { ...v, arret: arret === "arrivee" ? null : arret }, minutes, arret, traversees, heuresProlongees, fin: time };
}

/** Ce qui reste à faire, en km. */
export function kmRestants(voyage: Voyage): number {
  return voyage.troncons.slice(voyage.index).reduce((n, t) => n + t.km, 0) - voyage.kmFaits;
}

export function rythmeDuVoyage(voyage: Voyage): Pace | null {
  return voyage.troncons[voyage.index]?.rythme ?? null;
}

/** V3.2-228 — le ciel de l'endroit où l'on est sur la route (`cielDuTroncon`). */
export function cielDeLaRoute(voyage: Voyage): { biome: string; climate?: Record<string, unknown>; seed: number } | null {
  const t = voyage.troncons[voyage.index];
  return t ? cielDuTroncon(t, voyage.kmFaits) : null;
}

/** V3.2-228 — la ville au bout du tronçon, si elle est à moins d'une heure de route. */
export function villeAPortee(voyage: Voyage): { siteId: string; name: string; km: number } | null {
  const t = voyage.troncons[voyage.index];
  if (!t) return null;
  const reste = t.km - voyage.kmFaits;
  return reste > 0 && reste <= t.kmh ? { siteId: t.to, name: t.toName, km: Math.max(1, Math.round(reste)) } : null;
}
