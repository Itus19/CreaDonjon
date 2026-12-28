"use client";

import { useTranslations } from "next-intl";
import { compteParSorte } from "@/lib/ui/obstaclesPlan";
import { CASE_M, type Cadre } from "@/lib/ui/planCombat";
import type { Obstacle, ObstacleKind } from "@/src/core/rules/obstaclesDuCombat";
import type { Dessin } from "./dessin";

/** V4-161 : une teinte sobre par sorte, lisible sur le fond sombre et sans dépendre de la couleur seule (motif distinct). */
const MOTIF_OBSTACLE: Record<ObstacleKind, { motif: string | null; fond: string; trait: string; pointille?: string }> = {
  wall: { motif: null, fond: "fill-ink-muted", trait: "stroke-ink" },
  three_quarters: { motif: "obstacle-trois-quarts", fond: "", trait: "stroke-accent" },
  half: { motif: "obstacle-moitie", fond: "", trait: "stroke-accent", pointille: "4 3" },
  difficult: { motif: "obstacle-difficile", fond: "", trait: "stroke-success", pointille: "1 3" },
  // V4-182 (esquisse A) : l'eau en vagues bleues, la paroi en hachures verticales, le vide en noir plein.
  water: { motif: "obstacle-eau", fond: "", trait: "stroke-hp-temp" },
  sheer: { motif: "obstacle-paroi", fond: "", trait: "stroke-ink-soft" },
  void: { motif: null, fond: "fill-bg", trait: "stroke-edge-strong", pointille: "2 2" },
  // V4-182 (esquisse A) : l'obstacle bas en briques basses (ocre), le haut en gris plein strié.
  low: { motif: "obstacle-bas", fond: "", trait: "stroke-accent", pointille: "6 2" },
  high: { motif: "obstacle-haut", fond: "", trait: "stroke-ink" },
  // V4-96 (esquisse C) : un piège repéré, en pointillé rouge.
  trap: { motif: null, fond: "fill-danger/15", trait: "stroke-danger", pointille: "3 3" },
};

/** V4-155 : la grille de 1,50 m, tue quand ses cases deviennent trop petites. */
export function GrilleDuPlan({ cadre, ecran, casePx }: Pick<Dessin, "ecran" | "casePx"> & { cadre: Cadre }) {
  if (casePx < 8) return null;
  const grille = ecran({ x: 0, y: 0 });
  return (
    <>
      <defs>
        <pattern id="plan-grille" x={grille.x} y={grille.y} width={casePx} height={casePx} patternUnits="userSpaceOnUse">
          <path d={`M ${casePx} 0 L 0 0 L 0 ${casePx}`} className="fill-none stroke-edge" strokeWidth={1} />
        </pattern>
      </defs>
      <rect width={cadre.largeur} height={cadre.hauteur} fill="url(#plan-grille)" pointerEvents="none" data-testid="plan-grille" />
    </>
  );
}

/** Les motifs des cases peintes, dont se servent le plan et sa légende. */
export function MotifsDeTerrain() {
  return (
    <defs>
      <pattern id="obstacle-trois-quarts" width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1={0} y1={0} x2={0} y2={7} className="stroke-accent" strokeWidth={3.5} />
      </pattern>
      <pattern id="obstacle-moitie" width={9} height={9} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1={0} y1={0} x2={0} y2={9} className="stroke-accent" strokeWidth={1.5} strokeOpacity={0.7} />
      </pattern>
      <pattern id="obstacle-difficile" width={9} height={9} patternUnits="userSpaceOnUse">
        <circle cx={4.5} cy={4.5} r={1.5} className="fill-success" fillOpacity={0.7} />
      </pattern>
      <pattern id="obstacle-eau" width={12} height={8} patternUnits="userSpaceOnUse">
        <path d="M0 4 Q3 1 6 4 T12 4" fill="none" className="stroke-hp-temp" strokeWidth={1.2} strokeOpacity={0.8} />
      </pattern>
      <pattern id="obstacle-paroi" width={6} height={6} patternUnits="userSpaceOnUse">
        <line x1={1.5} y1={0} x2={1.5} y2={6} className="stroke-ink-soft" strokeWidth={1.5} strokeOpacity={0.7} />
      </pattern>
      <pattern id="obstacle-bas" width={12} height={6} patternUnits="userSpaceOnUse">
        <path d="M0 5.5 H12 M6 2.5 V5.5" fill="none" className="stroke-accent" strokeWidth={1.2} strokeOpacity={0.75} />
      </pattern>
      <pattern id="obstacle-haut" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width={6} height={6} className="fill-ink-muted" fillOpacity={0.45} />
        <line x1={0} y1={0} x2={0} y2={6} className="stroke-ink" strokeWidth={2} strokeOpacity={0.6} />
      </pattern>
    </defs>
  );
}

/** V4-161 : les cases peintes (murs, abris, terrain, eau, hauteurs). */
export function CalqueTerrain({ obstacles, ecran, casePx }: Pick<Dessin, "ecran" | "casePx"> & { obstacles: readonly Obstacle[] }) {
  return (
    <>
      {obstacles.map((o) => {
        const m = MOTIF_OBSTACLE[o.k];
        const coin = ecran({ x: o.c * CASE_M, y: o.r * CASE_M });
        return (
          <rect
            key={`${o.c}:${o.r}`}
            x={coin.x}
            y={coin.y}
            width={casePx}
            height={casePx}
            fill={m.motif ? `url(#${m.motif})` : undefined}
            className={`${m.fond} ${m.trait}`}
            fillOpacity={o.k === "wall" || o.k === "void" ? 0.85 : undefined}
            strokeWidth={1}
            strokeDasharray={m.pointille}
            pointerEvents="none"
            data-obstacle={o.k}
          />
        );
      })}
    </>
  );
}

/** La légende sous le plan : une ligne par sorte peinte. */
export function LegendeDuTerrain({ obstacles }: { obstacles: readonly Obstacle[] }) {
  const t = useTranslations("planCombat");
  if (obstacles.length === 0) return null;
  return (
    <ul className="flex shrink-0 flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft" aria-label={t("obstacles.legende")} data-testid="legende-obstacles">
      {(Object.entries(compteParSorte(obstacles)) as [ObstacleKind, number][])
        .filter(([, n]) => n > 0)
        .map(([k, n]) => (
          <li key={k} className="flex items-center gap-1.5">
            <svg width={14} height={14} aria-hidden="true" className="shrink-0">
              <rect width={14} height={14} fill={MOTIF_OBSTACLE[k].motif ? `url(#${MOTIF_OBSTACLE[k].motif})` : undefined} className={`${MOTIF_OBSTACLE[k].fond} ${MOTIF_OBSTACLE[k].trait}`} fillOpacity={k === "wall" || k === "void" ? 0.85 : undefined} strokeWidth={1} strokeDasharray={MOTIF_OBSTACLE[k].pointille} />
            </svg>
            {t(`obstacles.sorte.${k}`, { n })}
          </li>
        ))}
    </ul>
  );
}
