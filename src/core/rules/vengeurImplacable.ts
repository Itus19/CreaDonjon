import { MARQUE_IMMOBILISE } from "./objetsJetes";

/**
 * V4-197 (Vengeur implacable) — ce qu'une attaque d'Opportunité qui touche fait de plus quand la fiche de
 * l'assaillant le dit (`opportunity_hit.*`) : la cible prend la marque « Vitesse 0 » (elle tombe au début de son
 * prochain tour, donc couvre la fin du tour en cours), et l'assaillant peut se déplacer de la moitié de sa Vitesse
 * sans provoquer d'attaque d'Opportunité. Rend la marque à poser (ou rien) et la phrase du journal.
 */
export function suiteDeLOpportunite(p: {
  surLaTouche: { speedZero: boolean; moveHalf: boolean; vitesseMetres: number } | undefined;
  assaillant: string;
  cible: string;
  label?: string;
}): { marque: string | null; phrase: string | null } {
  const s = p.surLaTouche;
  if (!s || (!s.speedZero && !s.moveHalf)) return { marque: null, phrase: null };
  const nom = p.label ?? "Vengeur implacable";
  const demi = Math.floor((s.vitesseMetres / 2) * 10) / 10;
  const morceaux = [
    ...(s.speedZero ? [`la Vitesse de ${p.cible} tombe à 0 jusqu'à la fin du tour`] : []),
    ...(s.moveHalf && demi > 0 ? [`${p.assaillant} peut se déplacer de ${String(demi).replace(".", ",")} m sans provoquer d'attaque d'Opportunité`] : []),
  ];
  return { marque: s.speedZero ? MARQUE_IMMOBILISE : null, phrase: morceaux.length > 0 ? `${nom} : ${morceaux.join(" ; ")}.` : null };
}

/**
 * V4-197 (Vengeur implacable) — l'usage du tour posé sur l'assaillant, daté du tour EN COURS (celui de la cible) :
 * tant qu'il vaut, son déplacement ne provoque pas d'attaque d'Opportunité. Il ne déborde pas sur son propre tour.
 */
export const ONCE_SANS_OPPORTUNITE = "deplacement-sans-opportunite";

/**
 * V4-197 (Vengeur implacable) — le demi-déplacement se compte : l'usage vaut `<tour en cours>|<mètres restants>`.
 * `null` : rien de permis à ce tour (autre tour, ou jamais posé). Une valeur ancienne sans longueur vaut 0.
 */
export function demiDeplacementRestant(once: Readonly<Record<string, string>>, stamp: string): number | null {
  const v = once[ONCE_SANS_OPPORTUNITE];
  if (!v) return null;
  const [date, metres] = v.split("|");
  if (date !== stamp) return null;
  const n = Number(metres);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Pose (ou réécrit) les mètres que le demi-déplacement laisse, au tour en cours. */
export function poserDemiDeplacement(once: Readonly<Record<string, string>>, stamp: string, metres: number): Record<string, string> {
  return { ...once, [ONCE_SANS_OPPORTUNITE]: `${stamp}|${Math.max(0, Math.round(metres * 10) / 10)}` };
}

/**
 * Un pas hors de son tour, pris sur le demi-déplacement : ce qu'il en coûte, ce qui reste, et s'il dépasse.
 * `null` : aucun demi-déplacement à ce tour (le pas ne se compte pas ainsi).
 */
export function pasSurLeDemiDeplacement(once: Readonly<Record<string, string>>, stamp: string, metres: number): { reste: number; over: boolean; moved: number } | null {
  const restant = demiDeplacementRestant(once, stamp);
  if (restant === null) return null;
  const moved = Math.max(0, metres);
  return { reste: Math.max(0, restant - moved), over: moved > restant + 1e-6, moved };
}
