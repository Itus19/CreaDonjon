"use client";

import { useTranslations } from "next-intl";
import CapsuleDuTour from "@/components/shared/CapsuleDuTour";
import { capsuleDuBudget } from "@/lib/ui/voletDeCombat";
import type { TurnBudget } from "@/src/core/rules/turnBudget";

/**
 * V4-64 (ADR 0151) — En combat, au-dessus de la barre de saisie : ce qui reste du tour du personnage et
 * « Finir le tour ». V4-207 : la capsule est celle de la table (`CapsuleDuTour`). Le budget vient de la
 * relecture du fil (aucune requête de plus). Hors combat (`tour` nul), rien.
 */
export default function BandeauDuTour({
  tour,
  reactionDepensee,
  vitesseMetres,
  occupe,
  onFinir,
}: {
  tour: TurnBudget | null;
  reactionDepensee: boolean | undefined;
  vitesseMetres: number | undefined;
  occupe: boolean;
  onFinir: () => void;
}) {
  const t = useTranslations("solo.bandeauTour");
  if (!tour) return null;
  return (
    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
      <div className="min-w-0 flex-1">
        <CapsuleDuTour tour={capsuleDuBudget(tour, vitesseMetres ?? 0)} reactionDepensee={reactionDepensee} mouvement={vitesseMetres !== undefined} />
      </div>
      <button
        type="button"
        disabled={occupe}
        onClick={onFinir}
        className="shrink-0 rounded-full border border-edge px-4 py-1.5 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50"
      >
        {t("finir")}
      </button>
    </div>
  );
}
