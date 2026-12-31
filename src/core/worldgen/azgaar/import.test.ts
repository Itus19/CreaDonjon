import { describe, expect, it } from "vitest";
import { azgaarToAbstractWorld, zAzgaarExport } from "./import";
import { zAbstractWorld } from "../world";
import { simulateHistory } from "../history/simulate";
import { petiteCarte, petiteCarteClimat } from "./petiteCarte";

describe("azgaarToAbstractWorld", () => {
  const world = azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarte()));

  it("rend un monde abstrait valide", () => {
    expect(() => zAbstractWorld.parse(world)).not.toThrow();
  });

  it("reprend la graine de la carte et l'année du calendrier comme présent", () => {
    expect(world.seed).toBe(936_788_045);
    expect(world.presentYear).toBe(355);
  });

  it("ignore la culture « Wildlands », l'État « Neutrals » et tout ce qui est retiré", () => {
    expect(world.cultures.map((c) => c.name)).toEqual(["Granois"]);
    expect(world.states.map((s) => s.name)).toEqual(["Grania", "Vriia"]);
    expect(world.sites.map((s) => s.name)).toEqual(["Hornver", "Ostral", "Gué-Salé"]);
  });

  it("rattache une ville libre à aucun État, et oublie un peuple retiré", () => {
    const gue = world.sites.find((s) => s.name === "Gué-Salé");
    expect(gue).toMatchObject({ stateId: null, cultureId: null });
    expect(world.states.find((s) => s.name === "Vriia")?.cultureId).toBeNull();
  });

  it("convertit la population, le biome de la cellule et le rang de la ville", () => {
    const hornver = world.sites.find((s) => s.name === "Hornver")?.settlement;
    expect(hornver).toMatchObject({ population: 48_739, biome: "temperate_deciduous_forest", zone: "capitale", wealth: "reputee" });
    const ostral = world.sites.find((s) => s.name === "Ostral")?.settlement;
    expect(ostral).toMatchObject({ population: 4_200, biome: "grassland", zone: "capitale", wealth: "correcte" });
    const gue = world.sites.find((s) => s.name === "Gué-Salé")?.settlement;
    expect(gue).toMatchObject({ population: 450, biome: "wetland", zone: "bourg", wealth: "modeste" });
  });

  it("garde les traits de la ville pour son plan, et rien quand l'export n'en dit rien (V3.2-130)", () => {
    const hornver = world.sites.find((s) => s.name === "Hornver")?.settlement;
    expect(hornver?.townFeatures).toEqual({ walls: true, citadel: true, plaza: true, temple: true, shanty: false, port: true });
    expect(world.sites.find((s) => s.name === "Ostral")?.settlement.townFeatures).toBeUndefined();
  });

  it("donne à chaque ville une graine propre et stable", () => {
    const seeds = world.sites.map((s) => s.settlement.seed);
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarte())).sites.map((s) => s.settlement.seed)).toEqual(seeds);
  });

  it("relie les villes qui se suivent sur une route, en kilomètres, sans doublon, en gardant la plus courte", () => {
    expect(world.links).toEqual([
      { a: "b-1", b: "b-2", distanceKm: 120, kind: "road" },
      { a: "b-2", b: "b-3", distanceKm: 120, kind: "trail" },
    ]);
  });

  it("garde les guerres comme événements imposés, en ne gardant que les États qui existent", () => {
    expect(world.anchors).toEqual([
      { type: "war", id: "e-0", name: "Guerre de la Frontière", startYear: 349, endYear: 351, attackers: ["s-2"], defenders: ["s-1"] },
      { type: "war", id: "e-1", name: "Guerre en cours", startYear: 354, endYear: null, attackers: ["s-1"], defenders: ["s-2"] },
    ]);
  });

  it("fait tourner l'histoire sur la carte importée", () => {
    const chronicle = simulateHistory(world, { years: 300 });
    expect(chronicle.presentYear).toBe(355);
    expect(chronicle.events.some((e) => e.kind === "war" && e.imposed && e.endYear === null)).toBe(true);
  });
});

