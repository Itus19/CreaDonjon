import { caseDe, rangDe, voisinesDe, type Cadre } from "./cadre";
import { EAU } from "./eau";
import type { Habitat } from "./habitats";
import type { MondeDeLaContree } from "./monde";
import { SOL, type Socle } from "./sol";
import { VOIE } from "./voies";

/**
 * V5-11, rang 6 (§12.3) — les chemins : de chaque village à la voie ou à la
 * ville, de chaque hameau au village ou à la voie, au moindre coût. Un chemin
 * ne sort d'une cellule que par la porte de l'arête commune, que les deux
 * cellules calculent pareil sans lire le tirage l'une de l'autre.
 */
export interface Chemins {
  /** 1 : un chemin passe par cette case. */
  chemin: Uint8Array;
  portes: Porte[];
}
export interface Porte {
  /** La cellule d'en face. */
  vers: number;
  /** La case d'ici et celle d'en face, voisines par un côté. */
  ici: { i: number; j: number };
  la: { i: number; j: number };
}

/** Ce qu'il faut savoir de chaque case pour y marcher : les colonnes d'une cellule, ou d'une contrée assemblée. */
export interface SolAMarcher {
  /** -1 : hors de la carte. */
  cellule: ArrayLike<number>;
  pente: ArrayLike<number>;
  eau: ArrayLike<number>;
  gue: ArrayLike<number>;
  voie: ArrayLike<number>;
  sol: ArrayLike<number>;
}

/** Ce que coûte une case à pied, en km de plaine ; `Infinity` : on n'y passe pas. */
export function coutDuPas(c: SolAMarcher, k: number): number {
  if (c.cellule[k]! < 0) return Infinity;
  if (c.voie[k] !== VOIE.aucune) return 0.6 + c.pente[k]! / 400;
  if (c.eau[k] === EAU.mer || c.eau[k] === EAU.lac) return Infinity;
  if (c.eau[k] === EAU.riviere) return c.gue[k] ? 3 : 9;
  const sol = c.sol[k];
  return 1 + c.pente[k]! / 80 + (sol === SOL.bois ? 0.6 : sol === SOL.marais ? 2.5 : sol === SOL.neige ? 1.5 : sol === SOL.champ || sol === SOL.verger ? 0.2 : 0);
}

/** Le moindre coût depuis un ensemble de cases : pour chaque case, le pas d'avant (-1 à la source, -2 hors d'atteinte). */
export function moindreCout(cadre: Cadre, sources: Iterable<number>, cout: (k: number) => number): { avant: Int32Array; total: Float64Array } {
  const n = cadre.l * cadre.h;
  const avant = new Int32Array(n).fill(-2);
  const total = new Float64Array(n).fill(Infinity);
  const tas: [number, number][] = [];
  const plusPetit = (a: [number, number], b: [number, number]) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const pousser = (e: [number, number]) => {
    let k = tas.push(e) - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (!plusPetit(tas[k]!, tas[p]!)) break;
      [tas[k], tas[p]] = [tas[p]!, tas[k]!];
      k = p;
    }
  };
  const tirer = (): [number, number] => {
    const premier = tas[0]!;
    const dernier = tas.pop()!;
    if (tas.length > 0) {
      tas[0] = dernier;
      for (let k = 0; ; ) {
        let m = k;
        for (const f of [2 * k + 1, 2 * k + 2]) if (f < tas.length && plusPetit(tas[f]!, tas[m]!)) m = f;
        if (m === k) break;
        [tas[k], tas[m]] = [tas[m]!, tas[k]!];
        k = m;
      }
    }
    return premier;
  };
  for (const s of sources) if (total[s] !== 0) {
    total[s] = 0;
    avant[s] = -1;
    pousser([0, s]);
  }
  while (tas.length > 0) {
    const [d, k] = tirer();
    if (d > total[k]!) continue;
    for (const v of voisinesDe(cadre, k)) {
      const suite = d + cout(v);
      if (suite < total[v]!) {
        total[v] = suite;
        avant[v] = k;
        pousser([suite, v]);
      }
    }
  }
  return { avant, total };
}

