"use client";

import { useTranslations } from "next-intl";
import { OUTILS_DE_PEINTURE, type OutilDePeinture } from "@/lib/ui/obstaclesPlan";
import { BOUTON_PETIT } from "./dessin";
import type { PeintureDePiege, PeintureDesObstacles } from "./outilDuPlan";

const PINCEAU_OBSTACLE: Record<OutilDePeinture, string> = { wall: "wall", three_quarters: "troisQuarts", half: "moitie", difficult: "difficile", water: "eau", sheer: "paroi", void: "vide", low: "bas", high: "haut", erase: "gomme" };

/** V4-166 : en peinture, la barre des sortes prend la place des boutons du plan, sur une seule ligne, pour que le plan garde sa hauteur. */
export function BarreDesObstacles({ peinture }: { peinture: PeintureDesObstacles }) {
  const t = useTranslations("planCombat");
  return (
    <div className="flex shrink-0 items-center gap-2 overflow-x-auto rounded-xl border border-accent bg-accent/10 px-2.5 py-1.5" role="group" aria-label={t("obstacles.barre")} data-testid="barre-obstacles">
      <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-ink-muted">{t("obstacles.consigne")}</span>
      {OUTILS_DE_PEINTURE.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={peinture.outil === o}
          disabled={peinture.occupe}
          onClick={() => peinture.onOutil(o)}
          className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50 ${peinture.outil === o ? "border-accent bg-accent/15 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
        >
          {t(`obstacles.outil.${PINCEAU_OBSTACLE[o]}`)}
        </button>
      ))}
      <span className="ml-auto flex shrink-0 items-center gap-2">
        <button type="button" disabled={peinture.occupe} onClick={peinture.onAnnuler} className={BOUTON_PETIT}>
          {t("obstacles.annuler")}
        </button>
        <button type="button" disabled={peinture.occupe} onClick={peinture.onTermine} className="min-h-11 rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50">
          {t("obstacles.termine")}
        </button>
      </span>
    </div>
  );
}

/** V4-96 (esquisse C) : la barre du piège qu'on peint. */
export function BarreDuPiege({ peinture }: { peinture: PeintureDePiege }) {
  const t = useTranslations("planCombat");
  return (
    <div className="flex shrink-0 items-center gap-2 overflow-x-auto rounded-xl border border-danger bg-danger/10 px-2.5 py-1.5" role="group" aria-label={t("pieges.barre")} data-testid="barre-pieges">
      <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-ink-muted">{t("pieges.consigne")}</span>
      <select
        value={peinture.piegeId}
        disabled={peinture.occupe}
        onChange={(e) => peinture.onChoisir(e.target.value)}
        aria-label={t("pieges.lequel")}
        className="min-h-11 shrink-0 rounded-full border border-edge bg-panel px-3 py-1 text-xs text-ink"
      >
        {peinture.choix.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nom}
          </option>
        ))}
      </select>
      <span className="ml-auto flex shrink-0 items-center gap-2">
        <button type="button" disabled={peinture.occupe} onClick={peinture.onAnnuler} className={BOUTON_PETIT}>
          {t("obstacles.annuler")}
        </button>
        <button type="button" disabled={peinture.occupe} onClick={peinture.onTermine} className="min-h-11 rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50">
          {t("obstacles.termine")}
        </button>
      </span>
    </div>
  );
}
