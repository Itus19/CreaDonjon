"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { BOUTON_PETIT } from "./dessin";

/** V4-210 — le début de la barre du plan, le même partout : rapprocher, éloigner, recentrer. En solo, où rien ne se pose, c'est toute la barre. */
export default function BarreDeVue({ onZoom, onRecentrer, children }: { onZoom: (facteur: number) => void; onRecentrer: () => void; children?: ReactNode }) {
  const t = useTranslations("planCombat");
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      <button type="button" className={BOUTON_PETIT} onClick={() => onZoom(1.5)} aria-label={t("zoomer")}>
        +
      </button>
      <button type="button" className={BOUTON_PETIT} onClick={() => onZoom(1 / 1.5)} aria-label={t("dezoomer")}>
        −
      </button>
      <button type="button" className={BOUTON_PETIT} onClick={onRecentrer}>
        {t("recentrer")}
      </button>
      {children}
    </div>
  );
}
