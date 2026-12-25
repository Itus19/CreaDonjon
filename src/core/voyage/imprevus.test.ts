import { describe, expect, it } from "vitest";
import { facteurEloignement, imprevuALHeure, menaceDuTroncon, tauxHoraire, typeImprevu, TYPES_IMPREVUS, TYPES_IMPREVUS_EN_MER, type LieuDeRoute, type RoadDanger } from "./imprevus";

const grandRoute: LieuDeRoute = { cle: "a|b|road", kind: "road", terrain: "grassland", kmDeLaVille: 30, regime: null };
const colTrouble: LieuDeRoute = { cle: "c|d|trail", kind: "trail", terrain: "mountain", kmDeLaVille: 30, regime: { stability: -60, grip: -60, legitimacy: 0, cohesion: 0, prosperity: -30, crime: 60, corruption: 0 } };

/** Combien d'imprévus sur `jours` journées de 8 heures (8 h à 16 h). */
function compter(lieu: LieuDeRoute, danger: RoadDanger, jours = 1000): number {
  let n = 0;
  for (let day = 0; day < jours; day++) for (let hour = 9; hour <= 16; hour++) if (imprevuALHeure({ worldSeed: 1, lieu, danger, day, hour })) n++;
  return n;
}

describe("imprévus de la route (V3.2-226)", () => {
  it("à graine égale, le même voyage tire les mêmes imprévus", () => {
    const a = Array.from({ length: 200 }, (_, d) => imprevuALHeure({ worldSeed: 3, lieu: colTrouble, danger: "normal", day: d, hour: 12 }));
    const b = Array.from({ length: 200 }, (_, d) => imprevuALHeure({ worldSeed: 3, lieu: colTrouble, danger: "normal", day: d, hour: 12 }));
    expect(a).toEqual(b);
    expect(a.some((x) => x !== null)).toBe(true);
  });

  it("« Périlleux » tire nettement plus que « Paisible »", () => {
    expect(compter(grandRoute, "perilous")).toBeGreaterThan(compter(grandRoute, "calm") * 3);
  });

  it("un sentier de montagne sous un régime faible est plus risqué qu'une grand-route de plaine", () => {
    const hostiles = (lieu: LieuDeRoute) => {
      let n = 0;
      for (let day = 0; day < 2000; day++) for (let hour = 9; hour <= 16; hour++) if (imprevuALHeure({ worldSeed: 1, lieu, danger: "normal", day, hour })?.genre === "hostile") n++;
      return n;
    };
    expect(hostiles(colTrouble)).toBeGreaterThan(hostiles(grandRoute) * 2);
  });

  it("on ne s'égare pas sur une route ; on y croise plus de marchands", () => {
    const egarement = typeImprevu("egarement")!;
    expect(tauxHoraire(egarement, grandRoute, "normal")).toBe(0);
    expect(tauxHoraire(egarement, { ...grandRoute, kind: "trail" }, "normal")).toBeGreaterThan(0);
  });

  it("près des murs, la route est plus sûre", () => {
    expect(facteurEloignement(0)).toBe(0.5);
    expect(facteurEloignement(40)).toBe(1.5);
  });

  it("le DD d'un jet vient du terrain (SRD) : navigation en montagne 15", () => {
    let trouve = null;
    for (let day = 0; day < 5000 && !trouve; day++) {
      const t = imprevuALHeure({ worldSeed: 9, lieu: colTrouble, danger: "perilous", day, hour: 12 });
      if (t?.key === "egarement") trouve = t;
    }
    expect(trouve?.jet).toEqual({ competence: "survival", dd: 15 });
  });

  it("chaque type a une phrase et un genre", () => {
    for (const t of TYPES_IMPREVUS) expect(t.phrase.length).toBeGreaterThan(10);
  });

  it("pendant le sommeil, seuls les hostiles et les bruits de la nuit ; en marchant, jamais les bruits de la nuit", () => {
    for (let day = 0; day < 3000; day++) {
      const nuit = imprevuALHeure({ worldSeed: 2, lieu: colTrouble, danger: "perilous", day, hour: 2, dort: true });
      if (nuit) expect(["hostile", "alerte"]).toContain(nuit.genre);
      const jour = imprevuALHeure({ worldSeed: 2, lieu: colTrouble, danger: "perilous", day, hour: 12 });
      if (jour) expect(jour.genre).not.toBe("alerte");
    }
  });
});

describe("V3.2-232 — les imprévus en mer", () => {
  const enMer = { cle: "a|b|sea", kind: "sea" as const, terrain: "coastal" as const, kmDeLaVille: 0, regime: null };

  it("tire dans le catalogue de la mer, jamais une bête ni un égarement", () => {
    const vus = new Set<string>();
    for (let day = 0; day < 400; day++) for (let hour = 0; hour < 24; hour++) {
      const t = imprevuALHeure({ worldSeed: 7, lieu: enMer, danger: "perilous", day, hour });
      if (t) vus.add(t.key);
    }
    expect([...vus].every((k) => TYPES_IMPREVUS_EN_MER.some((t) => t.key === k))).toBe(true);
    expect(vus.has("tempete")).toBe(true);
    expect(vus.has("pirates")).toBe(true);
  });

  it("l'éloignement des villes ne joue pas en mer", () => {
    const pirates = TYPES_IMPREVUS_EN_MER.find((t) => t.key === "pirates")!;
    expect(tauxHoraire(pirates, { ...enMer, kmDeLaVille: 0 }, "normal")).toBe(tauxHoraire(pirates, { ...enMer, kmDeLaVille: 80 }, "normal"));
  });

  it("endormi à bord, seuls les pirates peuvent surgir", () => {
    for (let day = 0; day < 200; day++) for (let hour = 0; hour < 24; hour++) {
      const t = imprevuALHeure({ worldSeed: 3, lieu: enMer, danger: "perilous", day, hour, dort: true });
      if (t) expect(t.key).toBe("pirates");
    }
  });
});

describe("V4-240 — une menace sur la route", () => {
  const rencontres = (menace?: number) => {
    const lieu: LieuDeRoute = menace === undefined ? grandRoute : { ...grandRoute, menace };
    let n = 0;
    for (let day = 0; day < 1000; day++) for (let hour = 9; hour <= 16; hour++) if (imprevuALHeure({ worldSeed: 1, lieu, danger: "normal", day, hour })?.key === "menace") n++;
    return n;
  };

  it("ne se rencontre que là où une menace rôde, et de plus en plus jusqu'à la troisième étape, qui coupe les routes", () => {
    expect(rencontres()).toBe(0);
    const [signes, victimes, routes, ouverte] = [0, 1, 2, 3].map((e) => rencontres(e));
    expect(signes).toBeGreaterThan(0);
    expect(victimes).toBeGreaterThan(signes!);
    expect(routes).toBeGreaterThan(victimes! * 2);
    expect(ouverte).toBe(routes);
  });

  it("tient les tronçons qui touchent sa ville ou sa source ; la plus avancée l'emporte", () => {
    const menaces = [{ stage: 0, siteIds: ["a", "ruine"] }, { stage: 2, siteIds: ["b"] }];
    expect(menaceDuTroncon(menaces, { from: "a", to: "c" })?.stage).toBe(0);
    expect(menaceDuTroncon(menaces, { from: "a", to: "b" })?.stage).toBe(2);
    expect(menaceDuTroncon(menaces, { from: "c", to: "d" })).toBeNull();
    expect(menaceDuTroncon(undefined, { from: "a", to: "b" })).toBeNull();
  });
});
