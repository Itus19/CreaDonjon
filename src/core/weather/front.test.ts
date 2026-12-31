import { describe, expect, it } from "vitest";
import { seedForGame } from "../worldgen/gameSeed";
import { climatDeLaPartie, climateOf, DEFAULT_WORLD_CLIMATE, type Climate } from "./climate";
import { directionDuVent, KM_PAR_JOUR, venuDe, type Front } from "./front";
import { weatherAt } from "./weather";

const BASE = climateOf({ biome: "temperate_deciduous_forest", climate: { latitude: 45 } }, DEFAULT_WORLD_CLIMATE);
const sous = (f: Partial<Front>): Climate => ({ ...BASE, front: { x: 700, y: 900, winds: [{ to: 90, share: 1 }], slope: 0, seed: 7, ...f } });
const pluie = (climate: Climate, seed: number, jour: number, heure: number) => weatherAt({ climate, phase: (jour % 360) / 360, absoluteDay: jour, hour: heure, seed }).precipitation !== "none";
const partDePluie = (climat: (k: number) => Climate) => {
  let n = 0;
  for (let k = 0; k < 20; k++) for (let j = 0; j < 360; j++) for (const h of [2, 8, 14, 20]) if (pluie(climat(k), k, j, h)) n++;
  return n / (20 * 360 * 4);
};

describe("les fronts (V5-15)", () => {
  it("deux villes à moins de 30 km ont presque toujours le même temps, même avec des graines étrangères", () => {
    let pareils = 0;
    let seules = 0;
    for (let j = 0; j < 360; j++) {
      if (pluie(sous({}), 1, j, 12) === pluie(sous({ x: 725 }), 2, j, 12)) pareils++;
      if (pluie(BASE, 1, j, 12) === pluie(BASE, 2, j, 12)) seules++;
    }
    expect(pareils / 360).toBeGreaterThan(0.93);
    expect(pareils).toBeGreaterThan(seules);
  });

  it("la ville sous le vent reçoit le front quelques heures plus tard", () => {
    const heures = Array.from({ length: 24 * 360 }, (_, h) => h + 24);
    const decalage = 6;
    const loin = sous({ x: 700 + (KM_PAR_JOUR * decalage) / 24 });
    const accord = (d: number) => heures.filter((h) => pluie(sous({}), 1, Math.floor(h / 24), h % 24) === pluie(loin, 1, Math.floor((h + d) / 24), (h + d) % 24)).length;
    expect(accord(decalage)).toBeGreaterThan(accord(0));
    expect(accord(decalage)).toBeGreaterThan(accord(-decalage));
  });

  it("le versant sous le vent est plus sec que l'autre sur une année, et la plaine garde sa pluie", () => {
    const versant = (slope: number) => partDePluie((k) => sous({ slope, seed: k * 977 + 5 }));
    const [sec, plat, humide] = [versant(-1), versant(0), versant(1)];
    expect(sec).toBeLessThan(plat);
    expect(plat).toBeLessThan(humide);
    expect(Math.abs(plat - partDePluie(() => BASE))).toBeLessThan(0.05);
  });

  it("le vent tourne autour du vent dominant, et se dit par où il vient", () => {
    const front = sous({}).front!;
    for (let j = 0; j < 100; j++) expect(Math.abs(directionDuVent(front, j) - 90)).toBeLessThanOrEqual(55);
    expect(venuDe(90)).toBe("west");
    expect(venuDe(225)).toBe("northeast");
  });

  it("sans repère, une ville garde le ciel qu'elle avait, au degré près", () => {
    const releves = [3, 47, 120, 200, 333].map((j) => weatherAt({ climate: BASE, phase: j / 360, absoluteDay: j, hour: 14, seed: 42 }));
    expect(releves).toMatchSnapshot();
    expect(releves.every((w) => !("windFrom" in w))).toBe(true);
    expect(climatDeLaPartie(BASE, 99)).toEqual(BASE);
  });

  it("chaque partie a ses fronts, les mêmes pour toutes ses villes", () => {
    const a = climatDeLaPartie(sous({}), 5).front!.seed;
    expect(a).toBe(climatDeLaPartie(sous({ x: 1 }), 5).front!.seed);
    expect(a).toBe(seedForGame(5, 7));
    expect(climatDeLaPartie(sous({}), 0).front!.seed).toBe(7);
  });
});
