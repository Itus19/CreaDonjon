"use client";

import { useTranslations } from "next-intl";
import type { JetonPlan } from "@/lib/ui/planCombat";
import { BOUTON_PETIT } from "./dessin";

/** « À poser » : les jetons sans position ; un toucher en pose un au centre du plan. */
export default function ReserveDuPlan({ reserve, deplacable, onPoser }: { reserve: readonly JetonPlan[]; deplacable: (id: string) => boolean; onPoser: (id: string) => void }) {
  const t = useTranslations("planCombat");
  if (reserve.length === 0) return null;
  return (
    <section className="flex flex-col gap-1" aria-label={t("reserveTitre")}>
      <span className="text-xs font-bold uppercase tracking-widest text-ink-muted">{t("reserveTitre")}</span>
      <div className="flex flex-wrap gap-1.5">
        {reserve.map((j) =>
          deplacable(j.id) ? (
            <button key={j.id} type="button" className={BOUTON_PETIT} onClick={() => onPoser(j.id)} aria-label={t("poserAuCentre", { nom: j.label })}>
              {j.label}
            </button>
          ) : (
            <span key={j.id} className="rounded-full border border-edge px-2.5 py-1 text-xs text-ink-muted">
              {j.label}
            </span>
          )
        )}
      </div>
    </section>
  );
}
