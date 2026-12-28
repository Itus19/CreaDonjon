"use client";

import { CASE_M } from "@/lib/ui/planCombat";
import type { Dessin } from "./dessin";
import type { PiegeSurLePlan } from "./outilDuPlan";

/** V4-96 (MJ seul) : les cases des pièges du plan, hachurées de rouge ; le piège peint en ce moment, plus marqué. */
export default function CalquePieges({ pieges, peintId, ecran, casePx }: Pick<Dessin, "ecran" | "casePx"> & { pieges: readonly PiegeSurLePlan[]; peintId: string | null }) {
  return (
    <>
      <defs>
        <pattern id="piege-mj" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={6} className="stroke-danger" strokeWidth={2} strokeOpacity={0.55} />
        </pattern>
      </defs>
      {pieges.flatMap((pg) =>
        pg.cases.map((x) => {
          const coin = ecran({ x: x.c * CASE_M, y: x.r * CASE_M });
          const actif = peintId === pg.id;
          return (
            <rect
              key={`piege:${pg.id}:${x.c}:${x.r}`}
              x={coin.x}
              y={coin.y}
              width={casePx}
              height={casePx}
              fill="url(#piege-mj)"
              className="stroke-danger"
              strokeWidth={actif ? 2 : 1}
              strokeOpacity={pg.etat === "arme" ? 1 : 0.4}
              pointerEvents="none"
              data-piege={pg.id}
            >
              <title>{pg.nom}</title>
            </rect>
          );
        }),
      )}
    </>
  );
}
