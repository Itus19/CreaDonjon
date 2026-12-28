import { describe, expect, it } from "vitest";
import { CLE_DEPART, cleTeleportHorsCombat, consommerDepart, departDisponible, poserDepart, teleportHorsCombatRecent } from "./departDeTeleportation";

/**
 * V4-197 (Foulée des fées) — « l'espace que vous venez de quitter » : la place de départ de la dernière
 * téléportation, notée sur le compte de tour de la ligne, lue par l'option qui suit, puis consommée.
 */
describe("la place de départ d'une téléportation", () => {
  it("posée, elle se lit au même round pour la règle qui l'a faite", () => {
    const once = poserDepart({}, { round: 3, regle: "sort-de-saut", depuis: { x: 4.5, y: 1.5 } });
    expect(Object.keys(once)).toEqual([CLE_DEPART]);
    expect(departDisponible(once, { round: 3, regles: ["sort-de-saut"] })).toEqual({ x: 4.5, y: 1.5 });
  });

  it("une autre règle, un round trop ancien, ou rien de posé : aucune place", () => {
    const once = poserDepart({}, { round: 3, regle: "sort-de-saut", depuis: { x: 0, y: 0 } });
    expect(departDisponible(once, { round: 3, regles: ["autre"] })).toBeNull();
    expect(departDisponible(once, { round: 5, regles: ["sort-de-saut"] })).toBeNull();
    expect(departDisponible({}, { round: 3, regles: ["sort-de-saut"] })).toBeNull();
  });

  it("le round suivant compte encore (une réaction pendant le tour d'un autre, l'option au tour d'après)", () => {
    const once = poserDepart({}, { round: 3, regle: "sort-de-saut", depuis: { x: 1, y: 2 } });
    expect(departDisponible(once, { round: 4, regles: ["sort-de-saut"] })).toEqual({ x: 1, y: 2 });
  });

  it("consommée, elle ne sert plus ; une nouvelle téléportation la remplace", () => {
    const once = consommerDepart(poserDepart({ autre: "x" }, { round: 3, regle: "sort-de-saut", depuis: { x: 1, y: 2 } }));
    expect(once.autre).toBe("x");
    expect(departDisponible(once, { round: 3, regles: ["sort-de-saut"] })).toBeNull();
    const encore = poserDepart(once, { round: 3, regle: "sort-de-saut", depuis: { x: 7, y: 8 } });
    expect(departDisponible(encore, { round: 3, regles: ["sort-de-saut"] })).toEqual({ x: 7, y: 8 });
  });

  it("une valeur illisible ne donne aucune place", () => {
    expect(departDisponible({ [CLE_DEPART]: "n'importe quoi" }, { round: 3, regles: ["sort-de-saut"] })).toBeNull();
  });
});

describe("la place de départ notée deux fois (l'annonce, puis le jeton posé)", () => {
  it("la même place au même round ne rouvre pas une place consommée", () => {
    const pris = consommerDepart(poserDepart({}, { round: 2, regle: "sort-de-saut", depuis: { x: 3, y: 3 } }));
    expect(departDisponible(poserDepart(pris, { round: 2, regle: "sort-de-saut", depuis: { x: 3, y: 3 } }), { round: 2, regles: ["sort-de-saut"] })).toBeNull();
  });
});

describe("hors combat : la téléportation notée dans l'état de jeu", () => {
  it("récente (dix minutes au plus) et pas encore suivie : sa clé ; trop ancienne, remise à zéro ou d'une autre règle : rien", () => {
    const res = { [cleTeleportHorsCombat("sort-de-saut")]: 1000 };
    expect(teleportHorsCombatRecent(res, { regles: ["sort-de-saut"], minute: 1004 })).toBe("teleport:sort-de-saut");
    expect(teleportHorsCombatRecent(res, { regles: ["sort-de-saut"], minute: 1011 })).toBeNull();
    expect(teleportHorsCombatRecent({ "teleport:sort-de-saut": 0 }, { regles: ["sort-de-saut"], minute: 1 })).toBeNull();
    expect(teleportHorsCombatRecent(res, { regles: ["autre"], minute: 1001 })).toBeNull();
  });
});
