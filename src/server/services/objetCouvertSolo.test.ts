import { beforeEach, describe, expect, it, vi } from "vitest";

/** V4-195 — en solo, l'objet de la Lumière tenu en main, recouvert puis découvert. */
vi.mock("server-only", () => ({}));
const ecrit = vi.fn();
vi.mock("@/src/server/repos/activeEffects", () => ({ updateFeatureEffect: async (_s: unknown, id: string, patch: unknown) => ecrit(id, patch) }));
vi.mock("@/src/server/services/interactionSolo", () => ({ interagirEnSolo: async () => ({ geste: { budget: {}, over: false, neuf: false, lu: {} }, payee: "gratuite", qui: "Ilda" }) }));

const { lumiereDeSortSolo } = await import("./objetCouvertSolo");

const lumiere = (modifiers: { target: string; op: "max"; value: number }[]) => ({
  instanceId: "eff-1", effectId: "light", activationId: "spell:light", label: "Lumière", bearer: "pj", source: "pj", conditions: [], modifiers,
  concentration: false, endsOn: [], remainingRounds: 600, untilTurnEnd: null, untilRest: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: null, ruleKey: "light",
});
const allumee = lumiere([{ target: "light.bright", op: "max", value: 6 }, { target: "light.dim", op: "max", value: 6 }]);
const ctx = (e: ReturnType<typeof lumiere>) => ({ entityId: "pj", entityName: "Ilda", activeEffects: [e] }) as never;

beforeEach(() => ecrit.mockReset());

describe("V4-195 — la Lumière tenue, recouverte en solo", () => {
  it("« je couvre la pierre de ma cape » : la lumière est bloquée (plus de light.*)", async () => {
    const r = await lumiereDeSortSolo({} as never, { ctx: ctx(allumee), campaignId: "c", text: "Je couvre la pierre de ma cape", enCombat: false });
    expect(r?.fait).toContain("sa lumière est bloquée");
    expect(ecrit).toHaveBeenCalledWith("eff-1", { modifiers: [] });
  });
  it("« je découvre la pierre » : ses 6 m reviennent ; une phrase sans objet nommé ne fait rien", async () => {
    const r = await lumiereDeSortSolo({} as never, { ctx: ctx(lumiere([])), campaignId: "c", text: "je découvre la pierre", enCombat: true });
    expect(r?.fait).toContain("la lumière revient");
    expect(JSON.stringify(ecrit.mock.calls[0]?.[1])).toContain("light.bright");
    expect(await lumiereDeSortSolo({} as never, { ctx: ctx(allumee), campaignId: "c", text: "je me couvre derrière le mur", enCombat: false })).toBeNull();
  });
});
