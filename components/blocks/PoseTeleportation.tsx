"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import PlanCombat from "@/components/shell/combat/PlanCombat";
import { verifierTeleportation } from "@/src/core/rules/teleportation";
import type { JetonPlan, Point } from "@/lib/ui/planCombat";

/**
 * V4-113 (brique C12), esquisse A choisie par l'auteur — la téléportation à la
 * table : le plan s'ouvre avec la portée en cercle pointillé autour du jeton
 * de la personne qui se téléporte ; un toucher pose le point d'arrivée, qui
 * dit tout de suite s'il est trop loin ou occupé. La vue (lumière, sens) se
 * vérifie au serveur, qui refuse avec son message. Aucun chargement ici : les
 * jetons viennent de l'appelant (CABLAGE C1).
 */

const BOUTON_PRINCIPAL =
  "min-h-11 shrink-0 rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50";
const BOUTON_SECONDAIRE = "min-h-11 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

/** Le repère du point posé : un petit disque, pas une zone. */
const REPERE = { shape: "sphere" as const, size: 0.75, origin: "point" as const };

export default function PoseTeleportation({
  jetons,
  lanceurId,
  porteeM,
  envoi,
  onValider,
  onAnnuler,
}: {
  jetons: readonly JetonPlan[];
  lanceurId: string;
  porteeM: number;
  envoi: boolean;
  onValider: (destination: Point) => void;
  onAnnuler: () => void;
}) {
  const t = useTranslations("fiche.activation.teleportation");
  const [point, setPoint] = useState<Point | undefined>(undefined);
  const depuis = jetons.find((j) => j.id === lanceurId)?.pos ?? null;
  const autres = jetons.flatMap((j) => (j.id !== lanceurId && j.pos ? [j.pos] : []));
  // La vue n'est pas jugée ici (le serveur la lit) : `voit` vrai, seuls la portée et l'espace libre se disent d'avance.
  const refus = point && depuis ? verifierTeleportation({ depuis, vers: point, porteeM, autres, voit: true }) : null;

  return (
    <div className="flex flex-col gap-2 rounded-md bg-panel p-2.5" data-testid="pose-teleportation">
      <PlanCombat
        jetons={jetons}
        deplacables={() => false}
        moiId={lanceurId}
        outil={{
          genre: "zone",
          zone: { spec: REPERE, lanceurId, portee: porteeM },
          point,
          etape: "point",
          onPoser: (_e, p) => setPoint(p),
          cercleDePortee: true,
          consigne: t("consigne", { m: porteeM }),
        }}
      />
      <p className="text-xs text-ink-muted" role="status">
        {!depuis ? t("sansJeton") : !point ? t("touche") : refus ? t(`refus.${refus}`) : t("libre")}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={BOUTON_PRINCIPAL} disabled={envoi || !point || !depuis || refus !== null} onClick={() => point && onValider(point)}>
          {t("valider")}
        </button>
        <button type="button" className={BOUTON_SECONDAIRE} disabled={envoi} onClick={onAnnuler}>
          {t("annuler")}
        </button>
      </div>
    </div>
  );
}
