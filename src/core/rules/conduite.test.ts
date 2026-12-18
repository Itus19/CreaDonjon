import { describe, expect, it } from "vitest";
import { conduiteDuTour, faitDeConduite, ordreDansLaPhrase, zConductBrick, type ConductBrick } from "./conduite";
import { erreurDePlages, tirerSurTable } from "./tableTiree";

/** Un dé truqué : chaque appel rend la face suivante de la liste. */
function des(...faces: number[]) {
  let i = 0;
  return { nextInt: (max: number) => Math.min(max - 1, (faces[i++] ?? 1) - 1) };
}

/** Confusion (SRD 5.2.1) : le comportement de chaque tour, au d10. */
const CONFUSION: ConductBrick = {
  table: {
    die: 10,
    entries: [
      { from: 1, to: 1, order: "wander" },
      { from: 2, to: 6, order: "halt" },
      { from: 7, to: 8, order: "attack_random" },
      { from: 9, to: 10, order: "free" },
    ],
  },
};

describe("V4-114 (G4) — la table tirée", () => {
  it("vérifie que chaque face du dé a une seule entrée", () => {
    expect(erreurDePlages(10, CONFUSION.table!.entries)).toBeNull();
    expect(erreurDePlages(10, [{ from: 1, to: 6 }, { from: 8, to: 10 }])).toMatch(/face 7/);
    expect(erreurDePlages(10, [{ from: 1, to: 6 }, { from: 6, to: 10 }])).toMatch(/plusieurs/);
    expect(erreurDePlages(8, [{ from: 1, to: 9 }])).toMatch(/sort du d8/);
  });

  it("rend l'entrée de la face lancée", () => {
    expect(tirerSurTable(10, CONFUSION.table!.entries, des(4))).toEqual({ roll: 4, entree: { from: 2, to: 6, order: "halt" } });
    expect(tirerSurTable(10, CONFUSION.table!.entries, des(10)).entree?.order).toBe("free");
  });

  it("refuse une table de conduite mal formée", () => {
    expect(zConductBrick.safeParse(CONFUSION).success).toBe(true);
    expect(zConductBrick.safeParse({ table: { die: 10, entries: [{ from: 1, to: 5, order: "halt" }] } }).success).toBe(false);
    expect(zConductBrick.safeParse({ order: "dance" }).success).toBe(false);
  });
});

describe("V4-114 (C18) — la conduite imposée", () => {
  it("Injonction : l'ordre fixé se joue tel quel, sans dé", () => {
    const r = conduiteDuTour({ order: "flee" }, des(), { aPortee: [] });
    expect(r).toEqual({ order: "flee", roll: null, die: null, geste: { kind: "flee" } });
  });

  it("Confusion 1 : il marche dans une direction tirée au d4, sans agir", () => {
    const r = conduiteDuTour(CONFUSION, des(1, 3), { aPortee: ["a"] });
    expect(r.roll).toBe(1);
    expect(r.geste).toEqual({ kind: "wander", direction: "south" });
  });

  it("Confusion 2-6 : il ne bouge pas et ne fait rien", () => {
    expect(conduiteDuTour(CONFUSION, des(5), { aPortee: ["a"] }).geste).toEqual({ kind: "halt" });
  });

  it("Confusion 7-8 : une attaque au contact contre une créature tirée au hasard, alliée comprise", () => {
    const r = conduiteDuTour(CONFUSION, des(7, 2), { aPortee: ["pj", "allie"] });
    expect(r.geste).toEqual({ kind: "attack_random", targetId: "allie" });
    expect(conduiteDuTour(CONFUSION, des(8), { aPortee: [] }).geste).toEqual({ kind: "attack_random", targetId: null });
  });

  it("Confusion 9-10 : il agit à sa guise", () => {
    expect(conduiteDuTour(CONFUSION, des(9), { aPortee: [] }).geste).toEqual({ kind: "free" });
  });
});

