"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Vrai quand l'élément observé fait moins de `seuil` px de large (V4-249).
 * `useMatchMedia` lit la fenêtre ; ici on lit la place qui reste une fois le
 * rail déplié ou replié. À réserver aux écrans qui changent de composants
 * (onglets, feuille du bas) : une simple affaire de colonnes se règle en CSS
 * avec `@container`.
 *
 * La référence est une fonction : elle suit l'élément même quand l'écran
 * change de disposition et le remplace. Le premier relevé arrive avant que le
 * navigateur ne peigne.
 */
export function useZoneEtroite(seuil: number): [(element: HTMLElement | null) => void, boolean] {
  const [etroite, setEtroite] = useState(false);
  const observateur = useRef<ResizeObserver | null>(null);
  const reference = useCallback(
    (element: HTMLElement | null) => {
      observateur.current?.disconnect();
      observateur.current = null;
      if (!element) return;
      observateur.current = new ResizeObserver(([mesure]) => setEtroite(mesure.contentRect.width < seuil));
      observateur.current.observe(element);
    },
    [seuil]
  );
  return [reference, etroite];
}
