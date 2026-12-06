import { describe, expect, it } from "vitest";
import { distanceEnMetres, vueDuCombatSolo } from "./combatSoloVue";

const ligne = (o: Partial<Parameters<typeof vueDuCombatSolo>[0][number]> & { id: string }) => ({
  label: o.id,
  entityId: null,
  initiative: null,
  displayOrder: 1000,
  hpCurrent: 10,
  hpMax: 10,
  conditions: [],
  isAlly: false,
  hidden: false,
  pos: null,
  ...o,
});

describe("distanceEnMetres — V3.2-67 (ADR 0077)", () => {
  it("au demi-mètre, sinon la zone en mètres", () => {
    expect(distanceEnMetres({ x: 0, y: 0 }, { x: 3, y: 4 }, null)).toBe("à 5 m");
    expect(distanceEnMetres({ x: 0, y: 0 }, { x: 1, y: 1.1 }, null)).toBe("à 1,5 m");
    expect(distanceEnMetres(null, null, "engaged")).toBe("au contact (1,5 m ou moins)");
    expect(distanceEnMetres(null, null, "near")).toBe("à portée (9 m ou moins)");
    expect(distanceEnMetres(null, null, "far")).toBe("au loin (plus de 9 m)");
    expect(distanceEnMetres(null, null, null)).toBeNull();
  });
});

describe("vueDuCombatSolo — V3.2-67", () => {
  const lignes = [
    ligne({ id: "pj", label: "Bram", entityId: "bram", initiative: 15, isAlly: true, hpCurrent: 4, hpMax: 12 }),
    ligne({ id: "m", label: "Mabelle", entityId: "mabelle", initiative: 18, hpCurrent: 2, hpMax: 10, conditions: ["prone", "invisible"] }),
    ligne({ id: "cache", label: "Assassin", initiative: 20, hidden: true }),
  ];

  it("ordre d'initiative, tour courant, blessure en mot ; ni PV ni créature cachée", () => {
    const vue = vueDuCombatSolo(lignes, { turnIndex: 1, pcEntityId: "bram", zones: new Map([["mabelle", "engaged"]]) });
    expect(vue.map((p) => p.label)).toEqual(["Mabelle", "Bram"]);
    expect(vue[0]).toMatchObject({ camp: "adverse", blessure: "bloodied", conditions: ["À terre"], distance: "au contact (1,5 m ou moins)", enCours: true, soi: false });
    expect(vue[1]).toMatchObject({ camp: "allie", soi: true, distance: null, enCours: false });
    expect(JSON.stringify(vue)).not.toMatch(/hp|Assassin|12/);
  });

  it("un PNJ qui ouvre le combat contre le personnage reste en face, même marqué allié de l'agresseur", () => {
    const vue = vueDuCombatSolo(
      [ligne({ id: "pj", entityId: "bram", isAlly: false }), ligne({ id: "m", entityId: "mabelle", isAlly: true }), ligne({ id: "g", entityId: "garde", isAlly: false })],
      { turnIndex: 0, pcEntityId: "bram", zones: new Map() }
    );
    expect(Object.fromEntries(vue.map((p) => [p.id, p.camp]))).toEqual({ pj: "allie", m: "adverse", g: "allie" });
  });
});
