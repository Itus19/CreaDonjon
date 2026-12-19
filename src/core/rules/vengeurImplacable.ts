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
