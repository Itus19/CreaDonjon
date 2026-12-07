import type { CalendarConfig } from "./types";

/**
 * Calendrier d'un monde tant que rien n'est réglé : jamais présenté comme
 * « le » calendrier officiel d'un monde, un point de départ à renommer.
 *
 * V3.2-184 (retour de l'auteur, 7 décembre 2026) : les jours, mois et saisons
 * usuels (lundi, décembre, hiver) plutôt que le calendrier républicain, qui
 * reste un modèle au choix. Un monde qui n'a jamais enregistré son calendrier
 * passe donc au grégorien ; un monde qui l'a enregistré ne change pas.
 * Domaine public seulement (CLAUDE.md : aucun nom emprunté à un calendrier
 * sous licence).
 */
const GREGORIAN_MONTHS: [string, number][] = [
  ["Janvier", 31], ["Février", 28], ["Mars", 31], ["Avril", 30], ["Mai", 31], ["Juin", 30],
  ["Juillet", 31], ["Août", 31], ["Septembre", 30], ["Octobre", 31], ["Novembre", 30], ["Décembre", 31],
];

/** Grégorien sans année bissextile : le calendrier du monde n'en connaît pas. Le 1er janvier de l'an 0 est un lundi. */
export const GREGORIAN_CALENDAR: CalendarConfig = {
  months: GREGORIAN_MONTHS.map(([name, days]) => ({ name, days })),
  weekdays: ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"].map((name) => ({ name })),
  eras: [],
  currentDate: null,
  weekdayEpoch: 0,
  coldestMonth: 1,
};

/** Républicain français (aboli en 1805, domaine public) : l'ancien défaut, garde en modèle. Décade de dix jours. */
export const REPUBLICAN_CALENDAR: CalendarConfig = {
  months: ["Vendémiaire", "Brumaire", "Frimaire", "Nivôse", "Pluviôse", "Ventôse", "Germinal", "Floréal", "Prairial", "Messidor", "Thermidor", "Fructidor"].map((name) => ({ name, days: 30 })),
  weekdays: ["Primidi", "Duodi", "Tridi", "Quartidi", "Quintidi", "Sextidi", "Septidi", "Octidi", "Nonidi", "Décadi"].map((name) => ({ name })),
  eras: [],
  currentDate: null,
  // Retour utilisateur : "le 1er Vendémiaire de l'an 0 était un Primidi".
  weekdayEpoch: 0,
  // Nivôse (21 décembre - 19 janvier) : le calendrier républicain commence à l'équinoxe d'automne.
  coldestMonth: 4,
};

export const DEFAULT_CALENDAR: CalendarConfig = GREGORIAN_CALENDAR;