describe("azgaarToAbstractWorld — le climat de la carte (V3.2-187)", () => {
  const world = azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarteClimat()));
  const site = (name: string) => world.sites.find((s) => s.name === name);

  it("rend un monde abstrait valide", () => {
    expect(() => zAbstractWorld.parse(world)).not.toThrow();
  });

  it("pose sur chaque ville la température, les précipitations, la latitude, l'altitude et la côte de sa cellule", () => {
    expect(site("Hornver")?.settlement.climate).toEqual({ mean_temp_c: 9, precipitation: 60, latitude: 48, elevation_m: 400, coastal: true });
    expect(site("Ostral")?.settlement.climate).toEqual({ mean_temp_c: 12, precipitation: 20, latitude: 48, elevation_m: 16, coastal: false });
  });

  it("dit quelles villes sont sur un fleuve", () => {
    expect(site("Hornver")?.river).toBe(true);
    expect(site("Ostral")?.river).toBe(false);
  });

  it("range les villes par province, et laisse sans région une ville hors province", () => {
    expect(world.regions).toEqual([
      { id: "p-1", name: "Skipsia" },
      { id: "p-2", name: "Vrimarche" },
    ]);
    expect(site("Hornver")?.regionId).toBe("p-1");
    expect(site("Ostral")?.regionId).toBe("p-2");
    expect(site("Gué-Salé")?.regionId).toBeUndefined();
  });

  it("garde les volcans et les villes à moins de 150 km, la plus proche d'abord", () => {
    expect(world.volcanoes).toEqual([{ id: "m-0", name: "Mont Boburyme", siteIds: ["b-1", "b-2"] }]);
    const carte = petiteCarteClimat();
    const loin = azgaarToAbstractWorld(zAzgaarExport.parse({ ...carte, pack: { ...carte.pack, markers: [{ i: 0, type: "volcanoes", name: "Mont Bas", x: 38, y: 18 }] } }));
    expect(loin.volcanoes?.[0].siteIds).toEqual(["b-2", "b-3", "b-1"]);
  });

  it("une carte sans climat donne un monde sans climat", () => {
    const sans = azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarte()));
    expect(sans.sites.every((s) => s.settlement.climate === undefined && s.regionId === undefined)).toBe(true);
    expect(sans.regions).toBeUndefined();
    expect(sans.volcanoes).toBeUndefined();
  });
});

describe("zAzgaarExport", () => {
  it("refuse un fichier qui n'est pas un export complet d'Azgaar", () => {
    expect(() => zAzgaarExport.parse({ info: { version: "1.159.0" } })).toThrow();
    const sansCellules = petiteCarte() as { pack: Record<string, unknown> };
    delete sansCellules.pack.cells;
    expect(() => zAzgaarExport.parse(sansCellules)).toThrow();
  });

  it("refuse une version d'Azgaar qu'on ne sait pas lire", () => {
    const vieille = petiteCarte();
    vieille.info.version = "1.89.0";
    expect(() => azgaarToAbstractWorld(zAzgaarExport.parse(vieille))).toThrow(/version/);
  });
});

describe("azgaarToAbstractWorld — les emplacements libres (V3.2-189)", () => {
  // La cellule 2 est habitée, sans ville, à 72 km de Gué-Salé (18 unités × 4 km) ; la cellule 5, trop près de Hornver.
  const carte = () => {
    const base = petiteCarteClimat();
    const cells = base.pack.cells.map((cell, i) =>
      i === 2 ? { ...cell, p: [25, 30] as [number, number], pop: 3, culture: 1 } : i === 5 ? { ...cell, burg: 0, p: [12, 12] as [number, number], pop: 9, culture: 1 } : cell,
    );
    return {
      ...base,
      nameBases: [{ name: "Granois", b: "Hornver,Mirval,Combe" }],
      pack: { ...base.pack, cells, cultures: base.pack.cultures.map((c) => (c.i === 1 ? { ...c, base: 0 } : c)) },
    };
  };
  const world = azgaarToAbstractWorld(zAzgaarExport.parse(carte()));

  it("prend une cellule habitée sans ville, loin des autres, environ une pour trois villes", () => {
    expect(() => zAbstractWorld.parse(world)).not.toThrow();
    expect(world.freeSites?.map((f) => f.id)).toEqual(["h-2"]);
  });

  it("la relie à la ville la plus proche, distance réelle, et la nomme d'après la base de noms de son peuple", () => {
    const libre = world.freeSites?.[0];
    expect(libre).toMatchObject({ cultureId: "c-1", link: { siteId: "b-3", distanceKm: 72 }, regionId: "p-1" });
    expect(["Mirval", "Combe"]).toContain(libre?.name);
  });

  it("sans base de noms, assemble un nom des villes de la carte", () => {
    const sans = azgaarToAbstractWorld(zAzgaarExport.parse({ ...carte(), nameBases: undefined }));
    expect(sans.freeSites?.[0].name.length).toBeGreaterThan(1);
    expect(["Hornver", "Ostral", "Gué-Salé"]).not.toContain(sans.freeSites?.[0].name);
  });

  it("une carte sans positions de cellules n'a pas d'emplacements libres", () => {
    expect(azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarte())).freeSites ?? []).toEqual([]);
  });
});

