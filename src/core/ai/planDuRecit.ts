import { distance, type Point } from "../rules/geometry";
import { estUneArmeOuArmure } from "../rules/narratedItem";
import { freePlaces } from "../rules/scenePositions";
import type { PlanEdit } from "../worldgen/spacePlanEdits";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";

/**
 * V3.2-128 (ADR 0132, ADR 0104 §2) — le plan de la pièce dit au récit, et le
 * jugement d'un détail que le récit y montre, en fonctions PURES.
 *
 * Le modèle reçoit les repères, les sorties et la place des gens (encadrés
 * comme donnée par l'appelant, règle 10). Un détail qu'il signale
 * (`room_feature`) est confronté au plan, qui l'emporte : une sortie absente
 * est refusée, un passage dérobé aussi (seul le wiki en crée) ; un petit
 * objet du décor absent est posé près du personnage s'il y trouve une place.
 */

type Side = SpacePlan["exits"][number]["side"];

const COTE: Record<Side, string> = { north: "au nord", south: "au sud", east: "à l'est", west: "à l'ouest" };
/** Le même côté, tel qu'une phrase le dit (« la porte du nord », « côté ouest »). Jamais « est » seul : c'est aussi un verbe. */
const COTE_LU: Record<Side, RegExp> = {
  north: /\bnord\b/,
  south: /\bsud\b/,
  east: /\b(?:a l'est|cote est|l'est|de l'est)\b/,
  west: /\bouest\b/,
};

/** Un repère est « près » de quelqu'un à moins de ce nombre de mètres. */
const PRES_DE = 1.5;

function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const ARTICLE = /^(?:(?:une?|la|le|les|des|du|de la|sa|son|ses)\s+|l'\s*)/;
const sansArticle = (s: string) => normalize(s).replace(ARTICLE, "").trim();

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

export type DetailVu =
  | { verdict: "present" }
  | { verdict: "refuse"; raison: "sortie_absente" | "passage_cache" | "arme" | "invalide" | "sans_place" }
  | { verdict: "pose"; edit: Extract<PlanEdit, { kind: "add" }> };

/** Un passage que seul le wiki peut créer : le récit ne l'invente jamais. */
const PASSAGE_CACHE = /\b(?:trappe|derobee?|secrete?|cachee?|passage)\b/;
/** Un passage vers un autre niveau : le plan d'un espace n'en a pas, il viendrait d'une pièce du wiki. */
const AUTRE_NIVEAU = /\b(?:escaliers?|echelle|etage|soupirail)\b/;
const OBJET_COTE = 0.5;

/**
 * Le détail que le récit signale, confronté au plan. Une sortie : acceptée si
 * elle ne nomme ni un côté ni une destination que le plan n'a pas (« la
 * porte » tout court désigne une porte qui existe). Un objet : reconnu s'il
 * est déjà un repère, refusé si c'est une arme ou une armure, sinon posé, un
 * demi-mètre de côté, sur la place libre la plus proche du personnage.
 */
export function jugerDetailDeLaPiece(params: {
  plan: SpacePlan;
  at: Readonly<Record<string, Point>>;
  pcId: string;
  detail: { kind: "exit" | "object"; name: string };
  /** Les sorties du plan, avec leur destination telle que le personnage la connaît. */
  sorties: readonly { side: Side; dest: string | null }[];
  /** Les autres pièces du lieu, et ce qui n'est pas une pièce du plan (« la cave ») : nommées, elles doivent être une sortie. */
  autresPieces: readonly string[];
}): DetailVu {
  const nom = normalize(params.detail.name);
  if (nom === "" || nom.length > 80) return { verdict: "refuse", raison: "invalide" };

  if (params.detail.kind === "exit") {
    if (PASSAGE_CACHE.test(nom)) return { verdict: "refuse", raison: "passage_cache" };
    if (AUTRE_NIVEAU.test(nom)) return { verdict: "refuse", raison: "sortie_absente" };
    const cotes = (Object.keys(COTE_LU) as Side[]).filter((s) => COTE_LU[s].test(nom));
    if (cotes.some((c) => !params.sorties.some((x) => x.side === c))) return { verdict: "refuse", raison: "sortie_absente" };
    const destinations = params.sorties.flatMap((x) => (x.dest ? [sansArticle(x.dest)] : []));
    const nommees = params.autresPieces.map(sansArticle).filter((p) => p !== "" && nom.includes(p));
    if (nommees.some((p) => !destinations.includes(p))) return { verdict: "refuse", raison: "sortie_absente" };
    return { verdict: "present" };
  }

  const cle = sansArticle(params.detail.name);
  if (params.plan.furniture.some((f) => sansArticle(f.landmark) === cle)) return { verdict: "present" };
  if (estUneArmeOuArmure(params.detail.name)) return { verdict: "refuse", raison: "arme" };
  const pc = params.at[params.pcId];
  if (!pc) return { verdict: "refuse", raison: "sans_place" };
  const libres = freePlaces(params.plan, params.at, params.pcId).filter((p) => distance(p, pc) >= 0.75);
  let best: Point | null = null;
  for (const p of libres) if (!best || distance(p, pc) < distance(best, pc)) best = p;
  if (!best) return { verdict: "refuse", raison: "sans_place" };
  const slug = cle.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "objet";
  const pris = new Set(params.plan.furniture.map((f) => f.id));
  let id = `recit-${slug}`;
  for (let n = 2; pris.has(id); n++) id = `recit-${slug}-${n}`;
  const landmark = params.detail.name.trim().replace(/\s+/g, " ");
  return {
    verdict: "pose",
    edit: { kind: "add", id, landmark, x: best.x - OBJET_COTE / 2, y: best.y - OBJET_COTE / 2, w: OBJET_COTE, d: OBJET_COTE, blocksSight: false, cover: "none" },
  };
}
