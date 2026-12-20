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

/** La part des points de vie perdus (0 : intacte) ; sans maximum connu, 0. */
function blessure(l: LigneDuCoup): number {
  return l.pv !== null && l.pvMax !== null && l.pvMax > 0 ? 1 - l.pv / l.pvMax : 0;
}
