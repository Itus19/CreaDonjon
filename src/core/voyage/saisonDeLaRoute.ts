import type { CalendarConfig } from "../calendar/types";
import type { GameTime } from "../rules/scene";
import { climatDeLaPartie, climateOf, DEFAULT_WORLD_CLIMATE, zSettlementClimate, type Climate } from "../weather/climate";
import { directionDuVent } from "../weather/front";
import { scenePhase } from "../weather/sceneWeather";
import { weatherAt, type Weather, type Wind } from "../weather/weather";
import type { Biome } from "../worldgen/biomes";
import { seedForGame } from "../worldgen/gameSeed";
import { deriveSeed } from "../worldgen/seed";
import type { AbstractWorld } from "../worldgen/world";
import type { TronconDeVoyage, Voyage } from "./etat";
import { capDuTroncon, cielDuTroncon } from "./etapes";

/**
 * V5-15 (specs/meteo.md §13) — ce que la saison fait à la route : le col que
 * la neige ferme, le gué que la crue coupe et que le gel rend, le navire que
 * le vent pousse ou retient. Des lectures du climat et du ciel, jamais une
 * couche de plus dans l'histoire : rien n'est gardé. Fonctions pures.
 */

export interface SaisonDeLaRoute {
  calendrier: CalendarConfig;
  /** `table_settings.world_seed` ; 0 : aucune. */
  graineDePartie: number;
}

/** Le climat et la graine du ciel à un endroit du tronçon ; `null` sur un vieux voyage sans ciel. */
function climatIci(t: TronconDeVoyage, km: number, s: SaisonDeLaRoute): { climate: Climate; seed: number } | null {
  const ciel = cielDuTroncon(t, km);
  if (!ciel) return null;
  const lu = zSettlementClimate.safeParse(ciel.climate ?? {});
  const climate = climatDeLaPartie(climateOf({ biome: ciel.biome as Biome, ...(lu.success ? { climate: lu.data } : {}) }, DEFAULT_WORLD_CLIMATE), s.graineDePartie);
  return { climate, seed: deriveSeed(seedForGame(s.graineDePartie, ciel.seed), "meteo") };
}

/** Le temps qu'il fait à un endroit du tronçon : le même calcul que la scène. */
export function tempsEnRoute(t: TronconDeVoyage, km: number, moment: Pick<GameTime, "day" | "hour">, s: SaisonDeLaRoute): Weather | null {
  const ici = climatIci(t, km, s);
  return ici && weatherAt({ climate: ici.climate, phase: scenePhase(moment.day, s.calendrier, ici.climate.latitude), absoluteDay: moment.day, hour: moment.hour, seed: ici.seed });
}

/** Un col : à cette altitude, la neige de l'hiver tient et personne ne la déblaie. Choix maison. */
const COL_M = 1_200;
/** Sous cette normale de saison, la neige tient au col. */
const NEIGE_QUI_TIENT_C = -4;
/** La rivière prend quand les huit derniers midis font en moyenne moins que cela. */
const GEL_C = -6;
const JOURS_DE_GEL = 8;
/** La crue : ce qu'il est tombé en trois jours, relevé quatre fois par jour. */
const JOURS_DE_PLUIE = 3;
const RELEVES = [2, 8, 14, 20] as const;
const PLUIE: Partial<Record<Weather["precipitation"], number>> = { rain: 1, downpour: 2, thunderstorm: 2 };
const CRUE = 8;

/** Les cols d'un tronçon : on monte au-dessus de `COL_M`, puis on redescend. Une ville d'altitude n'est pas derrière un col : son chemin est battu. */
function colsDuTroncon(t: TronconDeVoyage): { km: number; fin: number }[] {
  const etapes = t.etapes ?? [];
  const haut = (k: number) => (etapes[k]?.climate.elevation_m ?? 0) >= COL_M;
  return etapes.flatMap((e, k) => {
    if (k === 0 || !haut(k) || haut(k - 1)) return [];
    const fin = etapes.find((_, j) => j > k && !haut(j));
    return fin ? [{ km: e.km, fin: fin.km }] : [];
  });
}

