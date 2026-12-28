"use client";

import { useEffect, useSyncExternalStore } from "react";
import { paragraphesFinis } from "@/src/core/ai/conteuse";
import { abonnerRecitEnCours, lireRecitEnCours } from "@/lib/solo/recitEnCours";
import { REDUIT_QUERY } from "@/lib/ui/animationDe";

function abonnerMouvement(surChangement: () => void) {
  const requete = window.matchMedia(REDUIT_QUERY);
  requete.addEventListener("change", surChangement);
  return () => requete.removeEventListener("change", surChangement);
}

/**
 * V4-18 (ADR 0148, point 7) — le récit qui s'écrit, sous le même liseré que la
 * narration du fil, qui prend sa place une fois relu. « Réduire les animations »
 * le montre par paragraphes finis. Rien n'est annoncé mot à mot aux lecteurs
 * d'écran : la région discrète de l'écran lit le récit entier à la fin.
 */
export default function RecitEnCours({ onAvance }: { onAvance: () => void }) {
  const texte = useSyncExternalStore(abonnerRecitEnCours, lireRecitEnCours, () => null);
  const reduit = useSyncExternalStore(abonnerMouvement, () => window.matchMedia(REDUIT_QUERY).matches, () => false);
  const montre = texte === null ? "" : reduit ? paragraphesFinis(texte) : texte;
  useEffect(() => {
    if (montre !== "") onAvance();
  }, [montre, onAvance]);
  if (montre === "") return null;
  return (
    <p aria-hidden="true" className="mt-2 max-w-[110ch] whitespace-pre-line border-l-2 border-gm pl-3 text-base leading-relaxed text-ink wrap-anywhere">
      {montre}
    </p>
  );
}
