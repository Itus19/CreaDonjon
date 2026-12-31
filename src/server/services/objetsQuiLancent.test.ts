import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ reussir: vi.fn(), depenser: vi.fn() }));
vi.mock("@/src/server/services/characterActions", async (original) => ({ ...(await original<object>()), reussirLActivation: m.reussir, changeResourceUsage: m.depenser }));

import { payerLancerDObjet } from "./objetsQuiLancent";

const ctx = { entityId: "e", campaignId: "c", entityName: "Mira", sheet: { features: [], resources: [] } } as never;
const prepare = (epreuve?: object) =>
  ({ sort: { inventoryId: "o", itemLabel: "La baguette", lancer: { spell: "fireball", charges: [{ key: "charges", amount: { op: "num", value: 1 } }] } }, niveau: 3, amount: 1, testTropHaut: null, ...(epreuve ? { epreuve } : {}) }) as never;
const payer = (p: never) => payerLancerDObjet({} as never, { ctx, prepare: p, actorUserId: "u", locale: "fr" });

beforeEach(() => vi.clearAllMocks());

describe("activer un objet sans le savoir demandé (V5-51)", () => {
  const epreuve = { competence: "Arcanes", bonus: 1, dc: 14 };
  it("jet raté : la charge part, le sort non", async () => {
    m.reussir.mockResolvedValue(false);
    const r = await payer(prepare(epreuve));
    expect(r.part).toBe(false);
    expect(r.faits.at(-1)).toBe("La baguette ne répond pas : jet raté (Arcanes, DD 14).");
    expect(m.depenser).toHaveBeenCalledOnce();
  });
  it("jet réussi, ou savoir suffisant : le sort part", async () => {
    m.reussir.mockResolvedValue(true);
    expect((await payer(prepare(epreuve))).part).toBe(true);
    m.reussir.mockClear();
    expect((await payer(prepare())).part).toBe(true);
    expect(m.reussir).not.toHaveBeenCalled();
  });
});
