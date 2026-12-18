import type { Rng } from "../dice/rng";

/**
 * V4-116 (brique G3, `docs/briques-de-regles.md`) — le voyage lointain :
 * déplacer le groupe vers un lieu connu (Téléportation, Mot de retour) ou
 * vers un autre plan (Changement de plan), sans le temps de route.
 * Fonctions PURES ; les dés viennent du serveur (règle 8).
 *
 * Téléportation (SRD 5.2.1) : la familiarité avec la destination règle la
 * table « Résultat de téléportation » au d100 : incident (3d10 dégâts de force
 * à chaque voyageur, puis on relance), zone comparable (l'endroit semblable le
 * plus proche), déviation (2d12 × 1,5 km dans une direction au d8), sur place.
 */

export const FAMILIARITES = ["permanent_circle", "linked_object", "very_familiar", "seen_casually", "viewed_once", "false_destination"] as const;
export type Familiarite = (typeof FAMILIARITES)[number];

export const ISSUES_DE_TELEPORTATION = ["mishap", "similar_area", "off_target", "on_target"] as const;
export type IssueDeTeleportation = (typeof ISSUES_DE_TELEPORTATION)[number];

/** Où va le voyage : un lieu du même plan, un autre plan, le sanctuaire désigné d'avance. */
export const DESTINATIONS_LOINTAINES = ["known_place", "plane", "sanctuary"] as const;
export type DestinationLointaine = (typeof DESTINATIONS_LOINTAINES)[number];

/**
 * La table du SRD 5.2.1 : pour chaque familiarité, la dernière face de
 * l'incident, de la zone comparable et de la déviation ; au-delà, sur place.
 * `null` : la colonne n'existe pas pour cette familiarité.
 */
const TABLE: Readonly<Record<Familiarite, readonly [number | null, number | null, number | null]>> = {
  permanent_circle: [null, null, null],
  linked_object: [null, null, null],
  very_familiar: [5, 13, 24],
  seen_casually: [33, 43, 53],
  viewed_once: [43, 53, 73],
  false_destination: [50, 100, null],
};

/** L'issue d'un d100 (1 à 100) pour cette familiarité. */
export function issueDeTeleportation(familiarite: Familiarite, d100: number): IssueDeTeleportation {
  const [incident, comparable, deviation] = TABLE[familiarite];
  if (incident !== null && d100 <= incident) return "mishap";
  if (comparable !== null && d100 <= comparable) return "similar_area";
  if (deviation !== null && d100 <= deviation) return "off_target";
  return "on_target";
}

/**
 * La familiarité d'un lieu, d'après ce que le moteur sait : le lieu qu'on voit
 * à l'incantation est de grande familiarité ; un lieu déjà visité, vu
 * plusieurs fois ; un lieu de la carte jamais visité, décrit (« éventuellement
 * par le biais d'une carte ») ; un lieu qui n'existe pas, une destination factice.
 */
export function familiariteDuLieu(p: { existe: boolean; visible: boolean; visites: number; cercle?: boolean; objetLie?: boolean }): Familiarite {
  if (!p.existe) return "false_destination";
  if (p.cercle) return "permanent_circle";
  if (p.objetLie) return "linked_object";
  if (p.visible) return "very_familiar";
  if (p.visites >= 1) return "seen_casually";
  return "viewed_once";
}

export const DIRECTIONS_FR = ["est", "sud-est", "sud", "sud-ouest", "ouest", "nord-ouest", "nord", "nord-est"] as const;

export interface EtapeDeTeleportation {
  d100: number;
  issue: IssueDeTeleportation;
  /** Incident : les 3d10 dégâts de force de chaque voyageur. */
  degats?: number;
}

export interface TeleportationResolue {
  etapes: EtapeDeTeleportation[];
  /** L'issue finale (jamais `mishap` : on relance après chaque incident). */
  issue: Exclude<IssueDeTeleportation, "mishap">;
  /** Déviation : la distance (km) et la direction depuis la destination. */
  deviation?: { km: number; direction: (typeof DIRECTIONS_FR)[number]; angle: number };
  /** Les dégâts de force totaux qu'a subis chaque voyageur. */
  degats: number;
}

