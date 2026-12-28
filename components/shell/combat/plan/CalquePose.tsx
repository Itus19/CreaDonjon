"use client";

import { apercuZone, coneDeLanterne, contourZone, ligneDeVent, poussees, zoneDeLaPose, type ContourZone, type JetonPlan, type Point, type PoseDeMur, type PoseDeZone, type PoseDuPlan, type ZoneDurable } from "@/lib/ui/planCombat";
import { enPoints, RAYON_JETON, type Dessin } from "./dessin";

type Trait = Pick<Dessin, "ecran" | "k">;
type Alentours = { jetons: readonly JetonPlan[]; zones: readonly ZoneDurable[] };

/** L'aperçu de la pose en cours, sous les jetons : la même teinte pour tous les outils (accent translucide, trait accent). */
export default function CalquePose({ pose, jetons, zones, ecran, k }: Trait & Alentours & { pose: PoseDuPlan | null }) {
  const place = (id: string | undefined) => jetons.find((j) => j.id === id)?.pos ?? null;
  switch (pose?.genre) {
    case "zone":
      return <ApercuDeZone pose={pose} jetons={jetons} ecran={ecran} k={k} />;
    case "teleportation": {
      const lanceur = place(pose.demande.lanceurId);
      return (
        <>
          {lanceur && <Portee centre={lanceur} rayon={pose.demande.porteeM} ecran={ecran} k={k} />}
          {pose.point && <circle cx={ecran(pose.point).x} cy={ecran(pose.point).y} r={RAYON_JETON} className="fill-accent/15 stroke-accent" strokeWidth={2} data-testid="plan-arrivee" />}
        </>
      );
    }
    case "saut": {
      const de = place(pose.jetonId);
      if (!pose.vers || !de) return null;
      return (
        <g pointerEvents="none" data-testid="plan-arrivee">
          <line x1={ecran(de).x} y1={ecran(de).y} x2={ecran(pose.vers).x} y2={ecran(pose.vers).y} className="stroke-accent" strokeWidth={2} strokeDasharray="6 5" />
          <circle cx={ecran(pose.vers).x} cy={ecran(pose.vers).y} r={RAYON_JETON} className="fill-accent/15 stroke-accent" strokeWidth={2} />
        </g>
      );
    }
    case "direction": {
      const zone = zones.find((z) => z.id === pose.zoneId);
      const depuis = place(zone?.ancreId);
      const vers = pose.vers ?? pose.visee;
      if (!zone || !depuis || !vers) return null;
      const trace = zone.ligne ? ligneDeVent(zone.ligne, depuis, vers) : zone.faisceau ? coneDeLanterne(zone.faisceau, depuis, vers) : null;
      return <Contour contour={trace} pointille={!pose.vers} ecran={ecran} k={k} />;
    }
    case "mur":
      return <ApercuDuMur pose={pose} jetons={jetons} zones={zones} ecran={ecran} k={k} />;
    default:
      return null;
  }
}

function Contour({ contour, pointille = false, ecran, k }: Trait & { contour: ContourZone | null; pointille?: boolean }) {
  if (!contour) return null;
  const trait = { className: "fill-accent/15 stroke-accent", strokeWidth: 2, strokeDasharray: pointille ? "6 5" : undefined, "data-testid": "plan-pose-contour" };
  return contour.type === "cercle" ? (
    <circle cx={ecran(contour.centre).x} cy={ecran(contour.centre).y} r={contour.rayon * k} {...trait} />
  ) : (
    <polygon points={enPoints(contour.points, ecran)} strokeLinejoin="round" {...trait} />
  );
}

function Portee({ centre, rayon, ecran, k }: Trait & { centre: Point; rayon: number }) {
  return <circle cx={ecran(centre).x} cy={ecran(centre).y} r={rayon * k} className="fill-none stroke-accent" strokeWidth={2} strokeDasharray="6 5" data-testid="plan-portee" />;
}

function Repere({ p, ecran }: Pick<Dessin, "ecran"> & { p: Point }) {
  return <circle cx={ecran(p).x} cy={ecran(p).y} r={5} className="fill-accent" />;
}

function ApercuDeZone({ pose, jetons, ecran, k }: Trait & { pose: PoseDeZone; jetons: readonly JetonPlan[] }) {
  const zone = zoneDeLaPose(pose, jetons);
  const apercu = apercuZone({ zone, jetons, point: pose.point, aim: pose.aim });
  return (
    <>
      {apercu.etat === "ok" && <Contour contour={contourZone(zone.spec, apercu.origine, apercu.aim)} ecran={ecran} k={k} />}
      {pose.point && <Repere p={pose.point} ecran={ecran} />}
      {pose.aim && <circle cx={ecran(pose.aim).x} cy={ecran(pose.aim).y} r={5} className="fill-none stroke-accent" strokeWidth={2} />}
    </>
  );
}

function ApercuDuMur({ pose, jetons, zones, ecran, k }: Trait & Alentours & { pose: PoseDeMur }) {
  const mur = zones.find((z) => z.id === pose.zoneId)?.mur;
  if (!mur) return null;
  const large = Math.max(3, mur.epaisseur * k);
  const { a, b, coudes } = pose;
  const d = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
  // Le tracé s'arrête à la taille de la fiche, comme au serveur.
  const l = Math.min(Math.max(d, 0.5), mur.tailleMax);
  const fin = a && b && d > 0 ? { x: a.x + ((b.x - a.x) / d) * l, y: a.y + ((b.y - a.y) / d) * l } : a;
  return (
    <g pointerEvents="none" data-testid="plan-mur-en-pose">
      {a && b && fin && mur.forme === "ligne" && <line x1={ecran(a).x} y1={ecran(a).y} x2={ecran(fin).x} y2={ecran(fin).y} className="stroke-accent" strokeWidth={large} strokeOpacity={0.5} />}
      {a && b && mur.forme === "anneau" && <circle cx={ecran(a).x} cy={ecran(a).y} r={l * k} className="fill-none stroke-accent" strokeWidth={large} strokeOpacity={0.5} />}
      {coudes.length > 1 && <polyline points={enPoints(coudes, ecran)} className="fill-none stroke-accent" strokeWidth={large} strokeOpacity={0.5} strokeLinejoin="round" />}
      {[...(a ? [a] : []), ...coudes].map((p, i) => (
        <Repere key={i} p={p} ecran={ecran} />
      ))}
      {/* V4-181 (esquisse A) : une flèche par créature prise dedans, vers le côté où elle sera poussée. */}
      {poussees(pose, { jetons, zones }).map((x) => (
        <Fleche key={x.id} id={x.id} de={ecran(x.de)} vers={ecran(x.vers)} />
      ))}
    </g>
  );
}

function Fleche({ id, de, vers }: { id: string; de: Point; vers: Point }) {
  const n = Math.hypot(vers.x - de.x, vers.y - de.y) || 1;
  const ux = (vers.x - de.x) / n;
  const uy = (vers.y - de.y) / n;
  const bout = { x: de.x + ux * (RAYON_JETON + 22), y: de.y + uy * (RAYON_JETON + 22) };
  return (
    <g data-fleche={id}>
      <line x1={de.x + ux * (RAYON_JETON + 2)} y1={de.y + uy * (RAYON_JETON + 2)} x2={bout.x} y2={bout.y} className="stroke-accent" strokeWidth={3} />
      <polygon points={`${bout.x + ux * 8},${bout.y + uy * 8} ${bout.x - uy * 6},${bout.y + ux * 6} ${bout.x + uy * 6},${bout.y - ux * 6}`} className="fill-accent" />
    </g>
  );
}
