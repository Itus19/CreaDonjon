"use client";

import { useEffect } from "react";
import { cibleDuPulse } from "@/lib/ui/pulse";

/**
 * V3.2-176 — un seul écouteur pour toute l'application : au `pointerdown`, le
 * bouton touché reçoit `data-pulse` le temps de l'animation (`pulse-clic`,
 * app/globals.css). Aucun des boutons de l'app n'est retouché. Posé une fois
 * dans le layout racine ; ne rend rien.
 */
export default function PulseAuClic() {
  useEffect(() => {
    function surAppui(evenement: PointerEvent) {
      const trouve = cibleDuPulse(evenement.target instanceof Element ? evenement.target : null);
      if (!(trouve instanceof HTMLElement)) return;
      const bouton: HTMLElement = trouve;
      // Retirer, forcer un calcul de style, reposer : deux clics rapides rejouent l'animation.
      bouton.removeAttribute("data-pulse");
      void bouton.offsetWidth;
      bouton.setAttribute("data-pulse", "");
      // `animationend` remonte aussi des enfants (une icône qui apparaît) : on attend le sien.
      function finPulse(fin: AnimationEvent) {
        if (fin.animationName !== "pulse-clic") return;
        bouton.removeAttribute("data-pulse");
        bouton.removeEventListener("animationend", finPulse);
      }
      bouton.addEventListener("animationend", finPulse);
    }
    document.addEventListener("pointerdown", surAppui, { passive: true });
    return () => document.removeEventListener("pointerdown", surAppui);
  }, []);
  return null;
}
