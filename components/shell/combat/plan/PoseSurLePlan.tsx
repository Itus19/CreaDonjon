"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import PlanCombat from "@/components/shell/combat/PlanCombat";
import { abonnerAuxHotes, confierLaPose, planPour, reprendreLaPose } from "@/lib/ui/hotesDuPlan";
import type { DemandeDePose, JetonPlan } from "@/lib/ui/planCombat";
import { BOUTON_PETIT } from "./dessin";

/**
 * V4-209 — la pose qu'une rangée d'action demande. Le plan du combat est déjà à l'écran : il prend la main, et la
 * rangée attend. Sinon (la fiche ouverte seule), un plan s'ouvre ici, avec le même mode de pose. Aucun chargement :
 * les jetons viennent de l'appelant (CABLAGE C1).
 */
export default function PoseSurLePlan({ jetons, demande, combatId }: { jetons: readonly JetonPlan[]; demande: DemandeDePose; combatId: string | null }) {
  const t = useTranslations("planCombat");
  const hote = useSyncExternalStore(abonnerAuxHotes, () => planPour(combatId), () => null);
  useEffect(() => {
    if (hote) confierLaPose(hote, demande);
  }, [hote, demande]);
  const { cle } = demande;
  useEffect(() => {
    if (hote) return () => reprendreLaPose(hote, cle);
  }, [hote, cle]);

  if (!hote) return <PlanCombat jetons={jetons} deplacables={() => false} moiId={demande.lanceurId} demande={demande} />;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md bg-panel p-2.5" data-testid="pose-confiee">
      <p className="min-w-0 flex-1 text-xs text-ink-soft" role="status">
        {t("pose.surLePlan")}
      </p>
      <button type="button" className={BOUTON_PETIT} disabled={demande.envoi} onClick={demande.onAnnuler}>
        {t("pose.annuler")}
      </button>
    </div>
  );
}
