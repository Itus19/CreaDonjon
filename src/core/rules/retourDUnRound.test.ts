import { describe, expect, it } from "vitest";
import { zRuntimeState, type RuntimeState } from "../schemas/runtimeState";
import { etatDuRoundRepris, sceneDuRoundRepris } from "./retourDUnRound";
import { emptyScene, type SceneState } from "./scene";

const etat = (x: Partial<RuntimeState>): RuntimeState =>
  zRuntimeState.parse({ hp: { current: 31, temp: 0 }, hit_dice: {}, exhaustion: 0, xp: 100, resources: {}, spell_slots_used: {}, conditions: [], death_saves: { success: 0, fail: 0 }, attuned: [], ...x });

describe("reprendre un round (V5-41)", () => {
  it("les points de vie et les états du round d'avant, la réserve d'après", () => {
    const avant = etat({ resources: { reserve: 4, rage: 1 } });
    const maintenant = etat({ hp: { current: 8, temp: 0 }, conditions: ["prone"], xp: 120, resources: { reserve: 13, rage: 2 } });
    expect(etatDuRoundRepris(avant, maintenant, "reserve")).toMatchObject({ hp: { current: 31 }, conditions: [], xp: 120, resources: { reserve: 13, rage: 1 } });
  });

  it("les places du round d'avant, l'heure de maintenant", () => {
    const base = emptyScene("lieu");
    const avant = { ...base, enVol: { gob: { metres: 6 } } } as SceneState;
    const maintenant = { ...base, time: { ...base.time, day: base.time.day + 1 }, auSol: [{ entityId: "pj", itemId: "i", label: "Épée", locationId: "lieu", room: null }] } as SceneState;
    const r = sceneDuRoundRepris(avant, maintenant);
    expect(r.enVol).toEqual({ gob: { metres: 6 } });
    expect(r.time).toEqual(maintenant.time);
    expect("auSol" in r).toBe(false);
  });
});
