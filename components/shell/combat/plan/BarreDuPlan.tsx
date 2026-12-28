"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { JetonPlan, PoseDuPlan, ZoneDurable } from "@/lib/ui/planCombat";
import { BOUTON_PETIT } from "./dessin";

export interface BarreDuPlanProps {
  pose: PoseDuPlan | null;
  onOuvrir: (pose: PoseDuPlan) => void;
  onZoom: (facteur: number) => void;
  onRecentrer: () => void;
  /** « Tout ranger » ; absent quand rien ne peut l'être. */
  onToutRanger?: () => void;
  onObstacles?: () => void;
  onPieges?: () => void;
  /** Retourner le côté actif d'un mur. Absent : les murs et les vents se peignent sans outils. */
  onRetourner?: (zoneId: string) => void;
  /** V4-182 : les jetons d'ici dont la capsule du tour a choisi un saut. */
  sauteurs: readonly JetonPlan[];
  /** Le jeton choisi, quand on peut le retirer du plan. */
  aRetirer: JetonPlan | null;
  onRetirer: (id: string) => void;
  zones: readonly ZoneDurable[];
  jetons: readonly JetonPlan[];
}

type Outil = "zone" | "mur" | "deplacer";
interface Choix {
  cle: string;
  texte: string;
  aide?: string;
  faire: () => void;
}

const OUTIL_DE: Record<PoseDuPlan["genre"], Outil> = { zone: "zone", direction: "zone", mur: "mur", teleportation: "deplacer", saut: "deplacer" };

/**
 * V4-209 — la barre du plan : la vue, puis les outils (§2.3 de la grammaire), toujours dans cet ordre. Un outil
 * sans objet est absent. Un seul choix s'ouvre d'un toucher ; plusieurs se déplient sous la barre. Pendant une
 * pose, l'outil en cours reste allumé et les autres attendent.
 */
export default function BarreDuPlan({ pose, onOuvrir, onZoom, onRecentrer, onToutRanger, onObstacles, onPieges, onRetourner, sauteurs, aRetirer, onRetirer, zones, jetons }: BarreDuPlanProps) {
  const t = useTranslations("planCombat");
  const [deplie, setDeplie] = useState<Outil | null>(null);
  const enCours = pose ? OUTIL_DE[pose.genre] : null;

  const choix: Record<Outil, Choix[]> = {
    zone: !onRetourner
      ? []
      : zones.flatMap((z): Choix[] => {
          const faire = () => onOuvrir({ genre: "direction", zoneId: z.id });
          if (z.ligne?.dirigeable) return [{ cle: z.id, texte: t(z.ligne.angle === null ? "ventDiriger" : "ventTourner", { nom: z.label }), faire }];
          // V4-187 (esquisse A) : tourner la lanterne sourde, sans action.
          if (z.faisceau?.tournable) return [{ cle: z.id, texte: t("lanterneTourner", { nom: jetons.find((j) => j.id === z.ancreId)?.label ?? z.label }), faire }];
          return [];
        }),
    mur: !onRetourner
      ? []
      : zones.flatMap((z): Choix[] =>
          !z.mur?.posable
            ? []
            : [
                { cle: z.id, texte: t("murPoser", { nom: z.label }), faire: () => onOuvrir({ genre: "mur", zoneId: z.id, coudes: [], retournes: [] }) },
                ...(z.mur.cote ? [{ cle: `${z.id}:cote`, texte: t("murRetourner"), aide: t("murRetournerAide", { nom: z.label }), faire: () => onRetourner(z.id) }] : []),
              ]
        ),
    deplacer: sauteurs.map((j) => ({ cle: j.id, texte: t("pose.sauter", { nom: j.label }), faire: () => onOuvrir({ genre: "saut", jetonId: j.id }) })),
  };
  const presents = (["zone", "mur", "deplacer"] as const).filter((o) => choix[o].length > 0 || enCours === o);
  const ouvert = pose === null && deplie !== null && choix[deplie].length > 1 ? deplie : null;

  return (
    <div className="flex shrink-0 flex-col gap-2" data-testid="barre-du-plan">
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
        {presents.length > 0 && <span className="h-6 w-px bg-edge" aria-hidden="true" />}
        {presents.map((o) => {
          const seul = choix[o].length === 1 ? choix[o][0] : null;
          const actif = enCours === o || ouvert === o;
          return (
            <button
              key={o}
              type="button"
              data-outil={o}
              aria-pressed={enCours === o}
              aria-expanded={pose === null && !seul ? ouvert === o : undefined}
              title={seul?.texte}
              disabled={pose !== null && enCours !== o}
              onClick={() => {
                if (pose) return;
                if (seul) seul.faire();
                else setDeplie(ouvert === o ? null : o);
              }}
              className={`min-h-11 rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50 ${actif ? "border-accent bg-accent/15 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
            >
              {t(`outil.${o}`)}
              {pose === null && !seul && <span aria-hidden="true"> {ouvert === o ? "▴" : "▾"}</span>}
            </button>
          );
        })}
        {onObstacles && (
          <button type="button" className={BOUTON_PETIT} disabled={pose !== null} onClick={onObstacles}>
            {t("obstacles.ouvrir")}
          </button>
        )}
        {onPieges && (
          <button type="button" className={BOUTON_PETIT} disabled={pose !== null} onClick={onPieges} data-testid="plan-pieges">
            {t("pieges.ouvrir")}
          </button>
        )}
        {aRetirer && (
          <button type="button" className={`${BOUTON_PETIT} border-danger text-danger`} onClick={() => onRetirer(aRetirer.id)}>
            {t("retirerDuPlan", { nom: aRetirer.label })}
          </button>
        )}
      </div>
      {ouvert && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t(`outil.${ouvert}`)} data-testid="choix-de-l-outil">
          {choix[ouvert].map((c) => (
            <button
              key={c.cle}
              type="button"
              className={BOUTON_PETIT}
              aria-label={c.aide}
              onClick={() => {
                setDeplie(null);
                c.faire();
              }}
            >
              {c.texte}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