/** Plus d'incidents que cela ne se relancent pas (une table qui tournerait sans fin) : le voyage aboutit sur place. */
export const INCIDENTS_MAX = 10;

const de = (rng: Rng, faces: number) => rng.nextInt(faces) + 1;

/** Joue la table : d100, incidents (3d10 chacun) relancés, puis la déviation (2d12 × 1,5 km, direction au d8). */
export function resoudreTeleportation(familiarite: Familiarite, rng: Rng): TeleportationResolue {
  const etapes: EtapeDeTeleportation[] = [];
  let degats = 0;
  for (let k = 0; k <= INCIDENTS_MAX; k++) {
    const d100 = de(rng, 100);
    const issue = k === INCIDENTS_MAX ? "on_target" : issueDeTeleportation(familiarite, d100);
    if (issue === "mishap") {
      const coup = de(rng, 10) + de(rng, 10) + de(rng, 10);
      degats += coup;
      etapes.push({ d100, issue, degats: coup });
      continue;
    }
    etapes.push({ d100, issue });
    if (issue === "off_target") {
      const km = (de(rng, 12) + de(rng, 12)) * 1.5;
      const d8 = de(rng, 8);
      return { etapes, issue, degats, deviation: { km, direction: DIRECTIONS_FR[d8 - 1]!, angle: (d8 - 1) * 45 } };
    }
    return { etapes, issue, degats };
  }
  return { etapes, issue: "on_target", degats };
}

/** Un point de la carte, en kilomètres (est positif, sud positif : le repère de la carte). */
export interface PointKm {
  x: number;
  y: number;
}

/** Le point d'arrivée d'une déviation : `km` depuis la destination ; l'angle 0 est l'est, 90 le sud (sens de la carte). */
export function pointDeDeviation(destination: PointKm, deviation: { km: number; angle: number }): PointKm {
  const r = (deviation.angle * Math.PI) / 180;
  return { x: destination.x + Math.cos(r) * deviation.km, y: destination.y + Math.sin(r) * deviation.km };
}

/** Le lieu le plus proche d'un point (déviation), ou le plus proche de la destination parmi ceux qui lui ressemblent (zone comparable). */
export function lieuLePlusProche<T extends { id: string; km: PointKm }>(lieux: readonly T[], point: PointKm, exclure?: string): T | null {
  let meilleur: T | null = null;
  let d = Infinity;
  for (const l of lieux) {
    if (l.id === exclure) continue;
    const dl = Math.hypot(l.km.x - point.x, l.km.y - point.y);
    if (dl < d) {
      d = dl;
      meilleur = l;
    }
  }
  return meilleur;
}

/** Le fait du voyage, pour le récit. */
export function phraseDeTeleportation(r: TeleportationResolue, p: { sort: string; destination: string; arrivee: string; voyageurs: number }): string[] {
  const faits: string[] = [];
  for (const e of r.etapes) {
    if (e.issue === "mishap") faits.push(`${p.sort} : d100 ${e.d100}, incident ; la magie se dérobe et chaque voyageur subit ${e.degats} dégâts de force.`);
  }
  const fin = r.etapes[r.etapes.length - 1]!;
  if (r.issue === "on_target") faits.push(`${p.sort} : d100 ${fin.d100}, sur place ; ${p.voyageurs > 1 ? "le groupe arrive" : "le personnage arrive"} à ${p.arrivee}.`);
  if (r.issue === "similar_area") faits.push(`${p.sort} : d100 ${fin.d100}, zone comparable ; au lieu de ${p.destination}, l'arrivée se fait à ${p.arrivee}, qui lui ressemble.`);
  if (r.issue === "off_target" && r.deviation) {
    const vers = /^[eo]/.test(r.deviation.direction) ? `à l'${r.deviation.direction}` : `au ${r.deviation.direction}`;
    faits.push(`${p.sort} : d100 ${fin.d100}, déviation ; l'arrivée se fait à ${r.deviation.km} km ${vers} de ${p.destination}, près de ${p.arrivee}.`);
  }
  return faits;
}
