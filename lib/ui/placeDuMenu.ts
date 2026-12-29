import type { CSSProperties } from "react";

const MARGE = 8;
const ECART = 4;

interface Declencheur {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * V4-257 — où poser un menu en portail pour qu'il tienne dans la fenêtre.
 * Il s'ouvre vers le bas, ou vers le haut quand la place y est meilleure ; il
 * s'aligne sur le bord demandé, ou sur l'autre quand son déclencheur est du
 * mauvais côté de la fenêtre ; sa hauteur s'arrête à la place restante, le
 * reste défile.
 */
export function placeDuMenu(
  d: Declencheur,
  fenetre: { largeur: number; hauteur: number },
  { hauteur, largeur, aligne = "debut", vers = "auto" }: { hauteur: number; largeur?: number; aligne?: "debut" | "fin"; vers?: "auto" | "haut" }
): CSSProperties {
  const dessous = fenetre.hauteur - d.bottom - ECART - MARGE;
  const dessus = d.top - ECART - MARGE;
  const versLeHaut = vers === "haut" || (dessous < hauteur && dessus > dessous);
  // Les deux bords d'un même menu donnent la place qu'il aurait en s'ouvrant vers la droite ou vers la gauche.
  const aDroite = fenetre.largeur - d.left - MARGE;
  const aGauche = d.right - MARGE;
  const depuisLeDebut = aligne === "debut" ? aDroite >= (largeur ?? 240) || aDroite >= aGauche : aGauche < (largeur ?? 240) && aDroite > aGauche;
  return {
    ...(versLeHaut ? { bottom: fenetre.hauteur - d.top + ECART } : { top: d.bottom + ECART }),
    ...(depuisLeDebut ? { left: Math.max(d.left, MARGE) } : { right: Math.max(fenetre.largeur - d.right, MARGE) }),
    minWidth: largeur ?? d.right - d.left,
    maxWidth: Math.min(depuisLeDebut ? aDroite : aGauche, fenetre.largeur - 2 * MARGE),
    maxHeight: Math.max(Math.min(hauteur, versLeHaut ? dessus : dessous), 64),
  };
}

/** Une fenêtre redimensionnée détache le menu de son déclencheur : on le ferme. La hauteur seule ne compte pas (barre d'adresse d'un téléphone). */
export function fermerAuRedimensionnement(fermer: () => void): () => void {
  const largeur = window.innerWidth;
  const surTaille = () => {
    if (window.innerWidth !== largeur) fermer();
  };
  window.addEventListener("resize", surTaille);
  return () => window.removeEventListener("resize", surTaille);
}
