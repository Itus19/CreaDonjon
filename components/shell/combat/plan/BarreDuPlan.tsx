"use client";

import { useTranslations } from "next-intl";
import type { JetonPlan, ZoneDurable } from "@/lib/ui/planCombat";
import { BOUTON_PETIT } from "./dessin";
import type { OutilDuPlan, PoseDuPlan } from "./outilDuPlan";

export interface BarreDuPlanProps {
  outil: OutilDuPlan | null;
  onPose: (pose: PoseDuPlan | null) => void;
  onZoom: (facteur: number) => void;
  onRecentrer: () => void;
  /** « Tout ranger » ; absent quand rien ne peut l'être. */
  onToutRanger?: () => void;
  onObstacles?: () => void;
  onPieges?: () => void;
  /** Retourner le côté actif d'un mur. Absent : les murs et les vents se peignent sans boutons. */
  onRetourner?: (zoneId: string) => void;
  /** Le jeton choisi, quand on peut le retirer du plan. */
  aRetirer: JetonPlan | null;
  onRetirer: (id: string) => void;
  zones: readonly ZoneDurable[];
  jetons: readonly JetonPlan[];
}

/** Les boutons du plan : la vue, puis ce qu'on peut ouvrir ou poser selon l'outil en cours. */
export default function BarreDuPlan({ outil, onPose, onZoom, onRecentrer, onToutRanger, onObstacles, onPieges, onRetourner, aRetirer, onRetirer, zones, jetons }: BarreDuPlanProps) {
  const t = useTranslations("planCombat");
  const poseUnTrace = outil?.genre === "zone" || outil?.genre === "mur";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={BOUTON_PETIT} onClick={() => onZoom(1.5)} aria-label={t("zoomer")}>
        +
      </button>
      <button type="button" className={BOUTON_PETIT} onClick={() => onZoom(1 / 1.5)} aria-label={t("dezoomer")}>
        −
      </button>
      <button type="button" className={BOUTON_PETIT} onClick={onRecentrer}>
        {t("recentrer")}
      </button>
      {onToutRanger && (
        <button type="button" className={BOUTON_PETIT} onClick={onToutRanger}>
          {t("toutRanger")}
        </button>
      )}
      {onObstacles && !poseUnTrace && (
        <button type="button" className={BOUTON_PETIT} onClick={onObstacles}>
          {t("obstacles.ouvrir")}
        </button>
      )}
      {onPieges && !poseUnTrace && (
        <button type="button" className={BOUTON_PETIT} onClick={onPieges} data-testid="plan-pieges">
          {t("pieges.ouvrir")}
        </button>
      )}
      {onRetourner && outil === null && (
        <>
          <BoutonsDesVents zones={zones} jetons={jetons} onPose={onPose} />
          <BoutonsDesMurs zones={zones} onPose={onPose} onRetourner={onRetourner} />
        </>
      )}
      {(outil?.genre === "vent" || outil?.genre === "mur") && (
        <button type="button" className={BOUTON_PETIT} onClick={() => onPose(null)}>
          {t(outil.genre === "vent" ? "ventAnnuler" : "murAnnuler")}
        </button>
      )}
      {aRetirer && (
        <button type="button" className={`${BOUTON_PETIT} border-danger text-danger`} onClick={() => onRetirer(aRetirer.id)}>
          {t("retirerDuPlan", { nom: aRetirer.label })}
        </button>
      )}
    </div>
  );
}

function BoutonsDesVents({ zones, jetons, onPose }: Pick<BarreDuPlanProps, "zones" | "jetons" | "onPose">) {
  const t = useTranslations("planCombat");
  return (
    <>
      {zones.map(
        (z) =>
          z.ligne?.dirigeable && (
            <button
              key={z.id}
              type="button"
              className={BOUTON_PETIT}
              data-testid="plan-vent-diriger"
              onClick={() => onPose({ genre: "vent", id: z.id, label: z.label, ancreId: z.ancreId, tourner: z.ligne!.angle !== null })}
            >
              {z.ligne.angle === null ? t("ventDiriger", { nom: z.label }) : t("ventTourner", { nom: z.label })}
            </button>
          )
      )}
      {/* V4-187 (esquisse A) : tourner la lanterne sourde d'une touche, sans action. */}
      {zones.map((z) => {
        if (!z.faisceau?.tournable) return null;
        const nom = jetons.find((j) => j.id === z.ancreId)?.label ?? z.label;
        const lanterneDe = z.faisceau.entityId;
        return (
          <button key={z.id} type="button" className={BOUTON_PETIT} data-testid="plan-lanterne-tourner" onClick={() => onPose({ genre: "vent", id: z.id, label: nom, ancreId: z.ancreId, tourner: true, lanterneDe })}>
            {t("lanterneTourner", { nom })}
          </button>
        );
      })}
    </>
  );
}

function BoutonsDesMurs({ zones, onPose, onRetourner }: Pick<BarreDuPlanProps, "zones" | "onPose"> & { onRetourner: (zoneId: string) => void }) {
  const t = useTranslations("planCombat");
  return zones.map(({ id, label, mur }) => {
    if (!mur?.posable) return null;
    return (
      <span key={id} className="contents">
        <button type="button" className={BOUTON_PETIT} onClick={() => onPose({ genre: "mur", id, label, forme: mur.forme, ...(mur.formeLibre ? { coudes: [], tailleMax: mur.tailleMax } : {}) })}>
          {t("murPoser", { nom: label })}
        </button>
        {mur.cote && (
          <button type="button" className={BOUTON_PETIT} onClick={() => onRetourner(id)} aria-label={t("murRetournerAide", { nom: label })}>
            {t("murRetourner")}
          </button>
        )}
      </span>
    );
  });
}