export function batirLesChemins(monde: MondeDeLaContree, numero: number, socle: Socle, sol: Uint8Array, habitats: readonly Habitat[]): Chemins {
  const { terrain: t, eaux, voies } = socle;
  const { cadre } = t;
  const aMarcher: SolAMarcher = { cellule: t.cellule, pente: t.pente, eau: eaux.eau, gue: eaux.gue, voie: voies.voie, sol };
  const chemin = new Uint8Array(sol.length);
  const portes = portesDe(monde, numero, socle);
  if (habitats.length === 0) return { chemin, portes: [] };

  const cout = (k: number) => (t.cellule[k] === numero ? coutDuPas(aMarcher, k) * (chemin[k] ? 0.6 : 1) : Infinity);
  const rang = (p: { i: number; j: number }) => rangDe(cadre, p.i, p.j);
  const reseau = new Set<number>();
  for (let k = 0; k < sol.length; k++) if (t.cellule[k] === numero && voies.voie[k] !== VOIE.aucune) reseau.add(k);
  for (const v of monde.villes.values()) {
    const k = rang({ i: Math.floor(v.x), j: Math.floor(v.y) });
    if (k >= 0 && t.cellule[k] === numero) reseau.add(k);
  }
  const plusGros = habitats.reduce((a, b) => (b.population > a.population ? b : a));
  if (reseau.size === 0) reseau.add(rang(plusGros));

  const relier = (points: readonly number[]) => {
    const { avant } = moindreCout(cadre, reseau, cout);
    for (const p of points) for (let k = p; k >= 0 && !reseau.has(k); k = avant[k]!) {
      if (avant[k] === -2) break;
      if (voies.voie[k] === VOIE.aucune) chemin[k] = 1;
      reseau.add(k);
    }
  };
  relier(habitats.filter((h) => h.genre === "village").map(rang));
  relier(habitats.filter((h) => h.genre === "hameau").map(rang));
  relier(portes.map((p) => rang(p.ici)));
  return { chemin, portes };
}

/**
 * La porte de chaque arête commune à une cellule habitée : le passage le plus
 * bas et le plus doux entre deux cases voisines, une de chaque côté. Tout se
 * lit du terrain et de l'eau, qui ne connaissent pas la cellule ; une voie qui
 * passe déjà d'un côté à l'autre dispense d'en ouvrir une.
 */
export function portesDe(monde: MondeDeLaContree, numero: number, socle: Socle): Porte[] {
  const { terrain: t, eaux, voies } = socle;
  const { cadre } = t;
  const mieux = new Map<number, { note: number; cle: string; porte: Porte } | null>();
  const habitees = new Set(monde.cellules[numero]!.aretes.map((a) => a.voisine).filter((v) => monde.cellules[v]!.ruraux > 0));
  for (let k = 0; k < t.cellule.length; k++) {
    if (t.cellule[k] !== numero) continue;
    for (const v of voisinesDe(cadre, k)) {
      const vers = t.cellule[v]!;
      if (!habitees.has(vers) || mieux.get(vers) === null) continue;
      if (voies.voie[k] !== VOIE.aucune && voies.voie[v] !== VOIE.aucune) {
        mieux.set(vers, null);
        continue;
      }
      if (eaux.eau[k] !== EAU.aucune || eaux.eau[v] !== EAU.aucune) continue;
      // Deux sommes, puis leur somme : le même nombre au bit près, vu d'un côté ou de l'autre.
      const note = t.altitude[k]! + t.altitude[v]! + (t.pente[k]! + t.pente[v]!);
      const [ici, la] = [caseDe(cadre, k), caseDe(cadre, v)];
      const cle = [ici, la].map((p) => `${p.i},${p.j}`).sort().join("|");
      const deja = mieux.get(vers);
      if (!deja || note < deja.note || (note === deja.note && cle < deja.cle)) mieux.set(vers, { note, cle, porte: { vers, ici, la } });
    }
  }
  return [...mieux.values()].flatMap((m) => (m ? [m.porte] : [])).sort((a, b) => a.vers - b.vers);
}
