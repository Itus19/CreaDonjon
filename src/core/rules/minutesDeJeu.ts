/** Le temps du jeu en minutes absolues, que lisent les afflictions (V4-94) et la dépendance (V4-218). */
export const MINUTES_PAR_JOUR = 1440;
const HEURE_DE_L_AUBE = 6;
export function minuteDeJeu(t: { day: number; hour: number; minute: number }): number {
  return t.day * MINUTES_PAR_JOUR + t.hour * 60 + t.minute;
}
/** Le prochain minuit strictement après `m`. */
export function prochainMinuit(m: number): number {
  return (Math.floor(m / MINUTES_PAR_JOUR) + 1) * MINUTES_PAR_JOUR;
}
/** La prochaine aube (6 h) strictement après `m`. */
export function prochaineAube(m: number): number {
  const aube = Math.floor(m / MINUTES_PAR_JOUR) * MINUTES_PAR_JOUR + HEURE_DE_L_AUBE * 60;
  return aube > m ? aube : aube + MINUTES_PAR_JOUR;
}
