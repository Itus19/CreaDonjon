import { describe, expect, it } from "vitest";
import { accueillir, fonder } from "./compagnie";
import { emptyScene, zSceneState, type SceneState } from "./scene";
import { compagnonsPossibles, sceneDuCompagnon, minutesJusquAuLendemain, phraseDuDefunt, sceneDeReleve } from "./releve";

function sceneDeMort(): SceneState {
  return {
    ...emptyScene("lieu-halte", { day: 4, hour: 22, minute: 30 }),
    present: [{ entityId: "pnj-1", zone: "near" }],
    sketches: [{ id: "esq-1", name: "Un passant", locationId: "lieu-halte" } as unknown as SceneState["sketches"][number]],
    activeCombatId: "combat-1",
    recentEvents: ["ev-1"],
    budgets: { "pj-1": { action: false, bonus: true, reaction: true, movement: 0 } as unknown as SceneState["budgets"][string] },
    tabs: [{ locationId: "lieu-halte", label: "Une chope", priceCp: 4, creditor: "Mabelle" }],
    room: { locationId: "lieu-halte", name: "La salle", description: "", anchored: true },
    deferredDiscoveries: [{ id: "vol-1" } as unknown as NonNullable<SceneState["deferredDiscoveries"]>[number]],
  };
}

describe("sceneDeReleve (ADR 0130)", () => {
  it("vide ce qui appartenait au défunt et garde le lieu et l'heure", () => {
    const releve = sceneDeReleve(sceneDeMort());
    expect(releve.locationId).toBe("lieu-halte");
    expect(releve.time).toEqual({ day: 4, hour: 22, minute: 30 });
    expect(releve.present).toEqual([]);
    expect(releve.sketches).toEqual([]);
    expect(releve.activeCombatId).toBeNull();
    expect(releve.recentEvents).toEqual([]);
    expect(releve.budgets).toEqual({});
    expect(releve.tabs).toBeUndefined();
    expect(releve.room).toBeNull();
    expect(releve.combatMinds).toBeUndefined();
    expect(releve.deferredDiscoveries).toBeUndefined();
    expect(releve.releve).toBe(true);
  });

  it("2c : un héritage garde l'ardoise et dit qui hérite de qui", () => {
    const releve = sceneDeReleve(sceneDeMort(), { defuntId: "pj-1", lien: "enfant" });
    expect(releve.tabs).toHaveLength(1);
    expect(releve.heritage).toEqual({ defuntId: "pj-1", lien: "enfant" });
  });

  it("reste une scène valide", () => {
    expect(zSceneState.safeParse(sceneDeReleve(sceneDeMort())).success).toBe(true);
  });
});

describe("minutesJusquAuLendemain", () => {
  it("compte jusqu'au lendemain, à l'heure dite", () => {
    expect(minutesJusquAuLendemain({ day: 4, hour: 22, minute: 30 }, 8)).toBe(90 + 8 * 60);
    expect(minutesJusquAuLendemain({ day: 4, hour: 6, minute: 0 }, 8)).toBe(18 * 60 + 8 * 60);
  });
});

describe("phraseDuDefunt", () => {
  it("dit le jour et le lieu, en tournure épicène", () => {
    expect(phraseDuDefunt({ jour: 4, lieu: "La Halte" })).toBe("A trouvé la mort le jour 4, à La Halte.");
  });

  it("se passe de ce qu'on ne sait pas", () => {
    expect(phraseDuDefunt({ jour: null, lieu: null })).toBe("A trouvé la mort.");
    expect(phraseDuDefunt({ jour: 2, lieu: null })).toBe("A trouvé la mort le jour 2.");
  });
});

describe("compagnonsPossibles (ADR 0130, 2b)", () => {
  const base = { pjId: "pj", presents: ["ami", "neutre", "ennemi", "mort", "pj", "garde"], morts: new Set(["mort"]) };

  it("un présent vivant, ami du défunt ou qui le défendait au combat", () => {
    const attitudes = new Map<string, Record<string, number>>([
      ["ami", { friendship_hostility: 55 }],
      ["neutre", { friendship_hostility: 10 }],
      ["ennemi", { friendship_hostility: -70 }],
      ["mort", { friendship_hostility: 90 }],
    ]);
    const esprits = { garde: { but: "defendre" as const, protege: "pj" } };
    expect(compagnonsPossibles({ ...base, attitudes, esprits })).toEqual(["ami", "garde"]);
  });

  it("défendre quelqu'un d'autre ne fait pas un compagnon ; le seuil est 40", () => {
    const attitudes = new Map([["neutre", { friendship_hostility: 40 }]]);
    const esprits = { garde: { but: "defendre" as const, protege: "autre" } };
    expect(compagnonsPossibles({ ...base, attitudes, esprits })).toEqual(["neutre"]);
  });
});

describe("sceneDuCompagnon (2b)", () => {
  it("garde le lieu, l'heure et les autres présents ; le compagnon n'est plus un présent ; pas d'ouverture", () => {
    const s = sceneDuCompagnon({ ...sceneDeMort(), sketches: [], present: [{ entityId: "ami", zone: "near" }, { entityId: "pnj-1", zone: "near" }] }, "ami");
    expect(s.present.map((p) => p.entityId)).toEqual(["pnj-1"]);
    expect(s.time).toEqual({ day: 4, hour: 22, minute: 30 });
    expect(s.activeCombatId).toBeNull();
    expect(s.tabs).toBeUndefined();
    expect(s.releve).toBeUndefined();
    expect(s.deferredDiscoveries).toBeUndefined();
    expect(zSceneState.safeParse(s).success).toBe(true);
  });
});

describe("V4-354 — la compagnie après la mort", () => {
  const c = accueillir(accueillir(fonder({ nom: "Les Cent Pas", jour: 1, heure: 24 }), { entityId: "mira", nom: "Mira", rang: 0, jour: 1, amitie: 0 }), { entityId: "orla", nom: "Orla", rang: 0, jour: 1, amitie: 0 });
  const avecElle = { ...emptyScene("lieu"), compagnies: { pj: c } };
  it("un membre qui reprend la mène ; une autre personne ne l'hérite pas", () => {
    expect(sceneDuCompagnon(avecElle, "mira", "pj").compagnies).toMatchObject({ mira: { nom: "Les Cent Pas", mene: null, membres: [{ entityId: "orla" }] } });
    expect(sceneDeReleve(avecElle).compagnies).toBeUndefined();
  });
});
