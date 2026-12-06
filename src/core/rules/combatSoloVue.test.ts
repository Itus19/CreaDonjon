import { describe, expect, it } from "vitest";
import { avantLePj, carteDInitiative, distanceEnMetres, economieEnPastilles, initiativeDuPjLancee, vueDuCombatSolo } from "./combatSoloVue";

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

describe("V3.2-68 — rangs cachés tant que le personnage n'a pas lancé", () => {
  const lignes = [
    ligne({ id: "m", label: "Mabelle", entityId: "mabelle", initiative: 18, displayOrder: 2000 }),
    ligne({ id: "pj", label: "Bram", entityId: "bram", initiative: null, isAlly: true, displayOrder: 1000 }),
    ligne({ id: "g", label: "Garde", entityId: "garde", initiative: 4, displayOrder: 3000 }),
  ];

  it("sans initiative du personnage : l'ordre d'entrée, personne ne joue", () => {
    const vue = vueDuCombatSolo(lignes, { turnIndex: 0, pcEntityId: "bram", zones: new Map() });
    expect(vue.map((p) => p.label)).toEqual(["Bram", "Mabelle", "Garde"]);
    expect(vue.every((p) => !p.enCours)).toBe(true);
    expect(initiativeDuPjLancee(lignes, "bram")).toBe(false);
    expect(initiativeDuPjLancee(lignes.map((l) => (l.id === "pj" ? { ...l, initiative: 12 } : l)), "bram")).toBe(true);
  });
});

describe("carteDInitiative — V3.2-68", () => {
  it("l'ordre complet une fois lancé, sans les cachés, camps vus du personnage", () => {
    const carte = carteDInitiative(
      [
        ligne({ id: "pj", label: "Bram", entityId: "bram", initiative: 12, isAlly: true }),
        ligne({ id: "m", label: "Mabelle", entityId: "mabelle", initiative: 18 }),
        ligne({ id: "c", label: "Assassin", initiative: 25, hidden: true }),
        ligne({ id: "a", label: "Ami", entityId: "ami", initiative: 3, isAlly: true }),
      ],
      "bram"
    );
    expect(carte).toEqual([
      { label: "Mabelle", initiative: 18, soi: false, camp: "adverse" },
      { label: "Bram", initiative: 12, soi: true, camp: "allie" },
      { label: "Ami", initiative: 3, soi: false, camp: "allie" },
    ]);
  });
});

describe("avantLePj — V3.2-68", () => {
  it("ceux qui jouent avant le personnage au premier round", () => {
    const lignes = [
      ligne({ id: "pj", entityId: "bram", initiative: 12 }),
      ligne({ id: "m", entityId: "mabelle", initiative: 18 }),
      ligne({ id: "g", entityId: "garde", initiative: 4 }),
    ];
    expect(avantLePj(lignes, "bram").map((l) => l.id)).toEqual(["m"]);
    expect(avantLePj(lignes, "personne")).toEqual([]);
  });
});

describe("economieEnPastilles — V3.2-68", () => {
  it("action, bonus, réaction, déplacement en mètres ; épuisé marqué", () => {
    expect(economieEnPastilles({ action: 0, bonus: 1, reaction: 1, movement: 4.5, free: 1 })).toEqual([
      { libelle: "Action", epuisee: true },
      { libelle: "Action bonus", epuisee: false },
      { libelle: "Réaction", epuisee: false },
      { libelle: "Déplacement 4,5 m", epuisee: false },
    ]);
    expect(economieEnPastilles(null).map((p) => p.libelle)).toEqual(["Action", "Action bonus", "Réaction"]);
  });
});