describe("V4-114 — l'ordre nommé dans la phrase", () => {
  const injonction = ["approach", "drop", "flee", "grovel", "halt"] as const;
  it("lit les cinq ordres d'Injonction", () => {
    expect(ordreDansLaPhrase("J'ordonne au garde : « Fuis ! »", injonction)).toBe("flee");
    expect(ordreDansLaPhrase("je lui crie d'approcher", injonction)).toBe("approach");
    expect(ordreDansLaPhrase("Lâche ton arme !", injonction)).toBe("drop");
    expect(ordreDansLaPhrase("À genoux, chien !", injonction)).toBe("grovel");
    expect(ordreDansLaPhrase("Halte !", injonction)).toBe("halt");
  });

  it("Suggestion : « arrête de te battre » n'est pas « halte »", () => {
    expect(ordreDansLaPhrase("je lui suggère d'arrêter de se battre et de partir", ["no_attack", "flee", "halt"])).toBe("no_attack");
    expect(ordreDansLaPhrase("arrête-toi", ["no_attack", "flee", "halt"])).toBe("halt");
  });

  it("ne rend qu'un ordre offert, sinon rien", () => {
    expect(ordreDansLaPhrase("fuis !", ["halt"])).toBeNull();
    expect(ordreDansLaPhrase("je lance Injonction", injonction)).toBeNull();
  });
});

describe("V4-114 — la phrase du moteur", () => {
  it("dit l'ordre suivi, et le dé de la table", () => {
    expect(faitDeConduite({ nom: "Le garde", sourceNom: "Mira", conduite: { order: "flee", roll: null, die: null, geste: { kind: "flee" } } })).toBe(
      "Le garde obéit à l'ordre « Fuis » de Mira et passe son tour à s'éloigner."
    );
    expect(faitDeConduite({ nom: "Le garde", sourceNom: "Mira", libelle: "Confusion", conduite: { order: "halt", roll: 4, die: 10, geste: { kind: "halt" } } })).toBe(
      "Le garde, sous Confusion (d10 : 4), ne bouge pas et ne fait rien de son tour."
    );
    expect(
      faitDeConduite({ nom: "Le garde", sourceNom: "Mira", libelle: "Confusion", cibleNom: "Brug", conduite: { order: "attack_random", roll: 7, die: 10, geste: { kind: "attack_random", targetId: "b" } } })
    ).toBe("Le garde, sous Confusion (d10 : 7), frappe au hasard la créature à son contact : Brug.");
  });
});

describe("pointDErrance — V4-114, Confusion 1 : toute sa vitesse dans une direction tirée", () => {
  it("le nord monte vers le haut du plan (y décroît), l'est va vers la droite", async () => {
    const { pointDErrance } = await import("./conduite");
    expect(pointDErrance({ x: 5, y: 5 }, "north", 9)).toEqual({ x: 5, y: -4 });
    expect(pointDErrance({ x: 5, y: 5 }, "east", 9)).toEqual({ x: 14, y: 5 });
    expect(pointDErrance({ x: 5, y: 5 }, "south", 3)).toEqual({ x: 5, y: 8 });
    expect(pointDErrance({ x: 5, y: 5 }, "west", 3)).toEqual({ x: 2, y: 5 });
  });
});

describe("V4-114 — « Sers » (Domination) : il se bat pour le camp de sa source", () => {
  it("l'ordre fixé donne le geste « serve »", async () => {
    const { conduiteDuTour, faitDeConduite } = await import("./conduite");
    const c = conduiteDuTour({ order: "serve" }, { nextInt: () => 0 }, { aPortee: [] });
    expect(c.geste).toEqual({ kind: "serve" });
    expect(faitDeConduite({ nom: "Le garde", sourceNom: "Mira", conduite: c, libelle: "Domination" })).toBe("Le garde, sous l'emprise de Mira (Domination), se bat pour son camp.");
  });
});

describe("V4-95 : la fureur du berserker", () => {
  it("tire la proie parmi les plus proches à égalité, et dit si elle est au contact", () => {
    const c = conduiteDuTour({ order: "berserk" }, { nextInt: () => 1 }, { aPortee: ["b"], plusProches: ["a", "b"] });
    expect(c.geste).toEqual({ kind: "berserk", targetId: "b", auContact: true });
    expect(faitDeConduite({ nom: "Brunhild", sourceNom: "Brunhild", conduite: c, libelle: "Fureur du berserker", cibleNom: "le loup" })).toContain("frappe le loup");
  });

  it("une proie loin : le tour se passe à foncer sur elle", () => {
    const c = conduiteDuTour({ order: "berserk" }, { nextInt: () => 0 }, { aPortee: [], plusProches: ["a"] });
    expect(c.geste).toEqual({ kind: "berserk", targetId: "a", auContact: false });
    expect(faitDeConduite({ nom: "Brunhild", sourceNom: "Brunhild", conduite: c, cibleNom: "le loup" })).toContain("fonce sur le loup");
  });
});
