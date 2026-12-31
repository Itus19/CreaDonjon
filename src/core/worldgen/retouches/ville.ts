import type { RetoucheDeVille } from "../../schemas/blocks/mapEdits";
import type { BatimentDuPlan } from "../ville/lieuxDuPlan";
import type { PlanPoint, TownPlan, TownWall } from "../ville/planDeVille";

/**
 * V5-14 (specs/generation-du-monde.md §12.5) — le palier Ville et ses
 * retouches : `(plan tiré, retouches) -> plan`. Pur ; tout se compte en mètres
 * depuis le centre. Un bâtiment rasé garde sa place vide dans son quartier : la
 * place des autres se tire de leur rang (`lieuxDuPlan.ts`), et aucun lieu ne
 * doit déménager parce qu'on a rasé la maison d'à côté.
 */
export const METRES_DE_L_ANCRE = 15;

export interface PlanRetouche {
  plan: TownPlan;
  orphelines: string[];
  /** Les bâtiments posés à la main : un lieu n'y entre que si on l'y épingle. */
  poses: ReadonlySet<string>;
  /** Le bâtiment où chaque lieu est épinglé, par identifiant de page. Le dernier épinglage l'emporte. */
  epingles: ReadonlyMap<string, BatimentDuPlan>;
}
export const cleDuBatiment = (b: BatimentDuPlan) => `${b.ward}:${b.building}`;

const contient = (forme: readonly PlanPoint[], p: PlanPoint) => {
  let dedans = false;
  for (let i = 0, j = forme.length - 1; i < forme.length; j = i++) {
    const [a, b] = [forme[i]!, forme[j]!];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans;
  }
  return dedans;
};
const auSegment = (p: PlanPoint, a: PlanPoint, b: PlanPoint): PlanPoint => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return { x: Math.round((a.x + t * dx) * 10) / 10, y: Math.round((a.y + t * dy) * 10) / 10 };
};
const loin = (a: PlanPoint, b: PlanPoint) => Math.hypot(a.x - b.x, a.y - b.y);
/** Le point d'une ligne (refermée ou non) le plus proche de `p`. */
function surLaLigne(p: PlanPoint, ligne: readonly PlanPoint[], fermee: boolean): PlanPoint {
  const points = fermee ? [...ligne, ligne[0]!] : ligne;
  return points.slice(1).map((b, k) => auSegment(p, points[k]!, b)).reduce((m, q) => (loin(q, p) < loin(m, p) ? q : m), points[0]!);
}

/** Le bâtiment qui contient ce point, ou le plus proche à moins de quinze mètres. */
export function batimentAuPoint(plan: TownPlan, p: PlanPoint): BatimentDuPlan | null {
  let mieux: (BatimentDuPlan & { m: number }) | null = null;
  for (const [ward, w] of plan.wards.entries()) for (const [building, forme] of w.buildings.entries()) {
    if (forme.length < 3) continue;
    const m = contient(forme, p) ? 0 : loin(p, surLaLigne(p, forme, true));
    if (m <= METRES_DE_L_ANCRE && (mieux === null || m < mieux.m)) mieux = { ward, building, m };
  }
  return mieux && { ward: mieux.ward, building: mieux.building };
}

const centre = (l: readonly PlanPoint[]): PlanPoint => ({ x: l.reduce((s, p) => s + p.x, 0) / l.length, y: l.reduce((s, p) => s + p.y, 0) / l.length });

function rectangle(c: PlanPoint, v: { w: number; d: number; angle: number }): PlanPoint[] {
  const a = (v.angle * Math.PI) / 180;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const [x, y] = [(i! * v.w) / 2, (j! * v.d) / 2];
    return { x: Math.round((c.x + x * Math.cos(a) - y * Math.sin(a)) * 10) / 10, y: Math.round((c.y + x * Math.sin(a) + y * Math.cos(a)) * 10) / 10 };
  });
}

type Mur = NonNullable<TownPlan["walls"]>[number];

