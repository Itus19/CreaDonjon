import type { Cadre } from "./cadre";
import type { TirageDeCellule } from "./cellule";
import type { SolAMarcher } from "./chemins";
import type { Habitat } from "./habitats";
import type { LieuPose } from "./lieux";
import { rangChezElle } from "./fenetre";

/**
 * V5-11 — les cellules tirées, posées côte à côte dans un cadre : ce que lisent
 * la vue, la marche hors des routes et le site d'une ville. Rien ne se tire ici.
 */
export interface Contree extends SolAMarcher {
  cadre: Cadre;
  cellule: Int32Array;
  sol: Uint8Array;
  /** Voir `VOIE`, les chemins compris. */
  voie: Uint8Array;
  ouvrage: Uint8Array;
  eau: Uint8Array;
  gue: Uint8Array;
  altitude: Float32Array;
  pente: Float32Array;
  biome: Uint8Array;
  habitats: Habitat[];
  lieux: LieuPose[];
}

export function assembler(cadre: Cadre, tirages: readonly TirageDeCellule[]): Contree {
  const n = cadre.l * cadre.h;
  const c: Contree = {
    cadre,
    cellule: new Int32Array(n).fill(-1),
    sol: new Uint8Array(n),
    voie: new Uint8Array(n),
    ouvrage: new Uint8Array(n),
    eau: new Uint8Array(n),
    gue: new Uint8Array(n),
    altitude: new Float32Array(n),
    pente: new Float32Array(n),
    biome: new Uint8Array(n),
    habitats: tirages.flatMap((t) => t.habitats.filter((h) => dansLeCadre(cadre, h))),
    lieux: tirages.flatMap((t) => t.lieux.filter((l) => dansLeCadre(cadre, l))),
  };
  for (const t of tirages) {
    const { terrain, eaux, voies } = t.socle;
    for (let k = 0; k < n; k++) {
      if (c.cellule[k]! >= 0) continue;
      const chez = rangChezElle(t, cadre.i0 + (k % cadre.l), cadre.j0 + Math.floor(k / cadre.l));
      if (chez === null) continue;
      c.cellule[k] = t.numero;
      c.sol[k] = t.sol[chez]!;
      c.voie[k] = t.voie[chez]!;
      c.ouvrage[k] = voies.ouvrage[chez]!;
      c.eau[k] = eaux.eau[chez]!;
      c.gue[k] = eaux.gue[chez]!;
      c.altitude[k] = terrain.altitude[chez]!;
      c.pente[k] = terrain.pente[chez]!;
      c.biome[k] = terrain.biome[chez]!;
    }
  }
  return c;
}

/** Un habitat qui a sa page garde sa place (ADR 0222, point 5), même si le tirage d'aujourd'hui ne le poserait plus là. */
export function avecLesHabitatsNotes(c: Contree, notes: readonly Habitat[]): Contree {
  const manquants = notes.filter((n) => dansLeCadre(c.cadre, n) && !c.habitats.some((h) => h.id === n.id));
  return manquants.length === 0 ? c : { ...c, habitats: [...c.habitats, ...manquants] };
}

const dansLeCadre = (c: Cadre, p: { i: number; j: number }) => p.i >= c.i0 && p.j >= c.j0 && p.i < c.i0 + c.l && p.j < c.j0 + c.h;
