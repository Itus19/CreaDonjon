"use client";

import { traitsDesPans, type JetonPlan, type ZoneDurable } from "@/lib/ui/planCombat";
import { enPoints, type Dessin } from "./dessin";

/** V4-179 : les jointures des pans d'un mur qu'on brise, et ses brèches (le fond du plan, bordé de pointillés). Le mur lui-même est une zone peinte (`CalqueZones`). */
export default function CalqueMurs({ zones, jetons, ecran, k }: Pick<Dessin, "ecran" | "k"> & { zones: readonly ZoneDurable[]; jetons: readonly JetonPlan[] }) {
  return (
    <>
      {zones.map((z) => {
        const centre = z.mur?.pans ? jetons.find((j) => j.id === z.ancreId)?.pos : undefined;
        if (!z.mur || !centre) return null;
        const traits = traitsDesPans(z.mur, centre);
        const large = Math.max(6, (Math.max(z.mur.epaisseur, 0.3) + 0.2) * k);
        return (
          <g key={`pans-${z.id}`} pointerEvents="none" data-testid="plan-pans">
            {traits.jointures.map(([a, b], i) => (
              <line key={i} x1={ecran(a).x} y1={ecran(a).y} x2={ecran(b).x} y2={ecran(b).y} className="stroke-ink-soft" strokeWidth={1.5} />
            ))}
            {traits.breches.map((pts, i) => {
              const points = enPoints(pts, ecran);
              return (
                <g key={`b-${i}`} data-testid="plan-breche">
                  <polyline points={points} className="fill-none stroke-panel-sunken" strokeWidth={large} />
                  <polyline points={points} className="fill-none stroke-ink-muted" strokeWidth={1.5} strokeDasharray="4 4" />
                </g>
              );
            })}
          </g>
        );
      })}
    </>
  );
}
