import type { Point } from "./geometry";

/**
 * V4-197 (Fente, esquisse A du 20 décembre) — « le dernier pas compte » : une
 * réaction qui exige un élan (`last_move_into_contact`) ne se joue que si le
 * dernier déplacement de l'auteur, à son tour, fait au moins `min_m` et finit
 * au contact de la cible. À la table, un pion glissé d'un seul geste est un
 * trait droit ; en solo, c'est le pas qui le rapproche de sa cible.
 *
 * Le pas s'écrit sur le compte de tour de la ligne (`turn_usage.once`, clé
 * `dernier-pas`, valeur `<tour>|<mètres>`) à chaque déplacement compté à son
 * tour ; le suivant le remplace. Aucune migration : `once` accepte toute clé.
 * Sa place d'arrivée est la position actuelle de la ligne.
 */
export const CLE_DERNIER_PAS = "dernier-pas";

const EPS = 1e-9;

export function poserDernierPas(once: Readonly<Record<string, string>>, tour: string, metres: number): Record<string, string> {
  if (!(metres > 0)) return { ...once };
  return { ...once, [CLE_DERNIER_PAS]: `${tour}|${Math.round(metres * 100) / 100}` };
}

/** Les mètres du dernier pas fait à ce tour ; `null` s'il n'y en a pas eu. */
export function dernierPasDuTour(once: Readonly<Record<string, string>>, tour: string): number | null {
  const v = once[CLE_DERNIER_PAS];
  if (!v) return null;
  const [t, m] = v.split("|");
  const metres = Number(m);
  return t === tour && Number.isFinite(metres) ? metres : null;
}

/**
 * Le dernier pas donne-t-il l'élan ? Faute de positions (sans plan), seule la
 * longueur se vérifie : `auContactSansPlan` dit alors si le pas l'a mené à la
 * cible (la phrase du solo, ou la zone au contact).
 */
export function elanDuDernierPas(p: {
  once: Readonly<Record<string, string>>;
  tour: string;
  minM: number;
  auteur: Point | null;
  cible: Point | null;
  auContactSansPlan?: boolean;
}): boolean {
  const metres = dernierPasDuTour(p.once, p.tour);
  if (metres === null || metres + EPS < p.minM) return false;
  if (!p.auteur || !p.cible) return p.auContactSansPlan !== false;
  return Math.max(Math.abs(p.auteur.x - p.cible.x), Math.abs(p.auteur.y - p.cible.y)) <= 1.5 + EPS;
}

/** Une ligne de combat telle que le jet la lit : son compte de tour et sa place. */
export interface LigneDElan {
  turn_usage: unknown;
  pos_x: number | string | null;
  pos_y: number | string | null;
}

const placeDe = (l: LigneDElan | null): Point | null => (l && l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);

/**
 * L'élan lu sur les lignes du combat. Sans plan (aucune place) et sans pas
 * compté, `sansPlan` décide : en solo, la phrase dit qu'il s'approche.
 */
export function elanDeLaLigne(auteur: LigneDElan | null, cible: LigneDElan | null, tour: string, minM: number, sansPlan?: boolean): boolean {
  if (!auteur) return false;
  const usage = auteur.turn_usage as { once?: unknown } | null;
  const once = usage && typeof usage.once === "object" && usage.once !== null ? (usage.once as Record<string, string>) : {};
  const a = placeDe(auteur);
  const c = placeDe(cible);
  if ((!a || !c) && dernierPasDuTour(once, tour) === null) return sansPlan === true;
  return elanDuDernierPas({ once, tour, minM, auteur: a, cible: c, ...(sansPlan !== undefined ? { auContactSansPlan: sansPlan } : {}) });
}
