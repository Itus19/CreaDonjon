import type { Point } from "./geometry";

/**
 * V4-197 (Balayage, esquisse A du 20 décembre) — les créatures qu'une suite de
 * réaction (`follow_up_other`) peut viser à la place de la cible du jet : une
 * AUTRE créature à `rayonM` de la cible, à l'allonge de l'attaquant, que le
 * total de l'attaque aurait touchée (CA connue et au plus le total). Les plus
 * blessées d'abord : c'est la cible d'office du solo, et la première ligne du
 * choix à la table.
 *
 * Les distances se lisent en cases (le plus grand des deux écarts, comme le
 * contact du moine) : une diagonale est au contact. Sans plan (positions
 * absentes), la créature doit être du même camp que la cible (on balaie un
 * ennemi voisin, pas un allié) ; le MJ tranche le reste.
 */
export interface LigneDuCoup {
  id: string;
  nom: string;
  /** `null` : CA inconnue, la créature n'est pas proposée (le total ne peut rien dire). */
  ca: number | null;
  pv: number | null;
  pvMax: number | null;
  pos: Point | null;
  allie: boolean;
}

const EPS = 1e-9;
const cases = (a: Point, b: Point) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export function autresCiblesDuCoup(
  lignes: readonly LigneDuCoup[],
  p: { cible: string; auteur: string | null; rayonM: number; allongeM: number; total: number }
): { id: string; nom: string }[] {
  const cible = lignes.find((l) => l.id === p.cible);
  if (!cible) return [];
  const auteur = p.auteur ? lignes.find((l) => l.id === p.auteur) : undefined;
  return lignes
    .filter((l) => l.id !== p.cible && l.id !== p.auteur && (l.pv ?? 1) > 0)
    .filter((l) => l.ca !== null && l.ca <= p.total)
    .filter((l) => {
      if (!cible.pos || !l.pos) return l.allie === cible.allie;
      if (cases(cible.pos, l.pos) > p.rayonM + EPS) return false;
      return !auteur?.pos || cases(auteur.pos, l.pos) <= p.allongeM + EPS;
    })
    .sort((a, b) => blessure(b) - blessure(a) || (a.pv ?? 0) - (b.pv ?? 0))
    .map((l) => ({ id: l.id, nom: l.nom }));
}

/**
 * V4-197 (Terreur collective) — « la cible et chaque créature dans un rayon de 3 m de celle-ci » : les AUTRES
 * créatures debout à `rayonM` de la cible (en cases, comme ci-dessus), alliées comprises, sauf l'auteur du coup.
 * Sans plan, personne d'autre : le MJ ajoute qui il veut à la main.
 */
export function autourDeLaCible(lignes: readonly LigneDuCoup[], p: { cible: string; auteur: string | null; rayonM: number }): string[] {
  const cible = lignes.find((l) => l.id === p.cible);
  if (!cible?.pos) return [];
  return lignes.filter((l) => l.id !== p.cible && l.id !== p.auteur && (l.pv ?? 1) > 0 && l.pos !== null && cases(cible.pos!, l.pos) <= p.rayonM + EPS).map((l) => l.id);
}

/**
 * V4-197 (Frappe soudaine) — « une créature différente dans un rayon de 1,50 m de la cible initiale » : les AUTRES
 * créatures debout à `rayonM` de la cible (en cases), sauf l'auteur ; celles du camp de la cible d'abord. Sans plan,
 * celles du camp de la cible. La portée de l'arme se vérifie au jet de l'attaque (`jetAuPassageDuPj`).
 */
export function autresPresDeLaCible(lignes: readonly LigneDuCoup[], p: { cible: string; auteur: string | null; rayonM: number }): { id: string; nom: string }[] {
  const cible = lignes.find((l) => l.id === p.cible);
  if (!cible) return [];
  return lignes
    .filter((l) => l.id !== p.cible && l.id !== p.auteur && (l.pv ?? 1) > 0)
    .filter((l) => (cible.pos && l.pos ? cases(cible.pos, l.pos) <= p.rayonM + EPS : l.allie === cible.allie))
    .sort((a, b) => Number(a.allie !== cible.allie) - Number(b.allie !== cible.allie) || blessure(b) - blessure(a))
    .map((l) => ({ id: l.id, nom: l.nom }));
}

/**
 * V4-197 (Fascination détournée) — « une autre créature que vous voyez dans un rayon de 36 m » : les créatures
 * debout à `rayonM` de qui réagit (en mètres, la distance réelle), ni lui ni les `exclus` (qui a réussi sa
 * sauvegarde) ; ses adversaires d'abord, puis les plus proches. Sans plan, toutes, adversaires d'abord. La vue
 * n'est pas relue : à la table, on choisit dans la fenêtre ; en solo, le premier adversaire d'office.
 */
export function autresEnVueDeQuiReagit(lignes: readonly LigneDuCoup[], p: { qui: string; exclus: readonly string[]; rayonM: number }): { id: string; nom: string }[] {
  const moi = lignes.find((l) => l.id === p.qui);
  if (!moi) return [];
  const loin = (l: LigneDuCoup) => (moi.pos && l.pos ? Math.hypot(moi.pos.x - l.pos.x, moi.pos.y - l.pos.y) : 0);
  return lignes
    .filter((l) => l.id !== p.qui && !p.exclus.includes(l.id) && (l.pv ?? 1) > 0 && loin(l) <= p.rayonM + EPS)
    .sort((a, b) => Number(a.allie === moi.allie) - Number(b.allie === moi.allie) || loin(a) - loin(b))
    .map((l) => ({ id: l.id, nom: l.nom }));
}

/** La part des points de vie perdus (0 : intacte) ; sans maximum connu, 0. */
function blessure(l: LigneDuCoup): number {
  return l.pv !== null && l.pvMax !== null && l.pvMax > 0 ? 1 - l.pv / l.pvMax : 0;
}
