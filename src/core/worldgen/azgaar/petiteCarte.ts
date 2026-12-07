/** Un export Azgaar minuscule, de la même forme que le vrai (specs/generation-du-monde.md §8.1). Partagé par les tests. */
export function petiteCarte() {
  const cell = (i: number, biome: number, burg: number) => ({ i, biome, burg });
  return {
    info: { version: "1.159.0", seed: "936788045", mapName: "Essai", width: 100, height: 100 },
    settings: { populationRate: 1000, distanceScale: 4, options: { map: { lore: { calendar: { year: 355, era: "Ère d'essai" } } } } },
    pack: {
      cells: [cell(0, 0, 0), cell(1, 6, 1), cell(2, 6, 0), cell(3, 4, 2), cell(4, 12, 3), cell(5, 6, 4)],
      cultures: [
        { i: 0, name: "Wildlands" },
        { i: 1, name: "Granois" },
        { i: 2, name: "Vriens", removed: true },
      ],
      burgs: [
        0,
        { i: 1, name: "Hornver", cell: 1, x: 10, y: 10, state: 1, culture: 1, capital: 1, population: 48.739, group: "capital", citadel: 1, walls: 1, plaza: 1, temple: 1, shanty: 0, port: 12 },
        { i: 2, name: "Ostral", cell: 3, x: 40, y: 10, state: 2, culture: 1, capital: 1, population: 4.2, group: "town" },
        { i: 3, name: "Gué-Salé", cell: 4, x: 40, y: 40, state: 0, culture: 0, capital: 0, population: 0.45, group: "village" },
        { i: 4, name: "Ruine", cell: 5, x: 0, y: 0, state: 1, culture: 1, capital: 0, population: 1, removed: true },
      ],
      states: [
        { i: 0, name: "Neutrals" },
        { i: 1, name: "Grania", capital: 1, culture: 1 },
        { i: 2, name: "Vriia", capital: 2, culture: 2 },
        { i: 3, name: "Disparu", capital: 4, culture: 1, removed: true },
      ],
      routes: [
        { i: 0, group: "roads", points: [[10, 10, 1], [25, 10, 2], [40, 10, 3]] },
        { i: 1, group: "trails", points: [[40, 10, 3], [40, 40, 4]] },
        { i: 2, group: "searoutes", points: [[10, 10, 1], [40, 10, 3]] },
      ],
      events: [
        { i: 0, type: "war", name: "Guerre de la Frontière", start: "349", end: "351", attackers: [2], defenders: [1] },
        { i: 1, type: "war", name: "Guerre en cours", start: "354", attackers: [1], defenders: [2, 3] },
        { i: 2, type: "vassalage", name: "Vassalité", start: "330", suzerain: 1, vassal: 2 },
      ],
    },
  };
}

/**
 * La même petite carte, avec ce qu'il faut pour la dessiner (V3.2-141) : six
 * cellules carrées de 10 unités, deux rangées de trois, une mer, un lac, une
 * rivière. Sommet n : x = (n % 4) × 10, y = ⌊n / 4⌋ × 10.
 */
export function petiteCarteDessinable() {
  const carte = petiteCarte();
  const vertices = Array.from({ length: 12 }, (_, n) => ({ i: n, p: [(n % 4) * 10, Math.floor(n / 4) * 10] }));
  //               mer          terre        terre        terre        lac          terre
  const heights = [5, 30, 35, 40, 18, 50];
  const features = [1, 2, 2, 2, 3, 2];
  const states = [0, 1, 1, 2, 0, 3];
  const cells = carte.pack.cells.map((cell, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const v = [row * 4 + col, row * 4 + col + 1, (row + 1) * 4 + col + 1, (row + 1) * 4 + col];
    return { ...cell, v, p: [col * 10 + 5, row * 10 + 5.04], h: heights[i], f: features[i], state: states[i] };
  });
  return {
    ...carte,
    pack: {
      ...carte.pack,
      cells,
      vertices,
      features: [
        0,
        { i: 1, type: "ocean", land: false, vertices: [] },
        { i: 2, type: "island", land: true, vertices: [1, 3, 11, 9, 10, 6, 5] },
        { i: 3, type: "lake", land: false, vertices: [5, 6, 10, 9] },
      ],
      rivers: [
        { i: 1, cells: [2, 5, -1], discharge: 144 },
        { i: 2, cells: [3], discharge: 4 },
      ],
    },
  };
}

/**
 * V3.2-187 — la même petite carte, avec son climat : température et
 * précipitations des cellules de la grille, altitude, côte, fleuve, provinces
 * et un volcan. Hornver est côtière et sur un fleuve, en altitude (h 38).
 */
export function petiteCarteClimat() {
  const carte = petiteCarte();
  //            g   h   t   r  province
  const extra = [
    { g: 0, h: 5, t: -1, r: 0, province: 0 },
    { g: 1, h: 38, t: 1, r: 3, province: 1 },
    { g: 2, h: 30, t: 2, r: 0, province: 1 },
    { g: 3, h: 22, t: 2, r: 0, province: 2 },
    { g: 4, h: 20, t: 1, r: 0, province: 0 },
    { g: 5, h: 50, t: 3, r: 0, province: 1 },
  ];
  return {
    ...carte,
    settings: { ...carte.settings, heightExponent: 2 },
    mapCoordinates: { latN: 50, latS: 30, latT: 20 },
    grid: { cells: [{ temp: 14, prec: 10 }, { temp: 9, prec: 12 }, { temp: 8, prec: 6 }, { temp: 12, prec: 4 }, { temp: 15, prec: 30 }, { temp: 2, prec: 8 }] },
    pack: {
      ...carte.pack,
      cells: carte.pack.cells.map((cell, i) => ({ ...cell, ...extra[i] })),
      provinces: [0, { i: 1, name: "Skipsia" }, { i: 2, name: "Vrimarche", removed: false }],
      markers: [
        { i: 0, type: "volcanoes", name: "Mont Boburyme", x: 12, y: 14, cell: 5 },
        { i: 1, type: "hot-springs", name: "Sources chaudes", x: 40, y: 40, cell: 4 },
      ],
    },
  };
}
