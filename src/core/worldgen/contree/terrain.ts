import { BIOMES } from "../biomes";
import { CELL_WATER } from "../../schemas/blocks/mapGeometry";
import { deriveSeed } from "../seed";
import { rectDe, type Cadre } from "./cadre";
import type { MondeDeLaContree } from "./monde";
import { bruit } from "./trace";

/**
 * V5-11, rang 1 (§12.3) — le terrain : l'altitude, la pente, la température
 * et la pluie de chaque case, interpolées entre les centres des cellules puis
 * froissées par un bruit qui ne dépend que de la graine du monde et de la
 * case. Le résultat est continu partout : les bords n'existent pas pour lui.
 */
export interface Terrain {
  cadre: Cadre;
  /** La cellule du monde de chaque case ; -1 hors de la carte. */
  cellule: Int32Array;
  /** En mètres, avant l'eau. */
  altitude: Float32Array;
  /** Mètres de dénivelé au kilomètre. */
  pente: Float32Array;
  temperature: Float32Array;
  /** De 0 à 100. */
  pluie: Float32Array;
  /** Le rang du biome dans `BIOMES` : sa limite ondule, elle ne suit pas le bord droit d'une cellule. */
  biome: Uint8Array;
}

/** Les bosses du terrain, de la plus large à la plus fine : leur maille en km et leur poids. */
const BOSSES = [
  [22, 0.5],
  [11, 0.27],
  [5, 0.15],
  [2.5, 0.08],
] as const;
/** Le relief ajouté : un peu partout, beaucoup en montagne. */
const RELIEF_PLAT_M = 14;
const PART_DU_RELIEF = 0.45;
/** Il fait plus froid en montant. */
const DEGRES_PAR_METRE = 6.5 / 1000;
/** De combien la limite d'un biome ondule. */
const ONDULATION_KM = 9;

export function batirLeTerrain(monde: MondeDeLaContree, cadre: Cadre): Terrain {
  const { l, h, i0, j0 } = cadre;
  const n = l * h;
  const rayon = 2 * monde.espacement;
  const adouci = (0.2 * monde.espacement) ** 2;
  const cellules = monde.autour(rectDe({ i0: i0 - 1, j0: j0 - 1, l: l + 2, h: h + 2 }), rayon + ONDULATION_KM);
  // Des colonnes plutôt que des objets : cette boucle tourne des centaines de milliers de fois.
  const [cx, cy, ca, ct, cp] = [cellules.map((c) => c.x), cellules.map((c) => c.y), cellules.map((c) => c.altitude), cellules.map((c) => c.temperature), cellules.map((c) => c.pluie)].map((v) => Float64Array.from(v)) as [Float64Array, Float64Array, Float64Array, Float64Array, Float64Array];
  const carre = rayon * rayon;
  const terres = cellules.filter((c) => c.eau === CELL_WATER.land);
  const [tx, ty] = [Float64Array.from(terres, (c) => c.x), Float64Array.from(terres, (c) => c.y)];
  const biomes = Uint8Array.from(terres, (c) => BIOMES.indexOf(c.biome));
  /** Le biome de la terre la plus proche d'un point ; -1 sans terre alentour. */
  const biomeEn = (x: number, y: number): number => {
    let rang = -1;
    let mieux = Infinity;
    for (let c = 0; c < tx.length; c++) {
      const dx = tx[c]! - x;
      const dy = ty[c]! - y;
      const d = dx * dx + dy * dy;
      if (d < mieux) {
        mieux = d;
        rang = c;
      }
    }
    return rang < 0 ? -1 : biomes[rang]!;
  };
  const graines = BOSSES.map((_, k) => deriveSeed(monde.graine, "contree", "relief", k));
  const [gx, gy] = [deriveSeed(monde.graine, "contree", "limite", "x"), deriveSeed(monde.graine, "contree", "limite", "y")];

  // Une rangée de plus de chaque côté, pour que la pente du bord soit celle que lit la voisine.
  const large = l + 2;
  const alt = new Float32Array(large * (h + 2));
  const t = { cadre, cellule: new Int32Array(n).fill(-1), altitude: new Float32Array(n), pente: new Float32Array(n), temperature: new Float32Array(n), pluie: new Float32Array(n), biome: new Uint8Array(n) };
  for (let v = 0; v < h + 2; v++) for (let u = 0; u < large; u++) {
    const x = i0 + u - 0.5;
    const y = j0 + v - 0.5;
    let poids = 0;
    let a = 0;
    let temp = 0;
    let pluie = 0;
    let rang = -1;
    let mieux = Infinity;
    for (let c = 0; c < cellules.length; c++) {
      const dx = cx[c]! - x;
      const dy = cy[c]! - y;
      const d = dx * dx + dy * dy;
      if (d < mieux) {
        mieux = d;
        rang = c;
      }
      const part = 1 - d / carre;
      if (part <= 0) continue;
      const w = (part * part) / (d + adouci);
      poids += w;
      a += w * ca[c]!;
      temp += w * ct[c]!;
      pluie += w * cp[c]!;
    }
    if (rang < 0) continue;
    const ici = cellules[rang]!;
    const base = poids > 0 ? a / poids : ici.altitude;
    let bosse = 0;
    for (let k = 0; k < BOSSES.length; k++) bosse += bruit(graines[k]!, x, y, BOSSES[k]![0]) * BOSSES[k]![1];
    const altitude = Math.max(1, base + bosse * 2 * (RELIEF_PLAT_M + PART_DU_RELIEF * base));
    alt[v * large + u] = altitude;
    if (u === 0 || v === 0 || u === large - 1 || v === h + 1) continue;
    const k = (v - 1) * l + (u - 1);
    if (x < 0 || y < 0 || x > monde.largeurKm || y > monde.hauteurKm) continue;
    t.cellule[k] = ici.numero;
    t.altitude[k] = altitude;
    t.temperature[k] = (poids > 0 ? temp / poids : ici.temperature) - (altitude - base) * DEGRES_PAR_METRE;
    t.pluie[k] = poids > 0 ? pluie / poids : ici.pluie;
    const biome = biomeEn(x + bruit(gx, x, y, 7) * ONDULATION_KM, y + bruit(gy, x, y, 7) * ONDULATION_KM);
    t.biome[k] = biome < 0 ? BIOMES.indexOf(ici.biome) : biome;
  }
  for (let v = 1; v <= h; v++) for (let u = 1; u <= l; u++) {
    const p = v * large + u;
    const a = alt[p]!;
    t.pente[(v - 1) * l + (u - 1)] = Math.max(Math.abs(alt[p - 1]! - a), Math.abs(alt[p + 1]! - a), Math.abs(alt[p - large]! - a), Math.abs(alt[p + large]! - a));
  }
  return t;
}
