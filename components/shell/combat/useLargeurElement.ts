"use client";

import { useEffect, useState } from "react";

/**
 * V4-158 — la largeur d'un élément, suivie à son redimensionnement. Sert à
 * l'écran de bataille : l'outil peut vivre dans une fenêtre étroite posée sur
 * un grand écran, où trois colonnes ne tiendraient pas. `0` tant que l'élément
 * n'est pas mesuré (premier rendu, serveur). Aucune requête.
 */
export function useLargeurElement(): [number, (noeud: HTMLElement | null) => void] {
  const [noeud, setNoeud] = useState<HTMLElement | null>(null);
  const [largeur, setLargeur] = useState(0);
  useEffect(() => {
    if (!noeud) return;
    const observateur = new ResizeObserver((entrees) => {
      const l = entrees[0]?.contentRect.width;
      if (typeof l === "number") setLargeur(l);
    });
    observateur.observe(noeud);
    return () => observateur.disconnect();
  }, [noeud]);
  return [largeur, setNoeud];
}
