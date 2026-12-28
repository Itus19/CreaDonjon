import { describe, expect, it } from "vitest";
import { bandeDeRenommee, deformation, porteeDansLaFaction, porteeDansLaVille, renommee, rumeursDuPorteur, type HautFaitConnu } from "./rumeur";

const fait = (f: Partial<HautFaitConnu> = {}): HautFaitConnu => ({
  id: "d1",
  kind: "meurtre",
  gravity: "marquant",
  cityId: "bourg",
  occurredHour: 1000,
  witnesses: 6,
  factionId: null,
  summary: "Ash a tué Bram.",
  pcName: "Ash",
  isTrue: true,
  ...f,
});

describe("porteeDansLaVille — V3.2-167 (specs/reputation.md §3.1)", () => {
  it("un meurtre vu sur la place d'un bourg est su d'une grande partie du bourg en deux jours", () => {
    expect(porteeDansLaVille(fait(), { population: 2000, sauts: 0, hour: 1048 })).toBeGreaterThan(0.6);
  });

  it("un larcin vu d'un seul témoin reste confidentiel", () => {
    expect(porteeDansLaVille(fait({ kind: "vol", gravity: "mineur", witnesses: 1 }), { population: 2000, sauts: 0, hour: 1048 })).toBeLessThan(0.1);
  });

  it("sans témoin, pas de rumeur ; avant l'acte, rien", () => {
    expect(porteeDansLaVille(fait({ witnesses: 0 }), { population: 2000, sauts: 0, hour: 1100 })).toBe(0);
    expect(porteeDansLaVille(fait(), { population: 2000, sauts: 0, hour: 900 })).toBe(0);
  });

  it("V4-46 : le délai de la route remplace celui des sauts, et une ville que rien ne relie n'apprend rien", () => {
    const porteur = (heures: number | null | undefined, hour: number) => rumeursDuPorteur([fait()], { holderId: "port", population: 2000, sautsDepuis: () => 1, heuresDepuis: () => heures, factionId: null, hour, seed: 1 });
    expect(porteur(100, 1_099)).toEqual([]);
    expect(porteur(100, 1_130)).toHaveLength(1);
    expect(porteur(null, 1_130)).toEqual([]);
    expect(porteur(undefined, 1_060)).toHaveLength(1);
  });

  it("un hameau sait plus vite qu'une capitale", () => {
    const t = { sauts: 0, hour: 1006 };
    expect(porteeDansLaVille(fait(), { ...t, population: 80 })).toBeGreaterThan(porteeDansLaVille(fait(), { ...t, population: 80_000 }));
  });

  it("elle s'éteint avec le temps, une légende jamais", () => {
    const loin = { population: 2000, sauts: 0, hour: 1000 + 24 * 365 };
    expect(porteeDansLaVille(fait({ gravity: "notable" }), loin)).toBeLessThan(0.01);
    expect(porteeDansLaVille(fait({ gravity: "legendaire" }), loin)).toBeGreaterThan(0.9);
  });

  it("elle voyage plus tard et plus faible vers la ville voisine ; un larcin ne quitte pas sa ville", () => {
    const ici = porteeDansLaVille(fait(), { population: 2000, sauts: 0, hour: 1200 });
    const voisine = porteeDansLaVille(fait(), { population: 2000, sauts: 1, hour: 1200 });
    expect(voisine).toBeGreaterThan(0);
    expect(voisine).toBeLessThan(ici);
    expect(porteeDansLaVille(fait(), { population: 2000, sauts: 1, hour: 1010 })).toBe(0);
    expect(porteeDansLaVille(fait({ gravity: "mineur" }), { population: 2000, sauts: 1, hour: 1200 })).toBe(0);
    expect(porteeDansLaVille(fait({ gravity: "notable" }), { population: 2000, sauts: 2, hour: 1200 })).toBe(0);
    expect(porteeDansLaVille(fait(), { population: 2000, sauts: null, hour: 1200 })).toBe(0);
  });
});

describe("porteeDansLaFaction", () => {
  it("la faction de la victime l'apprend de ses membres après un jour", () => {
    expect(porteeDansLaFaction(fait({ factionId: "guilde" }), { factionId: "guilde", hour: 1010 })).toBe(0);
    expect(porteeDansLaFaction(fait({ factionId: "guilde" }), { factionId: "guilde", hour: 1030 })).toBeGreaterThan(0.7);
    expect(porteeDansLaFaction(fait({ factionId: "guilde" }), { factionId: "autre", hour: 1030 })).toBe(0);
  });
});

describe("deformation — à graine fixe (§3.3)", () => {
  it("la même graine donne la même déformation", () => {
    expect(deformation(fait(), "voisine", 2, 42)).toEqual(deformation(fait(), "voisine", 2, 42));
  });

  it("loin et avec peu de témoins, on déforme plus souvent qu'ici devant la foule", () => {
    const compte = (sauts: number, witnesses: number) =>
      Array.from({ length: 400 }, (_, i) => deformation(fait({ id: `d${i}`, witnesses }), "v", sauts, 7)).filter((d) => d.kind !== "fidele").length;
    expect(compte(3, 1)).toBeGreaterThan(compte(0, 6));
  });

  it("le mauvais coupable ôte le nom du personnage ; l'exagération monte la gravité racontée", () => {
    const toutes = Array.from({ length: 400 }, (_, i) => deformation(fait({ id: `d${i}`, witnesses: 1 }), "v", 3, 1));
    const coupable = toutes.find((d) => d.kind === "mauvais_coupable")!;
    expect(coupable.version).not.toContain("Ash");
    expect(coupable.relieAuPersonnage).toBe(false);
    const exageree = toutes.find((d) => d.kind === "exageree")!;
    expect(exageree.gravityRacontee).toBe("legendaire");
  });
});

describe("rumeursDuPorteur et renommée (§5)", () => {
  it("les rumeurs d'une ville, avec leur portée et leur version ; un acte sans témoin n'en fait pas", () => {
    const r = rumeursDuPorteur([fait(), fait({ id: "d2", kind: "vol", gravity: "mineur", witnesses: 0 })], {
      holderId: "bourg",
      population: 2000,
      sautsDepuis: () => 0,
      factionId: null,
      hour: 1048,
      seed: 1,
    });
    expect(r.map((x) => x.deedId)).toEqual(["d1"]);
    expect(r[0]!.portee).toBeGreaterThan(0.6);
  });

  it("la renommée en bandes : inconnu sans rumeur, connu ou mieux avec un meurtre répandu", () => {
    expect(bandeDeRenommee(renommee([]))).toBe("inconnu");
    const r = rumeursDuPorteur([fait()], { holderId: "bourg", population: 2000, sautsDepuis: () => 0, factionId: null, hour: 1048, seed: 1 });
    expect(["connu", "celebre", "legendaire"]).toContain(bandeDeRenommee(renommee(r)));
  });
});
