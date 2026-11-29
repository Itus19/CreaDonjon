import { describe, expect, it } from "vitest";
import { emptyScene, zSceneState, type SceneState } from "./scene";
import { minutesJusquAuLendemain, phraseDuDefunt, sceneDeReleve } from "./releve";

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
    expect(releve.releve).toBe(true);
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
