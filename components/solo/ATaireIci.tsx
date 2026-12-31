"use client";

import { useTranslations } from "next-intl";
import type { SceneView } from "@/lib/solo/types";

/**
 * V4-347 (`specs/societes.md` §9.7) — au-dessus de la barre de saisie : ce que
 * le personnage sait et qu'il sait interdit de dire dans cette ville. Rien
 * tant qu'il ignore la loi : il l'apprendra à ses dépens. Lu du résumé de la
 * scène, aucune requête. Même forme que la ligne de voyage.
 */
export default function ATaireIci({ sujets }: { sujets: SceneView["aTaire"] }) {
  const t = useTranslations("solo.aTaire");
  if (!sujets || sujets.length === 0) return null;
  const quoi = sujets.map((s) => t("sujet", { sujet: t(`sujets.${s.sujet}`), ville: s.ville })).join(" ; ");
  return (
    <p role="note" className="mb-1.5 flex min-h-11 items-center gap-2 rounded-2xl border border-accent bg-accent/10 px-3 py-1.5 text-sm leading-tight text-accent">
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
        <path d="M4 5h16v11H9l-5 4zM9 8l6 5M15 8l-6 5" />
      </svg>
      <span>
        {t(sujets.some((s) => s.surveille) ? "surveille" : "puni")} {quoi}.
      </span>
    </p>
  );
}
