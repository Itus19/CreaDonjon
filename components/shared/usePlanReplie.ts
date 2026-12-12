"use client";

import { useCallback, useSyncExternalStore } from "react";

const EVENEMENT = "creadonjon:plan-replie";

function abonner(rappel: () => void): () => void {
  window.addEventListener("storage", rappel);
  window.addEventListener(EVENEMENT, rappel);
  return () => {
    window.removeEventListener("storage", rappel);
    window.removeEventListener(EVENEMENT, rappel);
  };
}

function lireBrut(cle: string): string | null {
  try {
    return window.localStorage.getItem(cle);
  } catch (erreur) {
    // Stockage indisponible (navigation privée stricte) : le plan reste déplié.
    console.error("Lecture du repli du plan impossible", erreur);
    return null;
  }
}

/**
 * V4-174 — la joueuse replie ou déplie le plan chez elle ; son choix est retenu
 * sur l'appareil, rien ne part au réseau. Au premier rendu et côté serveur :
 * déplié, sans écart d'hydratation.
 */
export function usePlanReplie(cle: string): [boolean, (replie: boolean) => void] {
  const brut = useSyncExternalStore(
    abonner,
    () => lireBrut(cle),
    () => null
  );
  const definir = useCallback(
    (replie: boolean) => {
      try {
        window.localStorage.setItem(cle, replie ? "1" : "0");
      } catch (erreur) {
        console.error("Enregistrement du repli du plan impossible", erreur);
      }
      window.dispatchEvent(new Event(EVENEMENT));
    },
    [cle]
  );
  return [brut === "1", definir];
}
