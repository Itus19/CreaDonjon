"use client";

import { useCallback, useSyncExternalStore } from "react";
import { lirePosition } from "@/lib/ui/poignee";

const EVENEMENT = "creadonjon:poignee";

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
    // Stockage indisponible (navigation privée stricte) : la poignée garde sa valeur par défaut.
    console.error("Lecture de la position de la poignée impossible", erreur);
    return null;
  }
}

/**
 * V4-158 — la position d'une poignée (fraction de hauteur de la zone du haut),
 * retenue sur l'appareil. Rien ne part au réseau. Côté serveur et au premier
 * rendu : la valeur par défaut, sans écart d'hydratation.
 */
export function usePositionPoignee(cle: string, parDefaut: number, min: number, max: number): [number, (fraction: number) => void] {
  const brut = useSyncExternalStore(
    abonner,
    () => lireBrut(cle),
    () => null
  );
  const definir = useCallback(
    (fraction: number) => {
      try {
        window.localStorage.setItem(cle, String(fraction));
      } catch (erreur) {
        console.error("Enregistrement de la position de la poignée impossible", erreur);
      }
      window.dispatchEvent(new Event(EVENEMENT));
    },
    [cle]
  );
  return [lirePosition(brut, parDefaut, min, max), definir];
}
