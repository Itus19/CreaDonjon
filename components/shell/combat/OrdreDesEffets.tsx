"use client";

import { useTranslations } from "next-intl";
import { PREFERENCES_D_ORDRE, type PreferenceDOrdre } from "@/src/core/rules/effetsSimultanes";

/**
 * V4-183 (esquisse A, choix de l'auteur) — l'ordre des effets simultanés,
 * posé d'avance pour le personnage : trois pastilles, celle choisie en
 * accent (`aria-pressed`). Lu par le moteur quand deux effets tombent au
 * même moment ; le combat ne s'arrête jamais pour le demander.
 */
export default function OrdreDesEffets({ valeur, occupe, permis, onChoisir }: { valeur: PreferenceDOrdre | undefined; occupe: boolean; permis: boolean; onChoisir: (p: PreferenceDOrdre) => void }) {
  const t = useTranslations("voletCombat.ordreDesEffets");
  const actuelle = valeur ?? "soins";
  return (
    <div role="group" aria-label={t("titre")} className="flex shrink-0 flex-wrap items-center gap-1.5 text-xs">
      <span className="text-ink-muted">{t("titre")}</span>
      {PREFERENCES_D_ORDRE.map((p) => (
        <button
          key={p}
          type="button"
          aria-pressed={actuelle === p}
          disabled={occupe || !permis || actuelle === p}
          onClick={() => onChoisir(p)}
          className={`rounded-full border px-2 py-0.5 transition-colors disabled:cursor-default ${actuelle === p ? "border-accent text-accent" : "border-edge text-ink hover:border-accent hover:text-accent disabled:opacity-50"}`}
        >
          {t(p)}
        </button>
      ))}
    </div>
  );
}
