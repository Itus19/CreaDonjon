import { describe, expect, it } from "vitest";
import { rangDe } from "./cadre";
import { tirerLaCellule, type TirageDeCellule } from "./cellule";
import { EAU } from "./eau";
import { mondeDEssai } from "./essai";
import { rangChezElle } from "./fenetre";
import { CIBLES, mesurer } from "./mesures";
import type { MondeDeLaContree } from "./monde";
import type { Regime } from "./reglages";
import { SOL } from "./sol";
import { OUVRAGE, VOIE } from "./voies";

/** V5-11 — les sept bâtisseurs ensemble : le sol, les villages, les chemins, et le raccord de deux cellules tirées séparément. */

/** Ce que deux cellules disent d'une même case, la seconde la voyant de l'extérieur. */
function memeSocle(a: TirageDeCellule, b: TirageDeCellule) {
  let communes = 0;
  const { cadre } = a.socle.terrain;
  for (let k = 0; k < cadre.l * cadre.h; k++) {
    const [i, j] = [cadre.i0 + (k % cadre.l), cadre.j0 + Math.floor(k / cadre.l)];
    const v = rangDe(b.socle.terrain.cadre, i, j);
    if (v < 0) continue;
    communes++;
    for (const [x, y] of [[a.socle.terrain.altitude[k], b.socle.terrain.altitude[v]], [a.socle.eaux.eau[k], b.socle.eaux.eau[v]], [a.socle.eaux.gue[k], b.socle.eaux.gue[v]], [a.socle.voies.voie[k], b.socle.voies.voie[v]], [a.socle.voies.ouvrage[k], b.socle.voies.ouvrage[v]]]) {
      if (x !== y) return { communes, ecart: { i, j, x, y } };
    }
  }
  return { communes, ecart: null };
}

const passages = (de: TirageDeCellule, vers: TirageDeCellule, oui: (t: TirageDeCellule, k: number) => boolean) => {
  let combien = 0;
  const { cadre } = de.socle.terrain;
  for (let k = 0; k < de.sol.length; k++) {
    if (de.sol[k] === SOL.hors || !oui(de, k)) continue;
    const [i, j] = [cadre.i0 + (k % cadre.l), cadre.j0 + Math.floor(k / cadre.l)];
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const la = rangChezElle(vers, i + u, j + v);
      if (la !== null && oui(vers, la)) combien++;
    }
  }
  return combien;
};

describe("deux cellules voisines tirées séparément", () => {
  const { monde } = mondeDEssai();
  // Deux index neufs : l'une ne peut rien devoir à la mémoire de l'autre.
  const [cinq, six] = [tirerLaCellule(monde, 5), tirerLaCellule(mondeDEssai().monde, 6)];
  const dix = tirerLaCellule(mondeDEssai().monde, 10);

  it("lisent le même terrain, la même eau et les mêmes voies là où leurs cadres se recouvrent", () => {
    for (const autre of [six, dix]) {
      const { communes, ecart } = memeSocle(cinq, autre);
      expect(communes).toBeGreaterThan(50);
      expect(ecart).toBeNull();
    }
  });

  it("se raccordent : la route et la rivière passent d'un bord à l'autre", () => {
    expect(passages(cinq, six, (t, k) => t.socle.voies.voie[k] === VOIE.route)).toBeGreaterThan(0);
    expect(passages(six, dix, (t, k) => t.socle.eaux.eau[k] === EAU.riviere)).toBeGreaterThan(0);
  });

  it("ouvrent la même porte là où aucune voie ne passe, et un chemin y mène des deux côtés", () => {
    const neuf = tirerLaCellule(mondeDEssai().monde, 9);
    const [ici, la] = [cinq.portes.find((p) => p.vers === 9), neuf.portes.find((p) => p.vers === 5)];
    // Le sentier de Gué-Salé traverse déjà l'arête : pas de porte de plus.
    expect(ici === undefined).toBe(la === undefined);
    const [a, b] = [six.portes.find((p) => p.vers === 10)!, dix.portes.find((p) => p.vers === 6)!];
    expect(a.ici).toEqual(b.la);
    expect(a.la).toEqual(b.ici);
    expect(six.voie[rangChezElle(six, a.ici.i, a.ici.j)!]).not.toBe(VOIE.aucune);
    expect(dix.voie[rangChezElle(dix, b.ici.i, b.ici.j)!]).not.toBe(VOIE.aucune);
    expect(cinq.portes.some((p) => p.vers === 6)).toBe(false);
  });
});

