import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

const items: unknown[] = [];
const applyTrade = vi.fn(async (..._a: unknown[]) => ({ ok: true }));
vi.mock("@/src/server/services/inventoryActions", () => ({ applyTrade: (...a: unknown[]) => applyTrade(...a), readInventorySnapshot: async () => ({ items }) }));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => ({}) }));
vi.mock("@/src/server/services/runtimeState", () => ({}));
vi.mock("@/src/server/services/sessions", () => ({}));

import { repasDuTour } from "./survival";

const dormir = (nourritureKg: number) =>
  repasDuTour({} as SupabaseClient<Database>, {
    etat: { jour: 3, eauL: 4, nourritureKg, joursSansManger: 0, soifEnCours: false }, jour: 3, texte: "Je dors", achat: null, dort: true, entityId: "pj", campaignId: "c", callerId: "u", jetCon: () => 20,
  });
const cueilli = (id: string, qty: number, wild: object) => ({ id, label: id, qty, wild: { family: "fruits", ...wild } });

beforeEach(() => {
  items.length = 0;
  applyTrade.mockClear();
});

describe("V4-76 — le soir, on mange ce qu'on a cueilli", () => {
  it("seulement ce qui manque à la journée, et jamais une plante inconnue", async () => {
    items.push(cueilli("Inconnue", 9, { known: false }), cueilli("Myrtille", 5, { known: true, edible: true }));
    const r = await dormir(0.25);
    expect(applyTrade).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ trade: { give: [{ kind: "item", itemId: "Myrtille", qty: 1 }], receive: [] } }));
    expect(r.etat.nourritureKg).toBe(0.5);
    expect(r.faits).toEqual(["Avant de dormir, une portion est mangée : Myrtille."]);
  });

  it("une ration d'abord, rien si la journée est nourrie", async () => {
    items.push(cueilli("Myrtille", 5, { known: true, edible: true }), { id: "r", label: "Ration", qty: 1 });
    expect((await dormir(0)).faits).toEqual(["Avant de dormir, une ration est mangée."]);
    expect((await dormir(0.5)).faits).toEqual([]);
  });
});
