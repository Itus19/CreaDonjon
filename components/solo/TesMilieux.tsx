"use client";

import { useTranslations } from "next-intl";
import type { LigneDeMilieu } from "@/src/i18n/milieuxFr";
import { proposerUnePhrase } from "@/components/solo/phraseProposee";

/**
 * V4-339 — « Tes milieux », dans le volet « Ta réputation » : les gens de
 * l'ombre que le personnage a rencontrés, la confiance qu'ils lui font, et ce
 * qu'on attend de lui. Même forme que « Ta maison » : un geste s'écrit dans
 * « Que fais-tu ? », à relire avant d'envoyer. Le serveur n'envoie jamais un
 * milieu que le personnage ignore (règle 5).
 */
export default function TesMilieux({ lignes }: { lignes: LigneDeMilieu[] }) {
  const t = useTranslations("solo.milieux");
  if (lignes.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-edge bg-panel p-3" aria-label={t("titre")}>
      <h3 className="text-sm font-semibold text-ink">{t("titre")}</h3>
      <ul className="flex flex-col gap-3 text-sm text-ink-soft">
        {lignes.map((l, i) => (
          <li key={i} className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{l.ville}</span>
            <span className={l.gestes.length > 0 ? "text-ink" : undefined}>{l.texte}</span>
            {l.gestes.length > 0 && (
              <span className="flex flex-wrap gap-2">
                {l.gestes.map((g) => (
                  <button key={g.cle} type="button" onClick={() => proposerUnePhrase(g.phrase)} className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50">
                    {t(`gestes.${g.cle}`)}
                  </button>
                ))}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
