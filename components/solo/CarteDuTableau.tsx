"use client";

import { useTranslations } from "next-intl";
import { proposerUnePhrase } from "@/components/solo/phraseProposee";
import type { VueDuTableau } from "@/src/i18n/guildeFr";

/**
 * V4-355 — Le tableau de la guilde, lu sur place : une ligne par affiche.
 * « Décrocher » écrit la phrase dans « Que fais-tu ? », à relire avant
 * d'envoyer : il ne prend rien. Une affiche que le comptoir refuserait dit
 * pourquoi à la place du bouton.
 */
export default function CarteDuTableau({ tableau }: { tableau: VueDuTableau }) {
  const t = useTranslations("solo.guilde.tableau");
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-edge bg-panel p-3 text-sm text-ink-soft" aria-label={tableau.lieu}>
      <h3 className="text-sm font-semibold text-ink">{tableau.lieu}</h3>
      {tableau.affiches.length === 0 ? (
        <p>{t("vide")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-edge">
          {tableau.affiches.map((a, i) => (
            <li key={i} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0">
              <span className="flex items-start gap-2">
                {a.rang !== null && <span className="shrink-0 whitespace-nowrap rounded-full border border-edge bg-panel-sunken px-2 py-0.5 text-xs font-semibold text-ink">{a.rang}</span>}
                <span className="text-ink">{a.titre}</span>
              </span>
              <span className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-semibold text-ink">{a.prime}</span>
                <span className="text-xs text-ink-muted">{a.reste}</span>
              </span>
              <span className="text-xs text-ink-muted">{a.fait}</span>
              {a.phrase !== null ? (
                <span>
                  <button type="button" onClick={() => proposerUnePhrase(a.phrase!)} aria-label={t("decrocherAria", { titre: a.titre })} className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised">
                    {t("decrocher")}
                  </button>
                </span>
              ) : (
                a.refus && <span className="text-xs text-ink">{a.refus}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {tableau.note && <p className="text-xs text-ink-muted">{tableau.note}</p>}
    </section>
  );
}