describe("azgaarToAbstractWorld — la productivité des terres (V3.2-190)", () => {
  it("rapporte le rendement des biens du biome de chaque ville à celui de la ville médiane, borné à [0,3 ; 2]", () => {
    const carte = petiteCarte();
    const world = azgaarToAbstractWorld(zAzgaarExport.parse({ ...carte, pack: { ...carte.pack, goods: [{ value: 2, biomeOutput: { "6": 1, "4": 0.5 } }, { value: 1 }] } }));
    expect(() => zAbstractWorld.parse(world)).not.toThrow();
    expect(world.sites.map((s) => [s.name, s.productivity])).toEqual([
      ["Hornver", 2],
      ["Ostral", 1],
      ["Gué-Salé", 0.3],
    ]);
  });

  it("sans biens, pas de productivité : le noyau prend sa table par biome", () => {
    expect(azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarte())).sites.every((s) => s.productivity === undefined)).toBe(true);
  });

  it("V4-84 : garde le rendement de chaque famille de denrées par biome, rapporté au biome qui en produit le plus", () => {
    const carte = petiteCarte();
    const goods = [
      { name: "Grain", value: 1.5, biomeOutput: { "4": 0.06, "6": 0.03 } },
      { name: "Wine", value: 8, biomeOutput: { "6": 0.005 } },
      { name: "Beer", value: 1, biomeOutput: { "4": 0.01 } },
      { name: "Slaves", value: 2, biomeOutput: { "4": 1 } },
      { name: "Inconnu", value: 2, biomeOutput: { "4": 1 } },
      { name: "Stone", value: 1.5 },
    ];
    const world = azgaarToAbstractWorld(zAzgaarExport.parse({ ...carte, pack: { ...carte.pack, goods } }));
    expect(() => zAbstractWorld.parse(world)).not.toThrow();
    // Grain : prairie 0,09, forêt 0,045 → 4 et 2 ; boissons : forêt 0,04, prairie 0,01 → 4 et 1. Ni « Slaves » ni l'inconnu.
    expect(world.goodsByBiome).toEqual({ grassland: { grain: 4, drink: 1 }, temperate_deciduous_forest: { grain: 2, drink: 4 } });
  });

  it("V4-84 : sans biens, pas de rendements par biome", () => {
    expect(azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarte())).goodsByBiome).toBeUndefined();
  });
});

describe("les religions de la carte (V3.2-199)", () => {
  it("importe les religions (sans la 0 ni les retirées) et la religion de chaque ville, celle de sa cellule", () => {
    const carte = petiteCarte();
    const avec = {
      ...carte,
      pack: {
        ...carte.pack,
        cells: carte.pack.cells.map((c) => ({ ...c, religion: c.i === 1 ? 1 : c.i === 3 ? 2 : 0 })),
        religions: [
          { i: 0, name: "No religion" },
          { i: 1, name: "Ordre du Soleil", type: "Organized", culture: 1, center: 1, form: "Monotheism", deity: "Tresey, The Sun" },
          { i: 2, name: "Esprits", type: "Folk", culture: 2, center: 3 },
          { i: 3, name: "Retirée", type: "Cult", removed: true },
        ],
      },
    };
    const monde = azgaarToAbstractWorld(zAzgaarExport.parse(avec));
    expect(() => zAbstractWorld.parse(monde)).not.toThrow();
    expect(monde.religions).toEqual([
      { id: "r-1", name: "Ordre du Soleil", kind: "organized", cultureId: "c-1", centerSiteId: "b-1", form: "Monotheism", deity: "Tresey, The Sun" },
      { id: "r-2", name: "Esprits", kind: "folk", cultureId: null, centerSiteId: "b-2" },
    ]);
    expect(monde.sites.find((s) => s.name === "Hornver")?.religionId).toBe("r-1");
    expect(monde.sites.find((s) => s.name === "Gué-Salé")?.religionId).toBeUndefined();
  });

  it("une carte sans religions n'en a pas", () => {
    expect(azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarte())).religions).toBeUndefined();
  });
});

describe("une carte d'Azgaar 1.164 (V4-243)", () => {
  /** La même petite carte, dans la forme de 1.164 : bases de noms nommées, biens par climat. */
  const carte164 = (unite = "km") => {
    const c = petiteCarteClimat();
    const climats = ["", "Cfb", "Cfb", "BSk", "Cfb", "Cfb"];
    return {
      ...c,
      info: { ...c.info, version: "1.164.0" },
      settings: { ...c.settings, distanceUnit: unite },
      nameBases: [{ id: "french", name: "French", places: { names: ["Abbeville", "Agen"] } }],
      pack: {
        ...c.pack,
        cells: c.pack.cells.map((cell, i) => ({ ...cell, koppen: climats[i] ?? "Cfb" })),
        cultures: c.pack.cultures.map((x) => ({ ...x, base: "french" })),
        goods: [{ name: "Grain", value: 1, koppenOutput: { Cfb: 0.2, BSk: 0.4 } }],
      },
    };
  };
  const lire = (json: unknown) => azgaarToAbstractWorld(zAzgaarExport.parse(json));

  it("se lit, avec les mêmes villes que l'ancienne forme", () => {
    const monde = lire(carte164());
    expect(() => zAbstractWorld.parse(monde)).not.toThrow();
    expect(monde.sites.map((s) => s.name)).toEqual(lire(petiteCarteClimat()).sites.map((s) => s.name));
  });

  it("tire le rendement d'un biome des climats de ses cellules", () => {
    const { goodsByBiome } = lire(carte164());
    // La steppe (BSk) rend deux fois plus que l'océanique (Cfb).
    expect(goodsByBiome?.grassland).toEqual({ grain: 4 });
    expect(goodsByBiome?.temperate_deciduous_forest).toEqual({ grain: 2 });
  });

  it("convertit les milles d'un navigateur en anglais", () => {
    const [km, mi] = [lire(carte164()), lire(carte164("mi"))];
    expect(mi.links[0]!.distanceKm / km.links[0]!.distanceKm).toBeCloseTo(1.609, 2);
  });
});
