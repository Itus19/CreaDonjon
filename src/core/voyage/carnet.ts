import { DAY_MINUTES } from "../rules/scene";
import type { Weather } from "../weather/weather";
import { MARQUES_DU_VOYAGE, TEMPS_DU_VOYAGE_FR } from "../../i18n/plume/routeFr";
import { JOURNEES_AU_CARNET, TEMPS_DU_VOYAGE, type JourneeDeRoute, type TempsDuVoyage } from "./etat";
import { TERRAIN_FR } from "./phrases";
import { typeImprevu } from "./imprevus";

/**
 * V4-315 — Le carnet de route : un jour par ligne, tenu par le moteur pendant
 * le voyage (`Voyage.carnet`). À l'arrivée, il donne le détail jour par jour et
 * de quoi raconter tout le voyage en trois phrases. Fonctions pures.
 */
export function tempsDuJour(w: Pick<Weather, "precipitation" | "sky" | "fog">): TempsDuVoyage {
  if (w.precipitation === "snow" || w.precipitation === "sleet") return "neige";
  if (w.precipitation !== "none") return "pluie";
  return w.fog || w.sky === "cloudy" || w.sky === "overcast" ? "gris" : "beau";
}

/** Ce qui reste d'un voyage, du plus fort au plus faible ; un signe ou un détour se retient à peine. */
const FORCE: Readonly<Record<string, number>> = { hostile: 5, decouverte: 4, rencontre: 3, obstacle: 2, egarement: 2, intemperie: 1 };
const force = (cle: string | undefined) => (cle !== undefined && MARQUES_DU_VOYAGE[cle] ? (FORCE[typeImprevu(cle)?.genre ?? ""] ?? 0) : -1);

/** Ajoute un pas de route ; deux pas du même jour ne font qu'une ligne. */
export function noterLaRoute(carnet: readonly JourneeDeRoute[], pas: JourneeDeRoute): JourneeDeRoute[] {
  const derniere = carnet.at(-1);
  if (derniere?.jour !== pas.jour) {
    const suite = [...carnet, pas];
    // Le premier jour dit quand le voyage a commencé : il ne s'efface pas.
    return suite.length > JOURNEES_AU_CARNET ? [suite[0]!, ...suite.slice(1 - JOURNEES_AU_CARNET)] : suite;
  }
  const temps = [derniere.temps, pas.temps].filter((t) => t !== undefined).sort((a, b) => TEMPS_DU_VOYAGE.indexOf(b) - TEMPS_DU_VOYAGE.indexOf(a))[0];
  const marque = force(pas.marque) > force(derniere.marque) ? pas.marque : derniere.marque;
  return [...carnet.slice(0, -1), { jour: derniere.jour, minutes: derniere.minutes + pas.minutes, terrain: pas.terrain, ...(temps ? { temps } : {}), ...(marque ? { marque } : {}) }];
}

export interface BilanDuVoyage {
  /** Du premier au dernier jour, haltes comprises. */
  jours: number;
  /** Le temps d'au moins la moitié des journées ; `null` : il a changé. */
  temps: TempsDuVoyage | null;
  /** Ce qu'on retient : le nom de la chose, et le jour du voyage où elle est arrivée. */
  marquant: { rang: number; quoi: string } | null;
}

export function bilanDuVoyage(carnet: readonly JourneeDeRoute[], jourDArrivee: number): BilanDuVoyage | null {
  const premier = carnet[0];
  if (!premier) return null;
  const compte = (t: TempsDuVoyage) => carnet.filter((j) => j.temps === t).length;
  const temps = TEMPS_DU_VOYAGE.find((t) => compte(t) * 2 >= carnet.length) ?? null;
  const fort = carnet.reduce<JourneeDeRoute | null>((a, j) => (force(j.marque) > Math.max(0, force(a?.marque)) ? j : a), null);
  return { jours: jourDArrivee - premier.jour + 1, temps, marquant: fort ? { rang: fort.jour - premier.jour + 1, quoi: MARQUES_DU_VOYAGE[fort.marque!]! } : null };
}

/** Le détail, une ligne par jour : « Jour 3 : 8 h, forêt, pluie ; des brigands en travers du chemin. » */
export function lignesDuCarnet(carnet: readonly JourneeDeRoute[]): string[] {
  const debut = carnet[0]?.jour ?? 0;
  return carnet.map((j) => {
    const duree = j.minutes >= DAY_MINUTES ? `${Math.round(j.minutes / DAY_MINUTES)} j` : j.minutes >= 60 ? `${Math.round(j.minutes / 60)} h` : `${j.minutes} min`;
    const marque = j.marque ? MARQUES_DU_VOYAGE[j.marque] : undefined;
    return `Jour ${j.jour - debut + 1} : ${[duree, j.terrain ? TERRAIN_FR[j.terrain] : "en mer", ...(j.temps ? [TEMPS_DU_VOYAGE_FR[j.temps]] : [])].join(", ")}${marque ? ` ; ${marque}` : ""}.`;
  });
}
