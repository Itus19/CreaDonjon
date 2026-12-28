"use client";

import { useTranslations } from "next-intl";
import { REGLAGES_DE_CARTE, type ReglagesDeCarte } from "@/lib/monde/reglagesDeCarte";

const RANGEES = ["etendue", "terres", "etats"] as const;

function pastille(actif: boolean): string {
  return `rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50 ${actif ? "border-accent bg-accent/10 text-ink" : "border-edge text-ink hover:bg-panel-raised"}`;
}

/** V4-246 — trois réglages en mots pour un monde neuf, repliés. Sans choix, la graine décide. */
export default function ReglerLaCarte({ reglages, onChange, occupe }: { reglages: ReglagesDeCarte; onChange: (reglages: ReglagesDeCarte) => void; occupe: boolean }) {
  const t = useTranslations("partie.neuf.reglages");
  const choisis = RANGEES.flatMap((r) => (reglages[r] ? [t(`${r}.${reglages[r]}`)] : []));
  return (
    <details className="group rounded-md border border-edge">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm text-ink">
        <span>
          {t("titre")}
          <span className="text-ink-muted"> · {choisis.length > 0 ? choisis.join(", ") : t("hasard")}</span>
        </span>
        <span aria-hidden="true" className="text-xs text-ink-muted transition-transform group-open:rotate-90 motion-reduce:transition-none">
          ▸
        </span>
      </summary>
      <div className="flex flex-col gap-3 border-t border-edge px-3 py-3">
        {RANGEES.map((r) => (
          <div key={r} className="flex flex-col gap-1">
            <span className="text-xs text-ink-muted">{t(`${r}.titre`)}</span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t(`${r}.titre`)}>
              {[undefined, ...REGLAGES_DE_CARTE[r]].map((valeur) => (
                <button
                  key={valeur ?? "hasard"}
                  type="button"
                  role="radio"
                  aria-checked={reglages[r] === valeur}
                  disabled={occupe}
                  onClick={() => onChange({ ...reglages, [r]: valeur })}
                  className={pastille(reglages[r] === valeur)}
                >
                  {valeur ? t(`${r}.${valeur}`) : t("hasard")}
                </button>
              ))}
            </div>
            <span className="text-xs text-ink-muted">{t(`${r}.aide`)}</span>
          </div>
        ))}
      </div>
    </details>
  );
}
