"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Interrupteur from "@/components/rules/Interrupteur";
import { RECIT_CRANS, iaPropose, sansRecit, type RecitPatch, type RecitSettings } from "@/src/core/campaigns/recit";
import { CRANS_DU_RECIT, type ConseilDeCran } from "@/src/core/ai/cransDuRecit";

/**
 * V4-17, V4-225 (esquisse A) — Le cran du récit : une rangée de pastilles, puis
 * ce que fait le cran choisi, celui qu'on conseille à cette machine, et ce que
 * le récit en texte simple ne sait pas encore faire. Au cran grand,
 * l'interrupteur de l'ancien récit, le temps que le moteur reprenne ce qu'il
 * proposait (V4-21 à V4-24).
 *
 * Le conseil est lu une fois à l'affichage ; sans lui, le réglage reste entier.
 */
export default function CranDuRecit({ recit, occupe, onChange }: { recit: RecitSettings; occupe: boolean; onChange: (patch: RecitPatch) => void }) {
  const t = useTranslations("partie.recit");
  const [conseil, setConseil] = useState<ConseilDeCran | null>(null);

  useEffect(() => {
    let monte = true;
    fetch("/api/solo/cran")
      .then((res) => (res.ok ? res.json() : null))
      .then((corps: { conseil?: ConseilDeCran | null } | null) => {
        if (monte) setConseil(corps?.conseil ?? null);
      })
      .catch((erreur) => console.error("Lecture du cran conseillé impossible", erreur));
    return () => {
      monte = false;
    };
  }, []);

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-ink-muted">{t("cran")}</span>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("cran")}>
        {RECIT_CRANS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={recit.cran === c}
            disabled={occupe}
            onClick={() => c !== recit.cran && onChange({ cran: c })}
            className={`rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50 ${recit.cran === c ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
          >
            {t(`cran_${c}`)}
          </button>
        ))}
      </div>
      <p className="text-xs text-accent">{recit.cran === "aucun" ? t("cranAide_aucun") : recit.cran === "reformule" ? t("cranAide_reformule") : t(iaPropose(recit) ? "cranAide_ancien" : `cranAide_${recit.cran}`, CRANS_DU_RECIT[recit.cran].mots)}</p>
      {conseil && (
        <p className="text-xs text-ink-muted">
          {conseil.motsParSeconde === null
            ? t("conseilSansReponse", { cran: t(`cran_${conseil.cran}`) })
            : t("conseil", { cran: t(`cran_${conseil.cran}`), vitesse: Math.max(1, Math.round(conseil.motsParSeconde)) })}
        </p>
      )}
      {recit.cran === "grand" && (
        <Interrupteur actif={recit.ia_propose} disabled={occupe} onChange={() => onChange({ ia_propose: !recit.ia_propose })} titre={t("iaPropose")} aide={t("iaProposeAide")} />
      )}
      {!sansRecit(recit) && !iaPropose(recit) && <p className="text-xs text-ink-muted">{t("pasEncore")}</p>}
    </div>
  );
}
