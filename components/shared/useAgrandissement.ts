"use client";

import { useEffect, useId, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";

const REDUIRE = "(prefers-reduced-motion: reduce)";

/**
 * V3.2-177 — un bloc qui s'agrandit sur place (une carte) : la vue plein écran
 * grandit depuis la place du bloc, et y revient à la fermeture.
 *
 * Passe par l'API View Transitions du navigateur, sans dépendance : le
 * navigateur photographie l'élément nommé avant et après le changement d'état,
 * puis anime de l'un à l'autre. Le nom est porté par le bloc quand il est
 * replié, par la vue agrandie quand elle est ouverte, jamais par les deux à
 * la fois (deux éléments du même nom annulent la transition). `useId` le rend
 * unique : deux cartes sur une fiche s'agrandissent chacune depuis la sienne.
 *
 * Repli : sans l'API, ou avec les animations réduites (système ou réglage de
 * l'app), l'état change d'un coup, comme avant. Échap referme, sauf
 * `echap: false` : une vue agrandie qui ouvre ses propres fenêtres (l'éditeur
 * de carte) les laisse répondre à Échap seules.
 */
export function useAgrandissement({ echap = true }: { echap?: boolean } = {}): {
  ouvert: boolean;
  ouvrir: () => void;
  fermer: () => void;
  /** Style du bloc replié. */
  styleBloc: CSSProperties;
  /** Style de la vue agrandie. */
  styleVue: CSSProperties;
} {
  const [ouvert, setOuvert] = useState(false);
  const nom = `agrandi-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  function changer(valeur: boolean) {
    const reduit = window.matchMedia(REDUIRE).matches || document.documentElement.dataset.motion === "off";
    // Firefox avant 144 et les vieux Safari ne la connaissent pas : le typage la dit toujours là.
    if (reduit || typeof document.startViewTransition !== "function") {
      setOuvert(valeur);
      return;
    }
    // `flushSync` : le navigateur prend sa seconde photo juste après ce rappel, le DOM doit déjà être à jour.
    document.startViewTransition(() => flushSync(() => setOuvert(valeur)));
  }

  useEffect(() => {
    if (!ouvert || !echap) return;
    function surTouche(evenement: KeyboardEvent) {
      if (evenement.key === "Escape") changer(false);
    }
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  });

  return {
    ouvert,
    ouvrir: () => changer(true),
    fermer: () => changer(false),
    styleBloc: ouvert ? {} : { viewTransitionName: nom },
    styleVue: ouvert ? { viewTransitionName: nom } : {},
  };
}
