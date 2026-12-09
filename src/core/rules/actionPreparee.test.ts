import { describe, expect, it } from "vitest";
import { SE_TENIR_PRET_FR } from "@/src/i18n/fr";
import { debutDuTour, lireSeTenirPret, pnjSeTientPret, poserPreparation, preparationDe, preparationDeclenchee, retirerPreparation, type Preparation } from "./actionPreparee";

const SORTS = [
  { key: "magic-missile", label: "Projectile magique" },
  { key: "ensnaring-strike", label: "Frappe piégeuse" },
  { key: "fire-bolt", label: "Trait de feu" },
];
const lire = (t: string) => lireSeTenirPret(t, SE_TENIR_PRET_FR, SORTS);

describe("lireSeTenirPret (V4-67)", () => {
  it("« je me tiens prêt à frapper le premier qui entre » : une attaque, sur l'approche", () => {
    expect(lire("Je me tiens prêt à frapper le premier qui entre.")).toEqual({ action: "attaque", declencheur: "approche", declencheurDit: true });
  });

  it("un sort nommé, déclenché par une attaque", () => {
    expect(lire("je me tiens prête à lancer projectile magique s'il m'attaque")).toEqual({ action: "sort", declencheur: "attaque", declencheurDit: true, sortKey: "magic-missile" });
  });

  it("« lance un sort » l'emporte sur « sort » ; un recul préparé", () => {
    expect(lire("je me tiens prêt à reculer s'il lance un sort")).toEqual({ action: "recul", declencheur: "sort", declencheurDit: true });
  });

  it("le nom du sort ne se lit pas comme un déclencheur (« Frappe piégeuse » n'est pas « s'il frappe »)", () => {
    expect(lire("je me tiens prêt à lancer frappe piégeuse sur celui qui s'enfuit")).toMatchObject({ action: "sort", declencheur: "sortie", sortKey: "ensnaring-strike" });
  });

  it("« lancer » sans sort connu : une arme lancée, une attaque", () => {
    expect(lire("je me tiens prêt à lancer ma dague sur le premier qui franchit la porte")).toEqual({ action: "attaque", declencheur: "sortie", declencheurDit: true });
  });

  it("le déclencheur peut venir avant l'action ; « j'attends qu'il approche »", () => {
    expect(lire("j'attends qu'il approche pour le frapper")).toEqual({ action: "attaque", declencheur: "approche", declencheurDit: true });
  });

  it("sans déclencheur dit : l'approche par défaut, et on le sait", () => {
    expect(lire("je me tiens prêt à frapper")).toEqual({ action: "attaque", declencheur: "approche", declencheurDit: false });
  });

  it("ni une hypothèse, ni une autre phrase", () => {
    expect(lire("si je me tiens prêt, il viendra")).toBeNull();
    expect(lire("j'attaque le bandit")).toBeNull();
    expect(lire("j'attends")).toBeNull();
  });
});

const prep = (p: Partial<Preparation> = {}): Preparation => ({ combatId: "c", participantId: "pj", declencheur: "approche", action: "attaque", round: 1, ...p });
const libre = { reactionLibre: true, peutAgir: true, aPortee: true };

describe("preparationDeclenchee (V4-67)", () => {
  it("le bon déclencheur, venu d'un ennemi, réaction libre, à portée : elle part", () => {
    expect(preparationDeclenchee(prep(), { kind: "approche", auteurId: "bandit", ennemi: true }, libre)).toBe(true);
  });

  it("un autre déclencheur, un allié, ou lui-même : rien", () => {
    expect(preparationDeclenchee(prep(), { kind: "attaque", auteurId: "bandit", ennemi: true }, libre)).toBe(false);
    expect(preparationDeclenchee(prep(), { kind: "approche", auteurId: "ami", ennemi: false }, libre)).toBe(false);
    expect(preparationDeclenchee(prep(), { kind: "approche", auteurId: "pj", ennemi: true }, libre)).toBe(false);
  });

  it("réaction dépensée, neutralisé, ou hors de portée : elle attend", () => {
    const evt = { kind: "approche" as const, auteurId: "bandit", ennemi: true };
    expect(preparationDeclenchee(prep(), evt, { ...libre, reactionLibre: false })).toBe(false);
    expect(preparationDeclenchee(prep(), evt, { ...libre, peutAgir: false })).toBe(false);
    expect(preparationDeclenchee(prep(), evt, { ...libre, aPortee: false })).toBe(false);
  });
});

describe("la vie d'une préparation (V4-67)", () => {
  it("une seule par participant : la nouvelle remplace ; un autre combat est oublié", () => {
    const avant = [prep({ round: 1 }), prep({ participantId: "garde" }), prep({ combatId: "ancien", participantId: "x" })];
    const apres = poserPreparation(avant, prep({ round: 2, action: "recul" }));
    expect(apres).toHaveLength(2);
    expect(preparationDe(apres, "c", "pj")).toMatchObject({ round: 2, action: "recul" });
    expect(preparationDe(apres, "ancien", "x")).toBeNull();
  });

  it("perdue au début du tour suivant de celui qui la tient, gardée pour les autres", () => {
    const { gardees, perdue } = debutDuTour([prep(), prep({ participantId: "garde" })], "pj");
    expect(perdue?.participantId).toBe("pj");
    expect(gardees.map((p) => p.participantId)).toEqual(["garde"]);
    expect(debutDuTour(gardees, "pj").perdue).toBeNull();
    expect(retirerPreparation(gardees, "garde")).toEqual([]);
  });
});

describe("pnjSeTientPret (V4-67, symétrie)", () => {
  const garde = { but: "defendre", pvPleins: true, auContactDUnEnnemi: false, contactSeulement: true, peutAgir: true };
  it("le garde indemne, loin du contact, qui ne frappe qu'au corps à corps, tient sa place", () => {
    expect(pnjSeTientPret(garde)).toBe(true);
  });
  it("blessé, au contact, un tireur, ou un autre but : il ne guette pas", () => {
    expect(pnjSeTientPret({ ...garde, pvPleins: false })).toBe(false);
    expect(pnjSeTientPret({ ...garde, auContactDUnEnnemi: true })).toBe(false);
    expect(pnjSeTientPret({ ...garde, contactSeulement: false })).toBe(false);
    expect(pnjSeTientPret({ ...garde, but: "vaincre" })).toBe(false);
  });
});

describe("la préparation à la table, dans turn_usage.once (V4-67)", () => {
  it("posée, lue tant que son tour est le dernier des siens, perdue ensuite", async () => {
    const { poserPret, pretOuvert, retirerPret } = await import("./actionPreparee");
    const once = poserPret({ "opportunite:x": "2:1", "pret:sort:sort": "1:0" }, "approche", "attaque", "2:0");
    expect(once).toEqual({ "opportunite:x": "2:1", "pret:approche:attaque": "2:0" });
    expect(pretOuvert(once, "2:0")).toEqual({ declencheur: "approche", action: "attaque" });
    expect(pretOuvert(once, "3:0")).toBeNull();
    expect(retirerPret(once)).toEqual({ "opportunite:x": "2:1" });
  });
});
