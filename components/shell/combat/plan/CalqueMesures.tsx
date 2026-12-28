"use client";

import { useTranslations } from "next-intl";
import type { JetonPlan } from "@/lib/ui/planCombat";
import type { traceDElan } from "@/src/core/rules/obstaclesDuCombat";
import type { Dessin } from "./dessin";

/** La distance entre le jeton choisi et un autre, en cases et en mètres. */
export interface Mesure {
  de: JetonPlan;
  vers: JetonPlan;
  cases: number;
  metres: number;
}

/** Le trait entre les deux jetons mesurés, sous les jetons. */
export function TraitDeMesure({ mesure, ecran }: Pick<Dessin, "ecran"> & { mesure: Mesure | null }) {
  if (!mesure?.de.pos || !mesure.vers.pos) return null;
  return (
    <g pointerEvents="none">
      <line
        x1={ecran(mesure.de.pos).x}
        y1={ecran(mesure.de.pos).y}
        x2={ecran(mesure.vers.pos).x}
        y2={ecran(mesure.vers.pos).y}
        className="stroke-ink-soft"
        strokeWidth={1.5}
        strokeDasharray="5 4"
      />
    </g>
  );
}

/** La distance écrite au milieu du trait, par-dessus tout. */
export function TexteDeMesure({ mesure, ecran }: Pick<Dessin, "ecran"> & { mesure: Mesure | null }) {
  const t = useTranslations("planCombat");
  if (!mesure?.de.pos || !mesure.vers.pos) return null;
  return (
    <text
      x={(ecran(mesure.de.pos).x + ecran(mesure.vers.pos).x) / 2}
      y={(ecran(mesure.de.pos).y + ecran(mesure.vers.pos).y) / 2 - 6}
      textAnchor="middle"
      className="pointer-events-none fill-ink text-xs font-semibold"
      paintOrder="stroke"
      strokeWidth={4}
      stroke="var(--color-panel-sunken, transparent)"
    >
      {t("casesEtMetres", { cases: mesure.cases, n: mesure.metres })}
    </text>
  );
}

/** V4-182 (esquisse A) : la course de 3 m d'un saut avec élan, derrière le jeton glissé. */
export function TraceDElan({ elan, ecran }: Pick<Dessin, "ecran"> & { elan: ReturnType<typeof traceDElan> | null }) {
  const t = useTranslations("planCombat");
  if (!elan) return null;
  return (
    <g className="pointer-events-none" data-testid="trace-elan">
      <line
        x1={ecran(elan.de).x}
        y1={ecran(elan.de).y}
        x2={ecran(elan.a).x}
        y2={ecran(elan.a).y}
        className={elan.libre ? "stroke-accent" : "stroke-danger"}
        strokeWidth={2.5}
        strokeDasharray="6 4"
      />
      <text
        x={ecran(elan.a).x}
        y={ecran(elan.a).y - 8}
        textAnchor="middle"
        className={`text-xs font-semibold ${elan.libre ? "fill-accent" : "fill-danger"}`}
        paintOrder="stroke"
        strokeWidth={4}
        stroke="var(--color-panel-sunken, transparent)"
      >
        {t(elan.libre ? "elan" : "elanSansPlace")}
      </text>
    </g>
  );
}
