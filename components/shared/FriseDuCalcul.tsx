"use client";

import { useTranslations } from "next-intl";
import type { FamilleDuCalcul, MessageDAvancement } from "@/src/core/worldgen/history/calculEnFond";
import { ESSAIS_DU_PRESENT } from "@/src/core/worldgen/azgaar/bornes";
import { casesDeLaFrise } from "@/lib/histoire/friseDuCalcul";

/**
 * V3.2-197 (esquisse C, choisie le 7 décembre) — la frise qui se dessine
 * pendant que le monde vit son histoire : une case par siècle, colorée par ce
 * qu'il a vécu (fondations, guerres, chutes, fléaux), le siècle en cours en
 * texte, et « Annuler ». Un `progressbar` porte la valeur ; chaque case dit
 * ses comptes au survol et aux lecteurs d'écran. `compact` : l'écran d'import,
 * sans légende.
 */

/** Les teintes de la frise : succès, danger, entité (violet), MJ (ambre). */
const TEINTE: Record<FamilleDuCalcul, string> = { fondations: "bg-success", guerres: "bg-danger", chutes: "bg-link-entity", fleaux: "bg-gm" };
const ORDRE: FamilleDuCalcul[] = ["fondations", "guerres", "chutes", "fleaux"];

export default function FriseDuCalcul({ avancements, onAnnuler, compact = false }: { avancements: readonly MessageDAvancement[]; onAnnuler?: () => void; compact?: boolean }) {
  const t = useTranslations("calculHistoire");
  const dernier = avancements.at(-1);
  const cases = casesDeLaFrise(avancements);
  const texte = !dernier ? t("debut") : dernier.siecle >= dernier.sur ? t("fini", { sur: dernier.sur }) : t("siecle", { siecle: dernier.siecle + 1, sur: dernier.sur, annee: dernier.annee + 1 });

  return (
    <div className={`flex w-full flex-col ${compact ? "gap-1.5" : "gap-2"}`}>
      <div
        role="progressbar"
        aria-label={t("aria")}
        aria-valuemin={0}
        aria-valuemax={dernier?.sur ?? 1}
        aria-valuenow={dernier?.siecle ?? 0}
        aria-valuetext={texte}
        className={`grid gap-0.5 ${compact ? "h-4" : "h-7"}`}
        style={{ gridTemplateColumns: `repeat(${Math.max(1, cases.length)}, minmax(0, 1fr))` }}
      >
        {cases.length === 0 && <div className="rounded-sm bg-panel-raised" />}
        {cases.map((c) => (
          <div
            key={c.siecle}
            className="flex flex-col-reverse overflow-hidden rounded-sm bg-panel-raised"
            title={c.comptes ? t("caseSiecle", { siecle: c.siecle, ...c.comptes }) : undefined}
          >
            {ORDRE.map((f) => (c.hauteurs[f] > 0 ? <span key={f} className={`block ${TEINTE[f]} motion-safe:transition-[height]`} style={{ height: `${c.hauteurs[f]}%` }} /> : null))}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-soft">
        <span aria-live="polite">{texte}</span>
        {onAnnuler && (
          <button type="button" onClick={onAnnuler} className="rounded-full border border-edge px-3 py-1 text-xs font-medium text-ink-soft transition-colors hover:bg-panel-raised">
            {t("annuler")}
          </button>
        )}
      </div>
      {dernier?.essai !== undefined && (
        <p aria-live="polite" className="text-xs text-ink-muted">
          {dernier.essai > ESSAIS_DU_PRESENT ? t("presentDeLaCarte") : t("recommence", { essai: dernier.essai, sur: ESSAIS_DU_PRESENT })}
        </p>
      )}
      {!compact && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted">
          {ORDRE.map((f) => (
            <span key={f} className="inline-flex items-center gap-1.5">
              <span aria-hidden className={`inline-block h-2.5 w-2.5 rounded-sm ${TEINTE[f]}`} />
              {t(f)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
