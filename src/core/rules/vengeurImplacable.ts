import { MARQUE_IMMOBILISE } from "./objetsJetes";
import { distance, type Point } from "./geometry";
import { moveToward, stepToward } from "./npcPlanMoves";
import type { SpacePlan } from "../worldgen/spacePlan";
import type { TerrainDuPlan } from "./planPaths";

/**
 * V4-197 (Vengeur implacable) — ce qu'une attaque d'Opportunité qui touche fait de plus quand la fiche de
 * l'assaillant le dit (`opportunity_hit.*`) : la cible prend la marque « Vitesse 0 » (elle tombe au début de son
 * prochain tour, donc couvre la fin du tour en cours), et l'assaillant peut se déplacer de la moitié de sa Vitesse
 * sans provoquer d'attaque d'Opportunité. Rend la marque à poser (ou rien) et la phrase du journal.
 */
export function suiteDeLOpportunite(p: {
  surLaTouche: { speedZero: boolean; moveHalf: boolean; vitesseMetres: number } | undefined;
  assaillant: string;
  cible: string;
  label?: string;
}): { marque: string | null; phrase: string | null } {
  const s = p.surLaTouche;
  if (!s || (!s.speedZero && !s.moveHalf)) return { marque: null, phrase: null };
  const nom = p.label ?? "Vengeur implacable";
  const demi = Math.floor((s.vitesseMetres / 2) * 10) / 10;
  const morceaux = [
    ...(s.speedZero ? [`la Vitesse de ${p.cible} tombe à 0 jusqu'à la fin du tour`] : []),
    ...(s.moveHalf && demi > 0 ? [`${p.assaillant} peut se déplacer de ${String(demi).replace(".", ",")} m sans provoquer d'attaque d'Opportunité`] : []),
  ];
  return { marque: s.speedZero ? MARQUE_IMMOBILISE : null, phrase: morceaux.length > 0 ? `${nom} : ${morceaux.join(" ; ")}.` : null };
}

/**
 * V4-197 (Vengeur implacable) — l'usage du tour posé sur l'assaillant, daté du tour EN COURS (celui de la cible) :
 * tant qu'il vaut, son déplacement ne provoque pas d'attaque d'Opportunité. Il ne déborde pas sur son propre tour.
 */
export const ONCE_SANS_OPPORTUNITE = "deplacement-sans-opportunite";

/**
 * V4-197 (Vengeur implacable) — le demi-déplacement se compte : l'usage vaut `<tour en cours>|<mètres restants>`.
 * `null` : rien de permis à ce tour (autre tour, ou jamais posé). Une valeur ancienne sans longueur vaut 0.
 */
