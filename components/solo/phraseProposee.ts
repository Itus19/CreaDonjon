"use client";

import { useEffect } from "react";

/**
 * V4-77 — la fiche propose une phrase au champ « Que fais-tu ? » (goûter une
 * plante du sac). La page pose la fiche et l'écran de jeu côte à côte, sans
 * état commun : un événement du navigateur les relie, comme `fichesCreees.ts`.
 * La phrase s'écrit dans le champ, à relire avant d'envoyer.
 */
const EVENEMENT = "creadonjon:phrase-proposee";

export function proposerUnePhrase(texte: string): void {
  window.dispatchEvent(new CustomEvent<string>(EVENEMENT, { detail: texte }));
}

/** `action` doit être stable (`useCallback`), sinon l'écoute se réinstalle à chaque rendu. */
export function useSurPhraseProposee(action: (texte: string) => void): void {
  useEffect(() => {
    const ecouter = (e: Event) => action((e as CustomEvent<string>).detail);
    window.addEventListener(EVENEMENT, ecouter);
    return () => window.removeEventListener(EVENEMENT, ecouter);
  }, [action]);
}
