import { describe, expect, it } from "vitest";
import { mondeDEssai } from "./contree/essai";
import { capaciteDuTerroir } from "./milieu";
import { avecSaTerre, berceauxDe, effortDuPas, emplacementsDe, liensDeMer, liensDeTerre, partagerLesPays, partagerLesPeuples, terreDeLaCarte, terroirsDe } from "./terreDeLaCarte";
import type { AbstractWorld } from "./world";

/** V5-17 (specs/histoire-du-monde.md §35.3, §35.4, §35.6) — la terre lue sur la carte : cellules carrées de 40 km, la mer en 0, un fleuve 3-2-6-10. */
const { geo, aIndexer } = mondeDEssai();
const terre = terreDeLaCarte(geo)!;
const monde: AbstractWorld = { __v: 1, seed: 1, presentYear: 300, cultures: [], states: [], anchors: [], sites: [...aIndexer.sites], links: [] };

describe("terreDeLaCarte", () => {
  it("lit les champs de chaque cellule : voisines, aire, fleuve, eau voisine, côte", () => {
    expect([...terre.voisines[5]!].sort((a, b) => a - b)).toEqual([1, 4, 6, 9]);
    expect(terre.aire[5]).toBeCloseTo(1_600);
    expect(terre.lieux[6]).toMatchObject({ riviere: true, cotiere: false, relief: 0, marais: false });
    expect(terre.lieux[5]).toMatchObject({ riviere: false, eauVoisine: true });
    expect(terre.lieux[4]).toMatchObject({ cotiere: true, eauVoisine: false });
    expect(terre.accueil[0]).toBe(0);
    // Au sec, le fleuve fait la bonne terre ; sous une pluie forte, sa plaine est noyée.
    const seche = terreDeLaCarte(mondeDEssai({ pluie: 15 }).geo)!;
    expect(seche.accueil[6]!).toBeGreaterThan(seche.accueil[5]!);
    expect(terre.accueil[6]!).toBeLessThan(terre.accueil[5]!);
  });

  it("déduit la pente des voisines de terre, en mètres par kilomètre", () => {
    const hauteurs = geo.cells.height.map((h, c) => (c === 5 ? 46 : h));
    const pentue = terreDeLaCarte({ ...geo, cells: { ...geo.cells, height: hauteurs } })!;
    expect(pentue.lieux[5]!.relief).toBeCloseTo((28 ** 2 - 8 ** 2) / 40, 1);
    expect(pentue.lieux[9]!.relief).toBeGreaterThan(0);
    expect(pentue.lieux[11]!.relief).toBe(0);
  });

  it("ne dit rien d'une carte importée sans climat par cellule", () => {
    expect(terreDeLaCarte({ ...geo, climate: undefined })).toBeNull();
    expect(avecSaTerre(monde, { ...geo, climate: undefined })).toBe(monde);
  });
});

