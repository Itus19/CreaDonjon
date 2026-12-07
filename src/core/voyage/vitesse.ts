import { PACES, TERRAIN_RULES, type Pace, type TravelTerrain } from "./terrain";

/**
 * V3.2-224 — Les vitesses de voyage du SRD 5.2.1 (« Travel Pace »,
 * « Vehicles », « Airborne and Waterborne Vehicles »), en kilomètres.
 * Fonctions pures.
 */

export const KM_PAR_MILLE = 1.609;

/** Milles par heure de chaque rythme : rapide 4, normal 3, lent 2 (30, 24 et 18 milles pour 8 heures). */
export const MILES_PER_HOUR: Record<Pace, number> = { slow: 2, normal: 3, fast: 4 };

/** Une journée de marche : 8 heures. Au-delà, c'est un voyage prolongé (`extendedTravelDc`). */
export const HEURES_DE_MARCHE = 8;

/** Les navires du SRD et leur vitesse en milles par heure ; un navire vogue jour et nuit avec son équipage. */
export const SHIPS = { sailing_ship: 2, galley: 4, longship: 3, keelboat: 1, warship: 2.5 } as const;
export type Ship = keyof typeof SHIPS;
/** Le navire qu'on trouve par défaut au port pour un passage. */
export const NAVIRE_PAR_DEFAUT: Ship = "sailing_ship";

export type Moyen = "pied" | "monture" | "charrette";

/**
 * Le rythme réellement tenu sur un tronçon : celui que la personne qui joue
 * a choisi, borné par le terrain ; une bonne route (`road`) monte le maximum
 * d'un cran (« Good Roads »), un sentier non.
 */
export function rythmeTenu(choisi: Pace, terrain: TravelTerrain, route: boolean): Pace {
  const max = PACES.indexOf(TERRAIN_RULES[terrain].maxPace) + (route ? 1 : 0);
  return PACES[Math.min(PACES.indexOf(choisi), Math.min(max, PACES.length - 1))];
}

export function kmParHeure(rythme: Pace): number {
  return MILES_PER_HOUR[rythme] * KM_PAR_MILLE;
}

export function kmParHeureEnMer(navire: Ship = NAVIRE_PAR_DEFAUT): number {
  return SHIPS[navire] * KM_PAR_MILLE;
}

/**
 * Une monture va deux fois plus vite pendant une heure, puis doit se reposer
 * (repos court ou long) : sur une journée, une heure de distance en plus.
 * Une charrette suit le rythme choisi comme à pied (« Vehicles »).
 */
export function kmDuJour(rythme: Pace, moyen: Moyen, heures = HEURES_DE_MARCHE): number {
  const bonus = moyen === "monture" && heures > 0 ? 1 : 0;
  return (heures + bonus) * kmParHeure(rythme);
}

/**
 * V3.2-235 — La vitesse d'un moyen de transport sur terre, en km/h, au rythme
 * tenu : la monture compte son heure doublée étalée sur la journée, la
 * charrette va comme à pied. Une seule formule pour l'itinéraire, le départ
 * et un changement de moyen en route.
 */
export function vitesseDuMoyen(rythme: Pace, moyen: Moyen): number {
  return kmDuJour(rythme, moyen) / HEURES_DE_MARCHE;
}

/** « Extended Travel » : chaque heure au-delà de 8, JS de Constitution DD 10 + heures en trop ; échec, un niveau d'épuisement. */
export function extendedTravelDc(heureDeMarche: number): number | null {
  return heureDeMarche > HEURES_DE_MARCHE ? 10 + (heureDeMarche - HEURES_DE_MARCHE) : null;
}