describe("tirerLaCellule", () => {
  it("rend la même cellule pour la même graine, une autre pour une autre graine", () => {
    const tirer = (graine: number) => {
      const t = tirerLaCellule(mondeDEssai({ graine }).monde, 5);
      return { sol: [...t.sol], habitats: t.habitats, voie: [...t.voie] };
    };
    expect(tirer(1)).toEqual(tirer(1));
    expect(tirer(1).habitats).not.toEqual(tirer(2).habitats);
  });

  it("pose les villages au sec, hors de la ville, chacun sa case, nommés par leur place", () => {
    const { monde } = mondeDEssai();
    const t = tirerLaCellule(monde, 5);
    expect(t.habitats.length).toBeGreaterThan(20);
    expect(new Set(t.habitats.map((h) => `${h.i},${h.j}`)).size).toBe(t.habitats.length);
    for (const h of t.habitats) {
      expect(h.id).toBe(`${h.genre}:${h.i}:${h.j}`);
      expect(t.sol[rangChezElle(t, h.i, h.j)!]).not.toBe(SOL.eau);
      expect(Math.hypot(h.i + 0.5 - 60, h.j + 0.5 - 60)).toBeGreaterThanOrEqual(1.5);
    }
  });

  it("relie chaque habitat au reste par une voie ou un chemin", () => {
    const t = tirerLaCellule(mondeDEssai().monde, 5);
    for (const h of t.habitats) expect(t.voie[rangChezElle(t, h.i, h.j)!]).not.toBe(VOIE.aucune);
  });

  it("fait passer l'eau à la route par un pont", () => {
    const t = tirerLaCellule(mondeDEssai().monde, 6);
    const traversees = [...t.sol.keys()].filter((k) => t.sol[k] !== SOL.hors && t.socle.voies.voie[k] === VOIE.route && t.socle.eaux.eau[k] === EAU.riviere);
    expect(traversees.length).toBeGreaterThan(0);
    expect(traversees.every((k) => t.socle.voies.ouvrage[k] === OUVRAGE.pont)).toBe(true);
  });

  it("laisse son sol sauvage à une cellule sans personne", () => {
    const { monde } = mondeDEssai({ population: 0 });
    const t = tirerLaCellule(monde, 5);
    expect(t.habitats).toEqual([]);
    expect(t.portes).toEqual([]);
    expect([...t.sol].some((s) => s === SOL.champ || s === SOL.pature)).toBe(false);
    expect([...t.sol].some((s) => s === SOL.lande)).toBe(true);
  });

  it("donne au bord de l'eau des gens qui pêchent, et à la campagne ses cultures", () => {
    const { monde } = mondeDEssai();
    const metiers = [1, 6, 10].flatMap((c) => tirerLaCellule(monde, c).habitats.map((h) => h.metier));
    expect(metiers).toContain("peche");
    expect(metiers.filter((m) => m === "labour").length).toBeGreaterThan(metiers.length / 4);
    expect(tirerLaCellule(monde, 5).cultures).toContain("triticum_aestivum");
  });
});

describe("les cibles du §12.3", () => {
  const pays: [Regime, Parameters<typeof mondeDEssai>[0]][] = [
    ["plaine", {}],
    ["collines", { biome: "temperate_deciduous_forest" }],
    ["montagne", { biome: "tundra", hauteur: 68, temperature: 2, pluie: 40, population: 700 }],
    ["desert", { biome: "hot_desert", temperature: 27, pluie: 2, population: 1_500 }],
  ];
  const habitees = (m: MondeDeLaContree) => m.cellules.filter((c) => c.ruraux > 0);

  it.each(pays)("tombent dans leur fourchette : %s", (regime, options) => {
    const { monde } = mondeDEssai(options);
    const cellules = habitees(monde);
    expect(new Set(cellules.map((c) => c.regime))).toEqual(new Set([regime]));
    const m = mesurer(regime, cellules.reduce((n, c) => n + c.ruraux, 0), cellules.map((c) => tirerLaCellule(monde, c.numero)));
    for (const [cle, [min, max]] of Object.entries(CIBLES[regime]) as [keyof (typeof CIBLES)["plaine"], readonly [number, number]][]) {
      expect(m[cle], cle).toBeGreaterThanOrEqual(min);
      expect(m[cle], cle).toBeLessThanOrEqual(max);
    }
  });

  it("ne sème et ne s'établit au désert qu'à deux km d'une eau douce", () => {
    const { monde } = mondeDEssai({ biome: "hot_desert", temperature: 27, pluie: 2, population: 1_500 });
    for (const c of habitees(monde)) {
      const t = tirerLaCellule(monde, c.numero);
      for (let k = 0; k < t.sol.length; k++) if (t.sol[k] === SOL.champ || t.sol[k] === SOL.verger) expect(t.socle.eaux.douce[k]).toBeLessThanOrEqual(2);
      for (const h of t.habitats) expect(t.socle.eaux.douce[rangChezElle(t, h.i, h.j)!]).toBeLessThanOrEqual(2);
    }
  });
});
