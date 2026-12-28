"use client";

import { coneDeLanterne, contourZone, ligneDeVent, type ApercuZone, type JetonPlan, type ZoneDurable } from "@/lib/ui/planCombat";
import type { apercuDeLaPoussee } from "@/src/core/rules/zones";
import { enPoints, RAYON_JETON, type Dessin } from "./dessin";
import type { OutilDuPlan, PoseDeMur, PoseDePoussee, PoseDeVent, ZonePosee } from "./outilDuPlan";

type Trait = Pick<Dessin, "ecran" | "k">;
export type PrisDansLeMur = ReturnType<typeof apercuDeLaPoussee>;

/** L'aperçu de l'outil en cours, sous les jetons : un dessin par genre d'outil. La peinture n'en a pas (ses cases sont celles du terrain ou du piège). */
export default function CalquePose({ outil, apercu, pris, jetons, zones, ecran, k }: Trait & { outil: OutilDuPlan | null; apercu: ApercuZone | null; pris: PrisDansLeMur; jetons: readonly JetonPlan[]; zones: readonly ZoneDurable[] }) {
  switch (outil?.genre) {
    case "zone":
      return <ApercuDeZone pose={outil} apercu={apercu} jetons={jetons} ecran={ecran} k={k} />;
    case "vent":
      return <ApercuDuVent pose={outil} jetons={jetons} zones={zones} ecran={ecran} />;
    case "mur":
      return <ApercuDuMur pose={outil} ecran={ecran} />;
    case "poussee":
      return <ApercuDeLaPoussee pose={outil} pris={pris} ecran={ecran} k={k} />;
    default:
      return null;
  }
}

function ApercuDeZone({ pose, apercu, jetons, ecran, k }: Trait & { pose: ZonePosee; apercu: ApercuZone | null; jetons: readonly JetonPlan[] }) {
  const contour = apercu?.etat === "ok" ? contourZone(pose.zone.spec, apercu.origine, apercu.aim) : null;
  const lanceur = pose.cercleDePortee ? jetons.find((j) => j.id === pose.zone.lanceurId)?.pos : null;
  return (
    <>
      {contour?.type === "cercle" && (
        <circle cx={ecran(contour.centre).x} cy={ecran(contour.centre).y} r={contour.rayon * k} className="fill-accent/15 stroke-accent" strokeWidth={2} />
      )}
      {contour?.type === "polygone" && <polygon points={enPoints(contour.points, ecran)} className="fill-accent/15 stroke-accent" strokeWidth={2} strokeLinejoin="round" />}
      {lanceur && pose.zone.portee !== undefined && (
        <circle cx={ecran(lanceur).x} cy={ecran(lanceur).y} r={pose.zone.portee * k} className="fill-none stroke-accent" strokeWidth={2} strokeDasharray="6 5" data-testid="plan-portee" />
      )}
      {pose.point && <circle cx={ecran(pose.point).x} cy={ecran(pose.point).y} r={5} className="fill-accent" />}
      {pose.aim && <circle cx={ecran(pose.aim).x} cy={ecran(pose.aim).y} r={5} className="fill-none stroke-accent" strokeWidth={2} />}
    </>
  );
}

function ApercuDuVent({ pose, jetons, zones, ecran }: Pick<Dessin, "ecran"> & { pose: PoseDeVent; jetons: readonly JetonPlan[]; zones: readonly ZoneDurable[] }) {
  const depuis = jetons.find((j) => j.id === pose.ancreId)?.pos;
  const visee = zones.find((z) => z.id === pose.id);
  if (!pose.visee || !depuis || !visee) return null;
  const trace = visee.ligne ? ligneDeVent(visee.ligne, depuis, pose.visee) : visee.faisceau ? coneDeLanterne(visee.faisceau, depuis, pose.visee) : null;
  return trace?.type === "polygone" ? (
    <polygon points={enPoints(trace.points, ecran)} className="fill-accent/15 stroke-accent" strokeWidth={2} strokeDasharray="6 5" data-testid="plan-vent-apercu" />
  ) : null;
}

function ApercuDuMur({ pose, ecran }: Pick<Dessin, "ecran"> & { pose: PoseDeMur }) {
  const coudes = pose.coudes ?? [];
  return (
    <>
      {pose.a && <circle cx={ecran(pose.a).x} cy={ecran(pose.a).y} r={5} className="fill-accent" data-testid="plan-mur-a" />}
      {coudes.length > 0 && (
        <g data-testid="plan-mur-coudes">
          {coudes.length > 1 && <polyline points={enPoints(coudes, ecran)} className="fill-none stroke-accent" strokeWidth={3} strokeLinejoin="round" />}
          {coudes.map((c, i) => (
            <circle key={i} cx={ecran(c).x} cy={ecran(c).y} r={4} className="fill-accent" />
          ))}
        </g>
      )}
    </>
  );
}

/** V4-181 (esquisse A) : le mur tracé, pas encore posé, et une flèche par créature prise dedans vers le côté où elle sera poussée. */
function ApercuDeLaPoussee({ pose: { a, b, mur }, pris, ecran, k }: Trait & { pose: PoseDePoussee; pris: PrisDansLeMur }) {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const l = Math.min(Math.max(d, 0.5), mur.tailleMax);
  const fin = d === 0 ? a : { x: a.x + ((b.x - a.x) / d) * l, y: a.y + ((b.y - a.y) / d) * l };
  const large = Math.max(3, mur.epaisseur * k);
  return (
    <g pointerEvents="none" data-testid="plan-poussee">
      {mur.forme === "ligne" ? (
        <line x1={ecran(a).x} y1={ecran(a).y} x2={ecran(fin).x} y2={ecran(fin).y} className="stroke-ink-muted" strokeWidth={large} strokeOpacity={0.6} />
      ) : (
        <circle cx={ecran(a).x} cy={ecran(a).y} r={l * k} className="fill-none stroke-ink-muted" strokeWidth={large} strokeOpacity={0.6} />
      )}
      {pris.map((x) => {
        const de = ecran(x.de);
        const vers = ecran(x.vers);
        const n = Math.hypot(vers.x - de.x, vers.y - de.y) || 1;
        const ux = (vers.x - de.x) / n;
        const uy = (vers.y - de.y) / n;
        const bout = { x: de.x + ux * (RAYON_JETON + 22), y: de.y + uy * (RAYON_JETON + 22) };
        const pointe = `${bout.x + ux * 8},${bout.y + uy * 8} ${bout.x - uy * 6},${bout.y + ux * 6} ${bout.x + uy * 6},${bout.y - ux * 6}`;
        return (
          <g key={x.id} data-fleche={x.id}>
            <line x1={de.x + ux * (RAYON_JETON + 2)} y1={de.y + uy * (RAYON_JETON + 2)} x2={bout.x} y2={bout.y} className="stroke-accent" strokeWidth={3} />
            <polygon points={pointe} className="fill-accent" />
          </g>
        );
      })}
    </g>
  );
}