export function demiDeplacementRestant(once: Readonly<Record<string, string>>, stamp: string): number | null {
  const v = once[ONCE_SANS_OPPORTUNITE];
  if (!v) return null;
  const [date, metres] = v.split("|");
  if (date !== stamp) return null;
  const n = Number(metres);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Pose (ou réécrit) les mètres que le demi-déplacement laisse, au tour en cours. */
export function poserDemiDeplacement(once: Readonly<Record<string, string>>, stamp: string, metres: number): Record<string, string> {
  return { ...once, [ONCE_SANS_OPPORTUNITE]: `${stamp}|${Math.max(0, Math.round(metres * 10) / 10)}` };
}

/**
 * Un pas hors de son tour, pris sur le demi-déplacement : ce qu'il en coûte, ce qui reste, et s'il dépasse.
 * `null` : aucun demi-déplacement à ce tour (le pas ne se compte pas ainsi).
 */
export function pasSurLeDemiDeplacement(once: Readonly<Record<string, string>>, stamp: string, metres: number): { reste: number; over: boolean; moved: number } | null {
  const restant = demiDeplacementRestant(once, stamp);
  if (restant === null) return null;
  const moved = Math.max(0, metres);
  return { reste: Math.max(0, restant - moved), over: moved > restant + 1e-6, moved };
}

export type PlaceDuDemiDeplacement = { cle: string; label: string; point: Point; metres: number };

/**
 * V4-197 (Vengeur implacable, esquisse A) — en solo, les places que la carte d'opportunité propose après le coup,
 * calculées sur le plan dans la moitié de la Vitesse : rester (d'abord), s'écarter des ennemis, rejoindre chaque
 * allié, aller vers chaque autre ennemi (pas celui qu'il vient d'arrêter). Les murs et le mobilier comptent ;
 * une place qui ne bouge pas (déjà au contact) n'est pas proposée deux fois. Les mètres affichés sont la distance
 * à la place ; sur un sol difficile, elle est plus courte que le mouvement.
 */
export function placesDuDemiDeplacement(p: {
  plan: SpacePlan;
  at: Readonly<Record<string, Point>>;
  pjId: string;
  metres: number;
  arrete: string;
  ennemis: readonly { id: string; label: string }[];
  allies: readonly { id: string; label: string }[];
  /** Le terrain du pas (sol du lieu, zones, espace des autres) : `metres` est alors le mouvement, qu'un sol difficile raccourcit. */
  terrain?: TerrainDuPlan;
}): PlaceDuDemiDeplacement[] {
  const depart = p.at[p.pjId];
  if (!depart) return [];
  const rester: PlaceDuDemiDeplacement = { cle: "rester", label: "Rester au contact", point: depart, metres: 0 };
  if (p.metres <= 0) return [rester];
  const at = { ...p.at };
  const bouge = (cle: string, label: string, m: { point: Point } | null): PlaceDuDemiDeplacement[] => {
    if (!m) return [];
    const metres = Math.round(distance(depart, m.point) * 10) / 10;
    return metres >= 0.5 ? [{ cle, label, point: m.point, metres }] : [];
  };
  // S'écarter : à l'opposé du barycentre des ennemis présents sur le plan.
  const poses = p.ennemis.flatMap((e) => (at[e.id] ? [at[e.id]!] : []));
  let ecarter: PlaceDuDemiDeplacement[] = [];
  if (poses.length > 0) {
    const c = { x: poses.reduce((t, q) => t + q.x, 0) / poses.length, y: poses.reduce((t, q) => t + q.y, 0) / poses.length };
    const d = distance(depart, c) || 1;
    const loin = { x: depart.x + ((depart.x - c.x) / d) * p.metres, y: depart.y + ((depart.y - c.y) / d) * p.metres };
    const vise = { x: Math.min(Math.max(loin.x, 0.5), p.plan.width - 0.5), y: Math.min(Math.max(loin.y, 0.5), p.plan.depth - 0.5) };
    ecarter = bouge("ecarter", "S'écarter des ennemis", stepToward(p.plan, at, p.pjId, vise, p.metres, p.terrain));
  }
  const allies = p.allies.filter((a) => at[a.id]).flatMap((a) => bouge(`allie:${a.id}`, `Rejoindre ${a.label}`, moveToward(p.plan, at, p.pjId, a.id, p.metres, p.terrain)));
  const ennemis = p.ennemis
    .filter((e) => e.id !== p.arrete && at[e.id])
    .flatMap((e) => bouge(`ennemi:${e.id}`, `Aller vers ${e.label}`, moveToward(p.plan, at, p.pjId, e.id, p.metres, p.terrain)));
  return [rester, ...ecarter, ...allies, ...ennemis].slice(0, 6);
}

type Zone = "engaged" | "near" | "far";
export type PlaceParZones = { cle: string; label: string; zones: { entityId: string; zone: Zone }[] };

/**
 * V4-197 (Vengeur implacable, esquisse A) — sans plan, le combat se joue par zones autour du personnage : le
 * demi-déplacement le fait rester, s'éloigner (qui est au contact passe à proche), ou rejoindre un allié ou un autre
 * ennemi PROCHE (il passe au contact, ceux qui l'étaient passent à proche). Au loin, la moitié de sa Vitesse ne suffit
 * pas. Un familier suit son maître : sa zone ne change pas. Chaque place dit les zones qui changent.
 */
export function placesParZones(p: {
  present: readonly { entityId: string; zone: Zone; disposition?: string }[];
  arrete: string;
  ennemis: readonly { entityId: string; label: string }[];
  allies: readonly { entityId: string; label: string }[];
}): PlaceParZones[] {
  const zone = new Map(p.present.map((x) => [x.entityId, x] as const));
  const auContact = p.present.filter((x) => x.zone === "engaged" && x.disposition !== "familier").map((x) => x.entityId);
  const versProche = (id: string) => [...auContact.filter((c) => c !== id).map((c) => ({ entityId: c, zone: "near" as const })), { entityId: id, zone: "engaged" as const }];
  const proche = (id: string) => zone.get(id)?.zone === "near";
  return [
    { cle: "rester", label: "Rester au contact", zones: [] },
    ...(auContact.length > 0 ? [{ cle: "ecarter", label: "S'écarter des ennemis", zones: auContact.map((c) => ({ entityId: c, zone: "near" as const })) }] : []),
    ...p.allies.filter((a) => proche(a.entityId)).map((a) => ({ cle: `allie:${a.entityId}`, label: `Rejoindre ${a.label}`, zones: versProche(a.entityId) })),
    ...p.ennemis.filter((e) => e.entityId !== p.arrete && proche(e.entityId)).map((e) => ({ cle: `ennemi:${e.entityId}`, label: `Aller vers ${e.label}`, zones: versProche(e.entityId) })),
  ].slice(0, 6);
}