/** La neige ferme-t-elle ce col ce jour-là ? Là où elle tient toute l'année, on passe sur un chemin battu : rien ne s'ouvre ni ne se ferme. */
function neigeAuCol(t: TronconDeVoyage, km: number, jour: number, s: SaisonDeLaRoute): boolean {
  const ici = climatIci(t, km, s);
  const phase = ici && scenePhase(jour, s.calendrier, ici.climate.latitude);
  if (!ici || phase === null) return false;
  const { meanTempC, seasonalAmplitudeC } = ici.climate;
  return meanTempC - seasonalAmplitudeC * Math.cos(2 * Math.PI * phase) <= NEIGE_QUI_TIENT_C && meanTempC + seasonalAmplitudeC > NEIGE_QUI_TIENT_C;
}

/** La rivière est-elle prise par la glace à ce gué ? On la traverse alors à pied. */
export function riviereGelee(t: TronconDeVoyage, km: number, jour: number, s: SaisonDeLaRoute): boolean {
  let somme = 0;
  for (let k = 0; k < JOURS_DE_GEL; k++) {
    const w = tempsEnRoute(t, km, { day: Math.max(0, jour - k), hour: 12 }, s);
    if (!w) return false;
    somme += w.temperatureC;
  }
  return somme / JOURS_DE_GEL <= GEL_C;
}

function riviereEnCrue(t: TronconDeVoyage, km: number, jour: number, s: SaisonDeLaRoute): boolean {
  let tombe = 0;
  for (let k = 1; k <= JOURS_DE_PLUIE; k++) for (const hour of RELEVES) tombe += PLUIE[tempsEnRoute(t, km, { day: Math.max(0, jour - k), hour }, s)?.precipitation ?? "none"] ?? 0;
  return tombe >= CRUE && !riviereGelee(t, km, jour, s);
}

/** On s'arrête un peu avant l'obstacle : qui rebrousse chemin l'a donc derrière soi. */
const RECUL_KM = 0.2;
/** Où l'on se retrouve, passé l'obstacle de force. */
export const PASSE_KM = RECUL_KM + 0.1;

export interface Fermeture {
  genre: "neige" | "crue";
  /** Où l'on s'arrête, juste devant. */
  km: number;
}

/** Le premier passage fermé devant soi sur ce tronçon, ce jour-là. */
export function fermetureDevant(t: TronconDeVoyage, kmFaits: number, jour: number, s: SaisonDeLaRoute): Fermeture | null {
  if (t.kind === "sea") return null;
  const obstacles = [...colsDuTroncon(t).map(({ km }) => ({ genre: "neige" as const, km })), ...(t.gues ?? []).map((km) => ({ genre: "crue" as const, km }))].filter((o) => o.km >= kmFaits - 0.05).sort((a, b) => a.km - b.km);
  const f = obstacles.find((o) => (o.genre === "neige" ? neigeAuCol : riviereEnCrue)(t, o.km, jour, s));
  return f ? { genre: f.genre, km: Math.max(kmFaits, f.km - RECUL_KM) } : null;
}

/** La force du vent, puis ce que lui ajoute (ou retire) le cap. Choix maison, une traversée moyenne garde la vitesse du SRD. */
const VOILE: Record<Wind, readonly [number, number]> = { calm: [0.6, 0], breeze: [1, 0.2], wind: [1.15, 0.35], gale: [1.1, 0.4] };
/** Dans la neige du col, on fait trois fois moins de chemin. */
const ALLURE_DANS_LA_NEIGE = 1 / 3;