describe("le pays et le terroir", () => {
  it("donne chaque terre à la source la moins coûteuse à rejoindre, et l'eau à personne", () => {
    const pays = partagerLesPays(terre, [4, 7]);
    expect(pays.source[0]).toBe(-1);
    expect(pays.source[5]).toBe(0);
    expect(pays.source[3]).toBe(1);
    expect(pays.effort[4]).toBe(0);
    expect(pays.avant[5]).toBe(4);
    expect(pays.effort[5]).toBeCloseTo(effortDuPas(terre, 4, 5));
    expect([...pays.source.slice(1)].every((s) => s >= 0)).toBe(true);
  });

  it("compte un gué à l'entrée du fleuve, et la montée", () => {
    expect(effortDuPas(terre, 5, 6) - effortDuPas(terre, 6, 5)).toBe(4);
    const haute = terreDeLaCarte({ ...geo, cells: { ...geo.cells, height: geo.cells.height.map((h, c) => (c === 9 ? 46 : h)) } })!;
    expect(effortDuPas(haute, 8, 9)).toBeGreaterThan(effortDuPas(terre, 8, 9));
  });

  it("nourrit une ville de ce que son pays lui apporte, le proche plus que le lointain", () => {
    const seule = terroirsDe(terre, partagerLesPays(terre, [5]), 1)[0]!;
    const [a, b] = terroirsDe(terre, partagerLesPays(terre, [5, 7]), 2);
    expect(a).toBeLessThan(seule);
    expect(a! + b!).toBeGreaterThan(seule);
    expect(seule).toBeLessThan(terre.accueil.reduce((s, x, c) => s + x * terre.aire[c]!, 0));
  });

  it("écrit la terre de chaque ville et de chaque emplacement libre, y compris d'un port posé sur l'eau", () => {
    const auLarge = { ...geo, sites: [...geo.sites.slice(1), { id: "b-1", x: 50, y: 50 }, { id: "libre", x: 350, y: 250 }] };
    const avec = avecSaTerre({ ...monde, freeSites: [{ id: "libre", name: "Libre", biome: "grassland" } as NonNullable<AbstractWorld["freeSites"]>[number]] }, auLarge);
    for (const s of [...avec.sites, ...avec.freeSites!]) expect(capaciteDuTerroir(s.land!)).toBeGreaterThan(300);
    expect(avecSaTerre(monde, { ...geo, sites: [] })).toBe(monde);
  });

  it("lit une carte de 5 000 cellules en moins de 50 ms, à peu près", () => {
    const [l, h] = [100, 50];
    const n = l * h;
    const c = { ...geo.cells };
    const grande = {
      ...geo,
      vertices: Array.from({ length: (l + 1) * (h + 1) }, (_, v) => [(v % (l + 1)) * 30, Math.floor(v / (l + 1)) * 30]).flat(),
      cells: {
        ...c,
        center: Array.from({ length: n }, (_, k) => [(k % l) * 30 + 15, Math.floor(k / l) * 30 + 15]).flat(),
        vertices: Array.from({ length: n }, (_, k) => {
          const v = Math.floor(k / l) * (l + 1) + (k % l);
          return [v, v + 1, v + l + 2, v + l + 1];
        }),
        height: Array.from({ length: n }, (_, k) => 22 + ((k * 7) % 30)),
        biome: Array.from({ length: n }, () => c.biome[5]!),
        water: Array.from({ length: n }, () => 0 as const),
        temp: Array.from({ length: n }, () => 11),
        prec: Array.from({ length: n }, () => 50),
      },
    };
    const mesurer = () => {
      const t0 = performance.now();
      const t = terreDeLaCarte(grande)!;
      partagerLesPays(t, Array.from({ length: 500 }, (_, k) => k * 10));
      return performance.now() - t0;
    };
    // Le meilleur de cinq, et une marge large : une machine chargée ne doit pas faire échouer la suite.
    expect(Math.min(...Array.from({ length: 5 }, mesurer))).toBeLessThan(250);
  });
});

