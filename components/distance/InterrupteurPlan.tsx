"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ErreurPlan, montrerLePlan } from "@/lib/ui/planCombatApi";

/**
 * V4-174 (esquisse A1) — la barre au-dessus du plan de la vue « Bataille » du
 * MJ à distance : l'interrupteur « Montrer le plan aux joueuses ». Coupé par
 * défaut. Un geste = une requête ; en cas de refus, l'interrupteur revient et
 * le message de la route s'affiche.
 */
export default function InterrupteurPlan({ campaignId, montreAuDepart }: { campaignId: string; montreAuDepart: boolean }) {
  const t = useTranslations("distance.planMontre");
  const [montre, setMontre] = useState(montreAuDepart);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function basculer() {
    const voulu = !montre;
    setOccupe(true);
    setErreur(null);
    try {
      setMontre(await montrerLePlan(campaignId, voulu, t("erreur")));
    } catch (e) {
      setErreur(e instanceof ErreurPlan ? e.message : t("erreur"));
    } finally {
      setOccupe(false);
    }
  }

  return (
    <div className="mb-2 flex min-h-9 items-center gap-3 rounded-xl border border-edge bg-panel px-3 py-1 text-sm" data-testid="interrupteur-plan">
      <button
        type="button"
        role="switch"
        aria-checked={montre}
        aria-label={t("libelle")}
        disabled={occupe}
        onClick={() => void basculer()}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-60 ${montre ? "bg-accent" : "bg-edge"}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${montre ? "left-[1.125rem]" : "left-0.5"}`} />
      </button>
      <span className="text-ink">{t("libelle")}</span>
      <span className="text-xs text-ink-muted">{montre ? t("montre") : t("cache")}</span>
      {erreur && (
        <span role="alert" className="ml-auto text-xs text-danger">
          {erreur}
        </span>
      )}
    </div>
  );
}
