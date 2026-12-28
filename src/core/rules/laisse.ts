/**
 * V4-247 (Duel forcé) — « elle ne peut pas s'éloigner volontairement à plus de 9 m de vous ». Le porteur d'un effet
 * en laisse (`leash_m`, la marque `en_laisse` sur sa ligne) ne finit pas un pas volontaire plus loin de la source que
 * la laisse ; déjà au-delà (poussé, téléporté), il ne s'en éloigne pas davantage. Un déplacement forcé n'est pas borné.
 */
import { distance, type Point } from "./geometry";

export const MARQUE_EN_LAISSE = "en_laisse";

/** La plus grande distance à la source que ce pas peut atteindre : la laisse, ou la distance du départ s'il est déjà au-delà. */
function limiteDuPas(depart: Point, ancre: Point, rayonM: number): number {
  return Math.max(rayonM, distance(depart, ancre));
}

/** Le pas sort-il de la laisse ? */
export function horsDeLaLaisse(depart: Point, arrivee: Point, ancre: Point, rayonM: number): boolean {
  return distance(arrivee, ancre) > limiteDuPas(depart, ancre, rayonM) + 1e-9;
}

/**
 * Le pas borné par la laisse : l'arrivée si elle tient, sinon le dernier point du trajet (en ligne droite) qui tient
 * encore. La distance à la source le long d'un segment est convexe : les points qui tiennent forment un seul morceau,
 * qui commence au départ ; on en cherche le bout par dichotomie.
 */
export function bornerALaLaisse(depart: Point, arrivee: Point, ancre: Point, rayonM: number): Point {
  if (!horsDeLaLaisse(depart, arrivee, ancre, rayonM)) return arrivee;
  const limite = limiteDuPas(depart, ancre, rayonM);
  const sur = (t: number): Point => ({ x: depart.x + (arrivee.x - depart.x) * t, y: depart.y + (arrivee.y - depart.y) * t });
  let bas = 0;
  let haut = 1;
  for (let i = 0; i < 40; i++) {
    const milieu = (bas + haut) / 2;
    if (distance(sur(milieu), ancre) <= limite + 1e-9) bas = milieu;
    else haut = milieu;
  }
  return sur(bas);
}
