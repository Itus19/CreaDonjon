"use client";

import { useTranslations } from "next-intl";
import { etapesZone, longueurRestante } from "@/lib/ui/planCombat";
import type { CorpsDeMur } from "@/lib/ui/planCombatApi";
import { BOUTON_PETIT } from "./dessin";
import type { OutilDuPlan, PoseDuPlan } from "./outilDuPlan";

/** Ce que l'outil en cours attend, écrit sous le plan ; la poussée et le mur à coudes s'y valident. */
export default function ConsigneDePose({ outil, nbPris, onPose, onEnvoyer }: { outil: OutilDuPlan | null; /** Les créatures prises dans le mur qu'on pose. */ nbPris: number; onPose: (pose: PoseDuPlan | null) => void; onEnvoyer: (corps: CorpsDeMur) => void }) {
  const t = useTranslations("planCombat");
  if (outil?.genre === "poussee") {
    const { zoneId, a, b, retournes } = outil;
    return (
      <div className="flex flex-wrap items-center gap-2" data-testid="plan-poussee-consigne">
        <span className="text-ink-soft">{t("pousseeConsigne", { nom: outil.label, n: nbPris })}</span>
        <button
          type="button"
          className={`${BOUTON_PETIT} border-accent bg-accent text-accent-ink`}
          onClick={() => {
            onPose(null);
            onEnvoyer({ zoneId, a, b, ...(retournes.length > 0 ? { retournes } : {}) });
          }}
        >
          {t("pousseeValider")}
        </button>
        <button type="button" className={BOUTON_PETIT} onClick={() => onPose(null)}>
          {t("murAnnuler")}
        </button>
      </div>
    );
  }
  if (outil?.genre === "mur" && outil.coudes && outil.coudes.length > 0 && outil.tailleMax !== undefined) {
    const { id, coudes, tailleMax } = outil;
    return (
      <p className="flex flex-wrap items-center gap-2 text-ink-soft" data-testid="plan-mur-coudes-consigne">
        {t("murCoudes", { nom: outil.label, n: Math.max(0, coudes.length - 2), reste: longueurRestante(coudes, tailleMax) })}
        {coudes.length >= 2 && (
          <button
            type="button"
            className={BOUTON_PETIT}
            onClick={() => {
              onPose(null);
              onEnvoyer({ zoneId: id, points: coudes });
            }}
          >
            {t("murTerminer")}
          </button>
        )}
      </p>
    );
  }
  if (outil?.genre === "mur") {
    const etape = outil.forme === "anneau" ? (outil.a ? "bord" : "centre") : outil.a ? "fin" : "debut";
    return (
      <p className="text-ink-soft" data-testid="plan-mur-consigne">
        {t(`murEtape.${etape}`, { nom: outil.label })}
      </p>
    );
  }
  if (outil?.genre === "vent") {
    return (
      <p className="text-ink-soft" data-testid="plan-vent-consigne">
        {t(outil.lanterneDe ? "lanterneConsigne" : outil.tourner ? "ventConsigneTourner" : "ventConsigne", { nom: outil.label })}
      </p>
    );
  }
  if (outil?.genre === "zone") {
    return (
      <p className="text-ink-soft">
        {outil.consigne ?? (outil.etape ? t(`etape.${outil.etape}`) : t("zonePosee"))}
        {!outil.consigne && etapesZone(outil.zone.spec).length === 0 && ` ${t("zoneDepuisSoi")}`}
      </p>
    );
  }
  return null;
}
