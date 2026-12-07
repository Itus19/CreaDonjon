"use client";

import { useSoloContexte } from "@/components/solo/SoloContexte";

/**
 * V3.2-214 — le bouton « Scène » du bandeau : ouvre et ferme le changement
 * de scène à la main (lieu, présents, agenda), un outil du MJ que le moteur
 * rend rarement nécessaire en solo. Le Jeu montre la bulle (`ScenePanel`) ;
 * le bandeau, rendu par la page serveur, ne fait que la commander, par le
 * contexte de la coquille.
 */
export default function BoutonScene() {
  const { sceneOuverte, basculerScene } = useSoloContexte();
  return (
    <button
      type="button"
      onClick={() => basculerScene()}
      aria-expanded={sceneOuverte}
      aria-label="Changer la scène (outil du MJ)"
      title="Changer la scène (outil du MJ)"
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors hover:bg-panel-raised ${sceneOuverte ? "border-accent text-accent" : "border-edge text-ink-soft"}`}
    >
      {/* Un repère de lieu au trait (docs/CHARTE-UI.md §10 : jamais d'émoji). */}
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} className="h-4 w-4" aria-hidden>
        <path d="M10 18s-5.5-5.2-5.5-9.5a5.5 5.5 0 0 1 11 0C15.5 12.8 10 18 10 18Z" strokeLinejoin="round" />
        <circle cx="10" cy="8.5" r="2" />
      </svg>
    </button>
  );
}
