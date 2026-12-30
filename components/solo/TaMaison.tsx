"use client";

import { useTranslations } from "next-intl";
import type { LigneDeMaison } from "@/src/i18n/maisonFr";
import { proposerUnePhrase } from "@/components/solo/phraseProposee";

/**
 * V4-331 — « Ta maison », en tête du volet « Ta réputation » : ce qu'on propose
 * au personnage, ce que la maison où il vit attend de lui, ses dettes, ses
 * toits, ses conjoints. Une réponse s'écrit dans « Que fais-tu ? », à relire
 * avant d'envoyer : elle joue un tour, comme si on l'avait tapée.
 */
export default function TaMaison({ lignes }: { lignes: LigneDeMaison[] }) {
  const t = useTranslations("solo.maison");
  if (lignes.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-edge bg-panel p-3" aria-label={t("titre")}>
      <h3 className="text-sm font-semibold text-ink">{t("titre")}</h3>
      <ul className="flex flex-col gap-3 text-sm text-ink-soft">
        {lignes.map((l, i) => (
          <li key={`${l.sorte}-${i}`} className="flex flex-col gap-1.5">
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