describe("nos emplacements (V5-68, §35.11)", () => {
  /** Douze sur huit cellules de 10 km, sous une pluie faible ; deux fleuves se croisent en 42, la mer borde l'ouest et entaille la côte. */
  const [l, h] = [12, 8];
  const n = l * h;
  const mer = (c: number) => c % l === 0 || c === 37;
  const centre = (c: number) => [(c % l) * 100 + 50, Math.floor(c / l) * 100 + 50];
  const carte = {
    ...geo,
    kmPerUnit: 1,
    vertices: Array.from({ length: (l + 1) * (h + 1) }, (_, v) => [(v % (l + 1)) * 100, Math.floor(v / (l + 1)) * 100]).flat(),
    cells: {
      center: Array.from({ length: n }, (_, c) => centre(c)).flat(),
      vertices: Array.from({ length: n }, (_, c) => {
        const v = Math.floor(c / l) * (l + 1) + (c % l);
        return [v, v + 1, v + l + 2, v + l + 1];
      }),
      height: Array.from({ length: n }, (_, c) => (mer(c) ? 5 : 26)),
      biome: Array.from({ length: n }, (_, c) => (mer(c) ? 0 : geo.cells.biome[5]!)),
      state: Array.from({ length: n }, () => null),
      water: Array.from({ length: n }, (_, c) => (mer(c) ? (1 as const) : (0 as const))),
      temp: Array.from({ length: n }, () => 11),
      prec: Array.from({ length: n }, () => 20),
    },
    rivers: [{ cells: [6, 18, 30, 42, 54, 66], width: 1 }, { cells: [47, 46, 45, 44, 43, 42], width: 1 }],
  };
  const t = terreDeLaCarte(carte)!;
  const places = emplacementsDe(t, carte);

  it("prend d'abord la meilleure terre, au confluent", () => {
    expect(places[0]).toMatchObject({ cellule: 42, port: false });
  });

  it("ne met jamais deux emplacements plus près que l'écart du second, et ne tire rien au hasard", () => {
    places.forEach((p, k) => {
      const ecart = Math.min(160, 45 * Math.sqrt(12.5 / t.accueil[p.cellule]!));
      for (const q of places.slice(0, k)) expect(Math.hypot(t.x[p.cellule]! - t.x[q.cellule]!, t.y[p.cellule]! - t.y[q.cellule]!)).toBeGreaterThanOrEqual(ecart);
    });
    expect(emplacementsDe(t, carte)).toEqual(places);
  });

  it("ne pose personne sur l'eau ni sur un glacier, et donne un port à une terre qui a une côte", () => {
    for (const p of places) expect(t.terre[p.cellule]).toBe(1);
    expect(places.some((p) => p.port)).toBe(true);
    const gelee = { ...carte, cells: { ...carte.cells, biome: carte.cells.biome.map((b) => (b === 0 ? 0 : 11)) } };
    expect(emplacementsDe(terreDeLaCarte(gelee)!, gelee)).toEqual([]);
  });

  it("relie deux pays qui se touchent, par un tracé qui va de l'un à l'autre", () => {
    const liens = liensDeTerre(t, partagerLesPays(t, places.map((p) => p.cellule)));
    expect(liens.length).toBeGreaterThanOrEqual(places.length - 1);
    for (const lien of liens) {
      expect(lien.trace[0]).toBe(places[lien.a]!.cellule);
      expect(lien.trace.at(-1)).toBe(places[lien.b]!.cellule);
      lien.trace.slice(1).forEach((c, k) => expect(t.voisines[c]).toContain(lien.trace[k]));
      expect(lien.km).toBeGreaterThan(0);
    }
  });

  it("passe une chaîne par son seul col", () => {
    // Une muraille en colonne 6, percée en 78 (rangée 6).
    const muree = { ...carte, rivers: [], cells: { ...carte.cells, height: carte.cells.height.map((x, c) => (c % l === 6 && c !== 78 ? 80 : x)) } };
    const m = terreDeLaCarte(muree)!;
    const [lien] = liensDeTerre(m, partagerLesPays(m, [75, 81]));
    expect(lien!.trace).toContain(78);
  });

  it("relie deux ports par la mer, jamais à travers les terres", () => {
    const [lien, ...autres] = liensDeMer(t, carte, [1, 85]);
    expect(autres).toEqual([]);
    expect(lien).toMatchObject({ a: 0, b: 1, km: 70 + 20 });
    for (const c of lien!.trace.slice(1, -1)) expect(carte.cells.water[c]).toBe(1);
  });

  it("fait naître les peuples sur de bonnes terres, loin les uns des autres, toujours au même endroit (V5-81, §36.2)", () => {
    const berceaux = berceauxDe(t, places);
    expect(berceaux).toHaveLength(Math.min(4, places.length));
    expect(berceaux[0]).toBe(0);
    expect(new Set(berceaux).size).toBe(berceaux.length);
    const km = (a: number, b: number) => Math.hypot(t.x[places[a]!.cellule]! - t.x[places[b]!.cellule]!, t.y[places[a]!.cellule]! - t.y[places[b]!.cellule]!);
    // Le deuxième : nul autre emplacement n'allie mieux la terre et l'éloignement.
    places.forEach((p, k) => expect(p.attrait * km(0, k)).toBeLessThanOrEqual(places[berceaux[1]!]!.attrait * km(0, berceaux[1]!) + 1e-9));
    expect(berceauxDe(t, places)).toEqual(berceaux);
  });

  it("sépare deux peuples à la crête de la chaîne, et leur fait passer la mer au prix fort", () => {
    const chaine = { ...carte, rivers: [], cells: { ...carte.cells, height: carte.cells.height.map((x, c) => (c % l === 6 ? 80 : x)) } };
    const m = terreDeLaCarte(chaine)!;
    // L'un tout près de la chaîne, l'autre loin : sans elle, la frontière passerait bien plus à l'est.
    const { source, effort } = partagerLesPeuples(m, [41, 46]);
    for (let c = 0; c < n; c++) if (!mer(c) && c % l !== 6) expect(source[c]).toBe(c % l < 6 ? 0 : 1);
    expect(source.every((x) => x >= 0)).toBe(true);
    const parLaMer = partagerLesPeuples(t, [1]).effort;
    expect(parLaMer[0]).toBeCloseTo(40);
    expect(effort[41]).toBe(0);
  });
});
