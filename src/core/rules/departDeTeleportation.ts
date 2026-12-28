import type { Point } from "./geometry";

/**
 * V4-197 (Foulée des fées) — « les créatures à 1,50 m de l'espace que vous venez
 * de quitter » : la place de départ de la dernière téléportation d'une créature
 * par une règle (un sort, une aptitude), notée sur le compte de tour de sa ligne
 * (`turn_usage.once`, clé `depart-teleport`) quand le serveur écrit sa nouvelle
 * place. L'option qui suit la téléportation (`after_teleport`) la lit pour viser
 * autour d'elle, puis la consomme : une seule option par téléportation.
 *
 * Elle vaut au round de la téléportation et au suivant : une téléportation en
 * Réaction (Échappatoire brumeuse) se fait pendant le tour d'un autre, et le
 * solo joue l'option à la phrase suivante. Aucune migration : `once` accepte
 * toute clé.
 */
export const CLE_DEPART = "depart-teleport";

interface Depart {
  r: number;
  k: string;
  x: number;
  y: number;
  u: boolean;
}

/** La valeur : `<round>|<règle>|<x>|<y>`, puis `|pris` une fois consommée ; une valeur illisible ne donne rien. */
function lire(once: Readonly<Record<string, string>>): Depart | null {
  const parts = (once[CLE_DEPART] ?? "").split("|");
  if (parts.length < 4) return null;
  const [r, k, x, y] = [Number(parts[0]), parts[1]!, Number(parts[2]), Number(parts[3])];
  if (!Number.isInteger(r) || k === "" || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { r, k, x, y, u: parts[4] === "pris" };
}

const ecrire = (d: Depart) => `${d.r}|${d.k}|${d.x}|${d.y}${d.u ? "|pris" : ""}`;

/**
 * Noter la place de départ. La même place, de la même règle, au même round, ne change rien (consommée, elle le reste) :
 * à la table, le départ se note à l'annonce de la téléportation, puis encore quand son jeton se pose sur le plan.
 */
export function poserDepart(once: Readonly<Record<string, string>>, p: { round: number; regle: string; depuis: Point }): Record<string, string> {
  const deja = lire(once);
  if (deja && deja.r === p.round && deja.k === p.regle && deja.x === p.depuis.x && deja.y === p.depuis.y) return { ...once };
  return { ...once, [CLE_DEPART]: ecrire({ r: p.round, k: p.regle, x: p.depuis.x, y: p.depuis.y, u: false }) };
}

/** La place de départ encore à prendre, d'une de ces règles, à ce round ou au précédent ; `null` sinon. */
export function departDisponible(once: Readonly<Record<string, string>>, p: { round: number; regles: readonly string[] }): Point | null {
  const d = lire(once);
  if (!d || d.u || !p.regles.includes(d.k) || d.r > p.round || p.round - d.r > 1) return null;
  return { x: d.x, y: d.y };
}

export function consommerDepart(once: Readonly<Record<string, string>>): Record<string, string> {
  const d = lire(once);
  return d ? { ...once, [CLE_DEPART]: ecrire({ ...d, u: true }) } : { ...once };
}

/**
 * Hors combat, il n'y a ni ligne ni plan : la téléportation se note dans l'état de jeu de qui se téléporte
 * (`resources`, clé `teleport:<règle>`, la minute où elle a eu lieu). L'option qui la suit la demande récente
 * (dix minutes au plus) et la remet à zéro : une seule option par téléportation, là aussi.
 */
export const PREFIXE_TELEPORT_HORS_COMBAT = "teleport:";
export const FENETRE_HORS_COMBAT_MIN = 10;

export const cleTeleportHorsCombat = (regle: string) => `${PREFIXE_TELEPORT_HORS_COMBAT}${regle}`;

/** La clé de la téléportation récente, d'une de ces règles, encore à suivre ; `null` sinon. */
export function teleportHorsCombatRecent(resources: Readonly<Record<string, number>>, p: { regles: readonly string[]; minute: number }): string | null {
  for (const r of p.regles) {
    const cle = cleTeleportHorsCombat(r);
    const t = resources[cle] ?? 0;
    if (t > 0 && t <= p.minute && p.minute - t <= FENETRE_HORS_COMBAT_MIN) return cle;
  }
  return null;
}
