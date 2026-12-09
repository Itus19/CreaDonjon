"use client";

import { useTranslations } from "next-intl";
import { resteDuTour } from "@/src/core/rules/tourSolo";
import type { TurnBudget } from "@/src/core/rules/turnBudget";

/**
 * V4-64 (ADR 0151) — En combat, au-dessus de la barre de saisie : ce qui reste
 * du tour du personnage (action, attaques, action bonus, mètres) et « Finir le
 * tour ». Esquisse A choisie par l'auteur. Le budget vient de la relecture du
 * fil (aucune requête de plus) ; le calcul est celui du noyau (`resteDuTour`).
 * Une pastille dépensée reste visible, barrée. Hors combat (`tour` nul), rien.
 */
/** Une pastille dépensée dit « dépensée » aux lecteurs d'écran, que la barre barrée ne porte pas seule. */
function Pastille({ classe, libelle, epuisee, depensee }: { classe: string; libelle: string; epuisee: boolean; depensee: string }) {
  return (
    <li className={classe}>
      {libelle}
      {epuisee && <span className="sr-only"> ({depensee})</span>}
    </li>
  );
}

export default function BandeauDuTour({ tour, vitesseMetres, occupe, onFinir }: { tour: TurnBudget | null; vitesseMetres: number | undefined; occupe: boolean; onFinir: () => void }) {
  const t = useTranslations("solo.bandeauTour");
  if (!tour) return null;
  const reste = resteDuTour(tour, vitesseMetres ?? 0);

  const pastille = "inline-flex min-h-8 items-center rounded-full border px-3 py-1 text-sm leading-tight";
  const normale = `${pastille} border-edge text-ink`;
  const barree = `${pastille} border-edge text-ink-muted line-through`;
  const miseEnAvant = `${pastille} border-accent bg-accent/10 text-accent`;
  return (
    <section aria-label={t("aria")} className="mb-1.5 flex flex-wrap items-center gap-1.5">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("titre")}</h3>
      <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        <Pastille depensee={t("depensee")} classe={!reste.action && reste.attaques === 0 ? barree : normale} libelle={t("action")} epuisee={!reste.action && reste.attaques === 0} />
        {reste.attaques > 0 && <Pastille depensee={t("depensee")} classe={miseEnAvant} libelle={t("attaques", { n: reste.attaques })} epuisee={false} />}
        <Pastille depensee={t("depensee")} classe={reste.bonus ? normale : barree} libelle={t("bonus")} epuisee={!reste.bonus} />
        {vitesseMetres !== undefined && <Pastille depensee={t("depensee")} classe={reste.metres > 0 ? normale : barree} libelle={t("metres", { metres: reste.metres })} epuisee={reste.metres <= 0} />}
      </ul>
      <button
        type="button"
        disabled={occupe}
        onClick={onFinir}
        className="shrink-0 rounded-full border border-edge px-4 py-1.5 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50"
      >
        {t("finir")}
      </button>
    </section>
  );
}
