"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { JetonPlan, PoseDuPlan, ZoneDurable } from "@/lib/ui/planCombat";
import BarreDeVue from "./BarreDeVue";
import { BOUTON_PETIT } from "./dessin";
import type { PeintureDuPlan } from "./outilDuPlan";

export interface BarreDuPlanProps {
  pose: PoseDuPlan | null;
  /** V4-210 : la peinture en cours (« Terrain » ou « Pièges ») : ses pinceaux se déplient sous la barre. */
  peinture: PeintureDuPlan | null;
  onOuvrir: (pose: PoseDuPlan) => void;
  onZoom: (facteur: number) => void;
  onRecentrer: () => void;
  /** « Tout ranger » ; absent quand rien ne peut l'être. */
  onToutRanger?: () => void;
  /** V4-210 (MJ seul) : ouvrir l'outil « Terrain », l'outil « Pièges ». Absents : l'outil n'est pas dans la barre. */
  onTerrain?: () => void;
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

const OUTILS = ["zone", "mur", "deplacer", "terrain", "pieges"] as const;
type Outil = (typeof OUTILS)[number];
interface Choix {
  cle: string;
  /** Absent : le nom de l'outil suffit. */
  texte?: string;
  aide?: string;
  faire: () => void;
}

const OUTIL_DE: Record<PoseDuPlan["genre"], Outil> = { zone: "zone", direction: "zone", mur: "mur", teleportation: "deplacer", saut: "deplacer" };

/**
 * V4-209 — la barre du plan : la vue, puis les outils (§2.3 de la grammaire), toujours dans cet ordre. Un outil
 * sans objet est absent : « Terrain » et « Pièges » n'existent que chez le MJ (V4-210). Un seul choix s'ouvre d'un toucher ; plusieurs se déplient sous la barre. Pendant une
 * pose ou une peinture, l'outil en cours reste allumé et les autres attendent.
 */
export default function BarreDuPlan({ pose, peinture, onOuvrir, onZoom, onRecentrer, onToutRanger, onTerrain, onPieges, onRetourner, sauteurs, aRetirer, onRetirer, zones, jetons }: BarreDuPlanProps) {
  const t = useTranslations("planCombat");
  const [deplie, setDeplie] = useState<Outil | null>(null);
  const enCours: Outil | null = peinture ? peinture.genre : pose ? OUTIL_DE[pose.genre] : null;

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
    terrain: onTerrain ? [{ cle: "terrain", faire: onTerrain }] : [],
    pieges: onPieges ? [{ cle: "pieges", faire: onPieges }] : [],
  };
  const presents = OUTILS.filter((o) => choix[o].length > 0 || enCours === o);
  const ouvert = enCours === null && deplie !== null && choix[deplie].length > 1 ? deplie : null;

  return (
    <div className="flex shrink-0 flex-col gap-2" data-testid="barre-du-plan">
      <BarreDeVue onZoom={onZoom} onRecentrer={onRecentrer}>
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
              aria-expanded={enCours === null && !seul ? ouvert === o : undefined}
              title={seul?.texte}
              disabled={enCours !== null && enCours !== o}
              onClick={() => {
                if (enCours) return;
                if (seul) seul.faire();
                else setDeplie(ouvert === o ? null : o);
              }}
              className={`min-h-11 rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50 ${actif ? "border-accent bg-accent/15 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
            >
              {t(`outil.${o}`)}
              {enCours === null && !seul && <span aria-hidden="true"> {ouvert === o ? "▴" : "▾"}</span>}
            </button>
          );
        })}
        {aRetirer && (
          <button type="button" className={`${BOUTON_PETIT} border-danger text-danger`} onClick={() => onRetirer(aRetirer.id)}>
            {t("retirerDuPlan", { nom: aRetirer.label })}
          </button>
        )}
      </BarreDeVue>
      {peinture && (
        // Une seule ligne, qui défile : pendant la peinture, le plan garde sa hauteur (V4-166).
        <div className="flex items-center gap-2 overflow-x-auto" role="group" aria-label={t(`peinture.${peinture.genre}.pinceaux`)} data-testid="pinceaux">
          {peinture.pinceaux.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={peinture.pinceauId === x.id}
              disabled={peinture.occupe}
              onClick={() => peinture.onPinceau(x.id)}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50 ${peinture.pinceauId === x.id ? "border-accent bg-accent/15 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
            >
              {x.nom}
            </button>
          ))}
        </div>
      )}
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
