"use client";

import { useTranslations } from "next-intl";
import type { SceneView } from "@/lib/solo/types";

type Geste = "reprendre" | "dormir" | "forcer";
const GESTES: readonly Geste[] = ["reprendre", "dormir", "forcer"];

/**
 * V3.2-230 (ADR 0139) — Pendant un voyage, au-dessus de la barre de saisie :
 * où l'on en est (lu du résumé que le serveur a calculé, aucune requête de
 * plus) et trois réponses rapides qui envoient la phrase comme si elle avait
 * été tapée. Esquisse C choisie par l'auteur, quatre éléments de même taille.
 * Hors voyage, rien.
 */
export default function LigneDeVoyage({ voyage, occupe, onEnvoyer }: { voyage: SceneView["voyage"]; occupe: boolean; onEnvoyer: (texte: string) => void }) {
  const t = useTranslations("solo.voyage");
  if (!voyage) return null;
  const cellule = "flex min-h-11 items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-center text-sm leading-tight";
  return (
    <section aria-label={t("aria")} className="mb-1.5 grid grid-cols-2 gap-1.5 md:grid-cols-4">
      <p className={`${cellule} border-accent bg-accent/10 text-accent`}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0">
          <path d="M5 21 9 3M19 21 15 3M12 6v2M12 11v2M12 16v2" />
        </svg>
        <span>{t("vers", { destination: voyage.destinationName, km: voyage.kmRestants, jours: voyage.joursRestants, moyen: t(`moyens.${voyage.moyen}`) })}</span>
      </p>
      {GESTES.map((g) => (
        <button
          key={g}
          type="button"
          disabled={occupe}
          onClick={() => onEnvoyer(t(`phrases.${g}`))}
          className={`${cellule} border-edge text-ink transition-colors hover:bg-panel-raised disabled:opacity-50`}
        >
          {t(g)}
        </button>
      ))}
    </section>
  );
}
