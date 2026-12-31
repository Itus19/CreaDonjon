import type { MapGeometryBlockData } from "../schemas/blocks/mapGeometry";

/**
 * V3.2-198, V4-266 — à qui est chaque cellule quand la carte ne le dit pas (une
 * année passée, ou un présent que l'histoire a produit) : au maître de la
 * ville la plus proche. Une approximation voulue, pas un tracé exact. Hors des
 * États de la carte (mer, terres sans maître), rien ne change.
 */
export function maitresDesCellules(cells: Pick<MapGeometryBlockData["cells"], "center" | "state">, villes: ReadonlyArray<{ x: number; y: number; maitre: string | null }>): (string | null)[] {
  return cells.state.map((deLaCarte, c) => {
    if (deLaCarte === null || villes.length === 0) return null;
    const x = cells.center[2 * c]!;
    const y = cells.center[2 * c + 1]!;
    let maitre: string | null = null;
    let d = Infinity;
    for (const v of villes) {
      const dd = (v.x - x) ** 2 + (v.y - y) ** 2;
      if (dd < d) {
        d = dd;
        maitre = v.maitre;
      }
    }
    return maitre;
  });
}