/** Ce que le ciel fait à la vitesse : le vent en mer, la neige au col pour qui l'a forcé. 1 : rien. */
export function allureDuTemps(t: TronconDeVoyage, km: number, moment: Pick<GameTime, "day" | "hour">, s: SaisonDeLaRoute): number {
  if (t.kind !== "sea") {
    return colsDuTroncon(t).some((c) => c.km <= km && km < c.fin) && neigeAuCol(t, km, moment.day, s) ? ALLURE_DANS_LA_NEIGE : 1;
  }
  const front = climatIci(t, km, s)?.climate.front;
  const cap = capDuTroncon(t);
  if (!front || cap === null) return 1; // Une carte sans vents : la vitesse du SRD, comme avant.
  const [force, duCap] = VOILE[tempsEnRoute(t, km, moment, s)?.wind ?? "breeze"];
  return force + duCap * Math.cos(((directionDuVent(front, moment.day + moment.hour / 24) - cap) * Math.PI) / 180);
}

/** Le premier passage fermé d'un voyage qui commence, au jour où l'on y sera à peu près. */
function premierFerme(v: Voyage, jour: number, s: SaisonDeLaRoute): { troncon: TronconDeVoyage; genre: Fermeture["genre"] } | null {
  let heures = 0;
  for (let k = v.index; k < v.troncons.length; k++) {
    const t = v.troncons[k]!;
    const depuis = k === v.index ? v.kmFaits : 0;
    const f = fermetureDevant(t, depuis, jour + Math.floor(heures / 24), s);
    if (f) return { troncon: t, genre: f.genre };
    heures += ((t.km - depuis) / t.kmh) * (t.kind === "sea" ? 1 : 3);
  }
  return null;
}

const memeLien = (l: { a: string; b: string; kind: string }, t: TronconDeVoyage) => l.kind === t.kind && ((l.a === t.from && l.b === t.to) || (l.a === t.to && l.b === t.from));

/** Combien de passages fermés on cherche à contourner avant de prendre la route telle qu'elle est. */
const DETOURS_MAX = 4;
/** Un détour plus long que cela ne se prend pas d'office : mieux vaut attendre au pied du col, et c'est au personnage d'en décider. */
const DETOUR_TROP_LONG = 3;
const heuresDe = (v: Voyage): number => v.troncons.slice(v.index).reduce((n, t) => n + (t.km / t.kmh) * (t.kind === "sea" ? 1 : 3), 0);

export interface CheminOuvert<T> {
  choix: T;
  /** Les passages fermés qu'on contourne. */
  evites: { de: string; vers: string; genre: Fermeture["genre"] }[];
  /** Le passage fermé qui reste sur le chemin : aucun autre ne mène là. */
  reste: { de: string; vers: string; genre: Fermeture["genre"] } | null;
}

/**
 * Le chemin que la saison laisse ouvert : `calculer` rend un voyage pour une
 * carte ; tant qu'un passage y est fermé, on recommence sans ce lien. Si plus
 * rien ne mène à destination, on garde le premier chemin, et son obstacle.
 */
export function cheminOuvert<T extends { voyage: Voyage }>(world: AbstractWorld, jour: number, s: SaisonDeLaRoute, calculer: (w: AbstractWorld) => T | null): CheminOuvert<T> | null {
  const premier = calculer(world);
  if (!premier) return null;
  const evites: CheminOuvert<T>["evites"] = [];
  const dit = (f: { troncon: TronconDeVoyage; genre: Fermeture["genre"] }) => ({ de: f.troncon.from, vers: f.troncon.to, genre: f.genre });
  let choix: T | null = premier;
  let monde = world;
  for (let k = 0; choix && k <= DETOURS_MAX; k++) {
    const f = premierFerme(choix.voyage, jour, s);
    if (!f && heuresDe(choix.voyage) <= heuresDe(premier.voyage) * DETOUR_TROP_LONG) return { choix, evites, reste: null };
    if (!f) break;
    evites.push(dit(f));
    const sans = <L extends { a: string; b: string; kind: string }>(liens: readonly L[]) => liens.filter((l) => !memeLien(l, f.troncon));
    monde = { ...monde, links: sans(monde.links), ...(monde.travelLinks ? { travelLinks: sans(monde.travelLinks) } : {}) };
    choix = calculer(monde);
  }
  return { choix: premier, evites: [], reste: evites[0] ?? null };
}
