import { distance, type Point } from "../rules/geometry";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";

/**
 * V3.2-128 (ADR 0132, ADR 0104 §2) — le plan de la pièce dit au récit, en
 * fonctions PURES : les repères, les sorties et la place des gens (encadrés
 * comme donnée par l'appelant, règle 10). Le plan l'emporte sur le récit, et
 * depuis V4-21 le récit n'y ajoute plus rien.
 */

type Side = SpacePlan["exits"][number]["side"];

const COTE: Record<Side, string> = { north: "au nord", south: "au sud", east: "à l'est", west: "à l'ouest" };

/** Un repère est « près » de quelqu'un à moins de ce nombre de mètres. */
const PRES_DE = 1.5;

function distanceAuMeuble(p: Point, f: PlanFurniture): number {
  const dx = Math.max(f.x - p.x, 0, p.x - (f.x + f.w));
  const dy = Math.max(f.y - p.y, 0, p.y - (f.y + f.d));
  return Math.hypot(dx, dy);
}

/** « de la cheminée », « du comptoir », « de l'âtre ». */
function de(landmark: string): string {
  const l = landmark.trim();
  if (/^le\s/i.test(l)) return `du ${l.slice(3)}`;
  if (/^les\s/i.test(l)) return `des ${l.slice(4)}`;
  return `de ${l}`;
}

function repereProche(plan: SpacePlan, p: Point): string | null {
  let best: { landmark: string; d: number } | null = null;
  for (const f of plan.furniture) {
    const d = distanceAuMeuble(p, f);
    if (d <= PRES_DE && (!best || d < best.d)) best = { landmark: f.landmark, d };
  }
  return best?.landmark ?? null;
}

export interface PlanDuRecit {
  reperes: string[];
  sorties: string[];
  places: string[];
}

/**
 * Ce que le récit peut citer de la pièce. `nomDeSortie` nomme la destination
 * d'une sortie quand le personnage la connaît (`null` : il voit la porte, pas
 * où elle mène). `people` : les présents tels que le joueur les nomme ;
 * leur place n'est dite que s'ils sont posés.
 */
export function planPourLeRecit(params: {
  plan: SpacePlan;
  at: Readonly<Record<string, Point>>;
  pcId: string;
  people: readonly { id: string; name: string }[];
  nomDeSortie: (to: string) => string | null;
}): PlanDuRecit {
  const { plan, at } = params;
  const vus = new Set<string>();
  const reperes: string[] = [];
  for (const f of plan.furniture) {
    const libelle = f.broken ? `${f.landmark} (en morceaux)` : f.landmark;
    if (vus.has(libelle)) continue;
    vus.add(libelle);
    reperes.push(libelle);
  }
  const sorties = plan.exits.map((e) => {
    const vers = params.nomDeSortie(e.to);
    return `${COTE[e.side]}${vers ? `, vers ${vers}` : ""}`;
  });
  const pc = at[params.pcId];
  const places: string[] = [];
  if (pc) {
    const r = repereProche(plan, pc);
    places.push(`Le personnage : ${r ? `près ${de(r)}` : "au milieu de la pièce"}`);
  }
  for (const p of params.people) {
    const ici = at[p.id];
    if (!ici) continue;
    const r = repereProche(plan, ici);
    const loin = pc ? `, à ${String(Math.round(distance(ici, pc) * 10) / 10).replace(".", ",")} m du personnage` : "";
    places.push(`${p.name} : ${r ? `près ${de(r)}` : "au milieu de la pièce"}${loin}`);
  }
  return { reperes, sorties, places };
}