export function retoucherLePlan(tire: TownPlan, retouches: readonly RetoucheDeVille[]): PlanRetouche {
  const orphelines: string[] = [];
  const poses = new Set<string>();
  const epingles = new Map<string, BatimentDuPlan>();
  if (retouches.length === 0) return { plan: tire, orphelines, poses, epingles };

  const quartiers = tire.wards.map((w) => ({ ...w, buildings: [...w.buildings] }));
  let plan: TownPlan = { ...tire, wards: quartiers };
  let murs: Mur[] = [];
  const pres = (p: PlanPoint, ligne: readonly PlanPoint[], fermee: boolean) => ligne.length > 1 && loin(p, surLaLigne(p, ligne, fermee)) <= METRES_DE_L_ANCRE;
  const enceintes = () => (["wall", "citadel"] as const).flatMap((cle) => (plan[cle] ? [{ cle, mur: plan[cle] }] : []));
  const enceintePres = (p: PlanPoint) => enceintes().find((e) => pres(p, e.mur.shape, true));
  const changerLEnceinte = (cle: "wall" | "citadel", mur: TownWall | null) => void (plan = { ...plan, [cle]: mur });

  for (const r of retouches) {
    let trouvee = true;
    switch (r.op) {
      case "lieu-epingler": {
        const b = batimentAuPoint(plan, r.cible);
        trouvee = b !== null;
        if (b) epingles.set(r.valeur.entity.id, b);
        break;
      }
      case "batiment-ajouter": {
        if (quartiers.length === 0) {
          trouvee = false;
          break;
        }
        const dedans = quartiers.findIndex((w) => contient(w.shape, r.cible));
        const ward = dedans >= 0 ? dedans : quartiers.reduce((m, w, k) => (loin(centre(w.shape), r.cible) < loin(centre(quartiers[m]!.shape), r.cible) ? k : m), 0);
        poses.add(cleDuBatiment({ ward, building: quartiers[ward]!.buildings.length }));
        quartiers[ward]!.buildings.push(rectangle(r.cible, r.valeur));
        break;
      }
      case "batiment-raser": {
        const b = batimentAuPoint(plan, r.cible);
        trouvee = b !== null;
        if (b) quartiers[b.ward]!.buildings[b.building] = [];
        break;
      }
      case "mur-ajouter":
        murs = [...murs, { line: r.cible.points, gates: [] }];
        break;
      case "mur-retirer": {
        const k = murs.findIndex((m) => pres(r.cible, m.line, false));
        const enceinte = enceintePres(r.cible);
        if (k >= 0) murs = murs.filter((_, x) => x !== k);
        else if (enceinte) changerLEnceinte(enceinte.cle, null);
        else trouvee = false;
        break;
      }
      case "porte-ajouter": {
        const k = murs.findIndex((m) => pres(r.cible, m.line, false));
        const enceinte = enceintePres(r.cible);
        if (k >= 0) murs = murs.map((m, x) => (x === k ? { ...m, gates: [...m.gates, surLaLigne(r.cible, m.line, false)] } : m));
        else if (enceinte) changerLEnceinte(enceinte.cle, { ...enceinte.mur, gates: [...enceinte.mur.gates, surLaLigne(r.cible, enceinte.mur.shape, true)] });
        else trouvee = false;
        break;
      }
      case "porte-retirer": {
        const sans = (gates: readonly PlanPoint[]) => {
          const proche = [...gates].sort((a, b) => loin(a, r.cible) - loin(b, r.cible))[0];
          return proche && loin(proche, r.cible) <= METRES_DE_L_ANCRE ? gates.filter((g) => g !== proche) : null;
        };
        const k = murs.findIndex((m) => sans(m.gates));
        const enceinte = enceintes().find((e) => sans(e.mur.gates));
        if (k >= 0) murs = murs.map((m, x) => (x === k ? { ...m, gates: sans(m.gates)! } : m));
        else if (enceinte) changerLEnceinte(enceinte.cle, { ...enceinte.mur, gates: sans(enceinte.mur.gates)! });
        else trouvee = false;
        break;
      }
    }
    if (!trouvee) orphelines.push(r.id);
  }
  return { plan: murs.length > 0 ? { ...plan, walls: murs } : plan, orphelines, poses, epingles };
}
