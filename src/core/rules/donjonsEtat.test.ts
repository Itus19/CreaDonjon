import { describe, expect, it } from "vitest";
import { apresUnCombat, CHOSES_LAISSEES_MAX, ecartsDe, garderLEcart, niveauIci, noterLaRencontre, noterLaSalle, noterLEntree, rencontresDe, reprendreLaChose, sallesVisitees, zDonjons, type Donjons, type Ecart } from "./donjonsEtat";

/** V4-356 — ce que la partie garde d'un lieu d'aventure : l'entrée, et ce qu'on y a changé. */

const LIEU = "lieu:epidemic:800:v-1";
const porte: Ecart = { kind: "door", link: ["n2-s0", "n2-s1"], how: "opened", day: 4 };
const chose = (id: string): Ecart => ({ kind: "left", room: "n2-s1", id, label: "Une torche", qty: 1, day: 5 });

describe("les écarts d'un niveau", () => {
  it("entrer ne garde que le jour, et n'efface rien", () => {
    const d = garderLEcart(noterLEntree(undefined, LIEU, 2, 3), LIEU, 2, porte)!;
    expect(noterLEntree(d, LIEU, 2, 9)).toEqual({ [LIEU]: { 2: { seen: 9, changes: [porte] } } });
    expect(ecartsDe(d, LIEU, 1)).toEqual([]);
    expect(ecartsDe(undefined, LIEU, 1)).toEqual([]);
  });
  it("un même changement ne se garde qu'une fois, le dernier l'emporte ; rien n'est modifié sur place", () => {
    const un = garderLEcart(undefined, LIEU, 2, porte)!;
    const deux = garderLEcart(un, LIEU, 2, { ...porte, how: "forced", day: 6 } as Ecart)!;
    expect(ecartsDe(deux, LIEU, 2)).toEqual([{ ...porte, how: "forced", day: 6 }]);
    expect(ecartsDe(un, LIEU, 2)).toEqual([porte]);
    expect(deux[LIEU]![2]!.seen).toBe(6);
  });
  it("les choses laissées sont bornées, et se reprennent", () => {
    let d: Donjons = {};
    for (let k = 0; k < CHOSES_LAISSEES_MAX; k++) d = garderLEcart(d, LIEU, 1, chose(`c${k}`))!;
    expect(garderLEcart(d, LIEU, 1, chose("de-trop"))).toBeNull();
    expect(garderLEcart(d, LIEU, 1, { ...chose("c0"), qty: 3 } as Ecart)).not.toBeNull();
    expect(garderLEcart(d, LIEU, 1, porte)).not.toBeNull();
    expect(ecartsDe(reprendreLaChose(d, LIEU, 1, "c3"), LIEU, 1)).toHaveLength(CHOSES_LAISSEES_MAX - 1);
    expect(reprendreLaChose(d, "lieu:autre", 1, "c3")).toBe(d);
  });
  it("se relisent tels quels, et refusent ce qui n'est pas prévu", () => {
    const d = garderLEcart(garderLEcart(undefined, LIEU, 2, porte)!, LIEU, 2, chose("c1"))!;
    expect(zDonjons.parse(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(zDonjons.safeParse({ [LIEU]: { 0: { seen: 1, changes: [] } } }).success).toBe(false);
    expect(zDonjons.safeParse({ [LIEU]: { 1: { seen: 1, changes: [{ kind: "burned", room: "n1-s1", day: 1 }] } } }).success).toBe(false);
  });
});

describe("le niveau du personnage à sa première entrée (V4-357)", () => {
  it("se garde une fois pour toutes, et passe les changements", () => {
    const d = garderLEcart(noterLEntree(noterLEntree(undefined, LIEU, 2, 3, 4), LIEU, 2, 9, 7), LIEU, 2, porte)!;
    expect(d[LIEU]![2]).toEqual({ seen: 9, level: 4, changes: [porte] });
    expect(zDonjons.parse(d)).toEqual(d);
  });
});

describe("ce qu'on a vu et rencontré (V4-359)", () => {
  const met = noterLaRencontre(noterLaSalle(noterLaSalle(undefined, LIEU, 1, "n1-s0"), LIEU, 1, "n1-s0"), LIEU, 1, "n1-g0", { room: "n1-s1", creatures: ["a", "b"], truce: true });
  const combat = (morts: string[], gagne: boolean, presents = ["a", "b"]) => apresUnCombat(met, LIEU, 1, { morts: new Set(morts), presents: new Set(presents), gagne, jour: 7 });

  it("une salle ne se note qu'une fois, et revenir au niveau n'oublie rien", () => {
    expect([...sallesVisitees(met, LIEU, 1)]).toEqual(["n1-s0"]);
    expect(rencontresDe(noterLEntree(met, LIEU, 1, 30), LIEU, 1)).toEqual(rencontresDe(met, LIEU, 1));
    expect(zDonjons.parse(met)).toEqual(met);
  });
  it("tous morts, le groupe n'est plus là ; des survivants vaincus ont fui, et la trêve est rompue", () => {
    expect(rencontresDe(combat(["a", "b"], true), LIEU, 1)).toEqual({});
    expect(ecartsDe(combat(["a", "b"], true), LIEU, 1)).toEqual([{ kind: "occupant", room: "n1-s1", how: "killed", day: 7 }]);
    expect(rencontresDe(combat(["a"], true), LIEU, 1)).toEqual({ "n1-g0": { room: "n1-s1", creatures: ["b"] } });
    expect(ecartsDe(combat(["a"], true), LIEU, 1)).toEqual([{ kind: "alerted", room: "n1-s1", day: 7 }]);
    expect(ecartsDe(combat([], false), LIEU, 1)).toEqual([]);
  });
  it("un combat contre d'autres ne change rien", () => {
    expect(combat(["z"], true, ["z"])).toBe(met);
  });
  it("le niveau ne vaut que là où est la scène", () => {
    const niveau = { locationId: "p", lieuId: LIEU, rang: 2 };
    expect(niveauIci({ locationId: "p", niveau })).toBe(niveau);
    expect(niveauIci({ locationId: "auberge", niveau })).toBeNull();
    expect(niveauIci({ locationId: "p" })).toBeNull();
  });
});
