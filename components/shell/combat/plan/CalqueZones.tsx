"use client";

import { useTranslations } from "next-intl";
import { casesBruleesDuPlan, type ContourZone, type JetonPlan, type Point, type ZoneDurable, type ZonePeinte } from "@/lib/ui/planCombat";
import { enPoints, type Dessin } from "./dessin";
import type { AuraDuPlan } from "./outilDuPlan";

export type AuraPosee = AuraDuPlan & { pos: Point };

/** V4-143 : la bande du côté actif d'un mur (Mur de feu), sous le mur. */
function Bande({ contour: c, portee, ecran, k }: Pick<Dessin, "ecran" | "k"> & { contour: ContourZone; portee: number }) {
  return c.type === "cercle" ? (
    <circle cx={ecran(c.centre).x} cy={ecran(c.centre).y} r={c.rayon * k} className="fill-none stroke-danger/40" strokeWidth={Math.max(4, portee * k)} data-testid="plan-bande-mur" />
  ) : (
    <polygon points={enPoints(c.points, ecran)} className="fill-danger/20 stroke-none" data-testid="plan-bande-mur" />
  );
}

/** V4-108 (esquisse A) : les zones qui durent, peintes et nommées ; les murs et les halos des lumières y tiennent leur rang. */
export function CalqueZones({ peintes, zones, ecran, k }: Pick<Dessin, "ecran" | "k"> & { peintes: readonly ZonePeinte[]; zones: readonly ZoneDurable[] }) {
  const portee = zones.find((z) => z.mur?.portee)?.mur?.portee ?? 3;
  return (
    <>
      {peintes.map((z) => (
        <g key={z.id} pointerEvents="none" data-zone={z.id}>
          {z.bande && <Bande contour={z.bande} portee={portee} ecran={ecran} k={k} />}
          {z.contour.type === "cercle" ? (
            <circle cx={ecran(z.contour.centre).x} cy={ecran(z.contour.centre).y} r={z.contour.rayon * k} className={z.traitSeul ? `${z.teinte} fill-none` : z.teinte} strokeWidth={z.traitSeul ? 4 : 1.5} />
          ) : (
            <polygon points={enPoints(z.contour.points, ecran)} className={z.teinte} strokeWidth={1.5} strokeLinejoin="round" />
          )}
          <text x={ecran(z.etiquette).x} y={ecran(z.etiquette).y - 4} textAnchor="middle" className={`${z.texte} text-xs`}>
            {z.label}
          </text>
        </g>
      ))}
    </>
  );
}

/** V4-166 : les auras, sous les zones et les jetons ; un rayon mesuré de centre à centre, comme le moteur (`aurasCovering`). */
export function CalqueAuras({ auras, ecran, k }: Pick<Dessin, "ecran" | "k"> & { auras: readonly AuraPosee[] }) {
  return (
    <>
      {auras.map((a) => (
        <circle key={`aura-${a.porteurId}`} cx={ecran(a.pos).x} cy={ecran(a.pos).y} r={a.rayonM * k} className="fill-accent/[0.07] stroke-accent" strokeWidth={1.5} strokeDasharray="6 4" pointerEvents="none" data-aura={a.porteurId} />
      ))}
    </>
  );
}

/** V4-195 (Toile d'araignée) : les cases que le feu a prises, comme les brèches d'un mur (le fond du plan, bordé de pointillés) ; une case qui brûle encore ce round, teintée de danger. */
export function CalqueToiles({ zones, jetons, ecran, k }: Pick<Dessin, "ecran" | "k"> & { zones: readonly ZoneDurable[]; jetons: readonly JetonPlan[] }) {
  return (
    <>
      {zones.map((z) => {
        const centre = z.toile ? jetons.find((j) => j.id === z.ancreId)?.pos : undefined;
        if (!centre) return null;
        return (
          <g key={`toile-${z.id}`} pointerEvents="none" data-testid="plan-toile">
            {casesBruleesDuPlan(z, centre).map((c, i) => (
              <rect
                key={i}
                x={ecran({ x: c.x, y: c.y }).x}
                y={ecran({ x: c.x, y: c.y }).y}
                width={c.cote * k}
                height={c.cote * k}
                className={c.enFeu ? "fill-danger/40 stroke-danger" : "fill-panel-sunken stroke-ink-muted"}
                strokeWidth={1.5}
                strokeDasharray={c.enFeu ? undefined : "4 4"}
                data-testid={c.enFeu ? "plan-case-en-feu" : "plan-case-brulee"}
              />
            ))}
          </g>
        );
      })}
    </>
  );
}

/** La légende des auras, sous le plan. */
export function LegendeDesAuras({ auras }: { auras: readonly AuraPosee[] }) {
  const t = useTranslations("planCombat");
  if (auras.length === 0) return null;
  return (
    <ul className="flex shrink-0 flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft" aria-label={t("auras.legende")} data-testid="legende-auras">
      {auras.map((a) => (
        <li key={a.porteurId} className="flex items-center gap-1.5">
          <svg width={14} height={14} aria-hidden="true" className="shrink-0">
            <circle cx={7} cy={7} r={6} className="fill-accent/[0.07] stroke-accent" strokeWidth={1.5} strokeDasharray="3 2" />
          </svg>
          {t("auras.protection", { nom: a.nom, n: a.rayonM })}
        </li>
      ))}
    </ul>
  );
}
