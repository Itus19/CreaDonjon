import { beforeEach, describe, expect, it, vi } from "vitest";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { zInventoryBlockData, type InventoryBlockData } from "@/src/core/schemas/blocks/inventory";

const etat = vi.hoisted(() => ({ sac: null as unknown, butin: "assembled" as string | undefined, de: 10 }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/reglagesDuMonde", () => ({ lireLesReglagesDuMonde: async () => ({ butin: etat.butin }) }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => etat.de - 1 } }));
vi.mock("@/src/server/services/recueilDesFaits", () => ({ dire: (f: { texte: string }) => f.texte }));
vi.mock("@/src/server/repos/remotePlay", () => ({ getEntityNames: async () => new Map([["v", "Valclair"]]) }));
vi.mock("@/src/server/services/currencySystem", async (vrai) => ({ ...(await vrai<object>()), readCurrencySystemForEntity: async () => (await import("@/src/core/rules/currency")).DEFAULT_CURRENCY_SYSTEM }));
vi.mock("@/src/server/services/sacEcriture", () => ({
  loadInventory: async () => ({ data: etat.sac }),
  writeInventory: async (_s: unknown, _c: unknown, data: unknown) => { etat.sac = data; return {}; },
}));
vi.mock("@/src/server/services/inventoryActions", () => ({
  applyTrade: async (_s: unknown, p: { trade: { give: { coin: "gp" | "sp" | "cp"; amount: number }[] } }) => {
    const sac = structuredClone(etat.sac) as InventoryBlockData;
    for (const g of p.trade.give) sac.currency[g.coin] -= g.amount;
    etat.sac = sac;
    return { block: { data: sac } };
  },
}));

import { tourDeCommande } from "./commandesDAtelier";

const settlement = zSettlementBlockData.parse({ __v: 1, seed: 11, population: 25_000, wealth: "reputee", zone: "ville", siteId: "v1", biome: "grassland" });
const scene = (jour: number, siteId = "v1") => ({ time: { day: jour, hour: 10 }, locationId: "v", life: { locationId: "v", cityId: "v", settlement: { ...settlement, siteId } } }) as never;
const dire = (texte: string, jour: number, siteId?: string) =>
  tourDeCommande({} as never, { ctx: { entityId: "pj", worldId: "w", inventoryData: etat.sac as InventoryBlockData } as never, scene: scene(jour, siteId), texte, campaignId: "c", callerId: "u" });
const sac = () => etat.sac as InventoryBlockData;

beforeEach(() => {
  etat.butin = "assembled";
  etat.sac = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 500, ep: 0, sp: 0, cp: 0 } };
});

describe("commander à un atelier de la ville", () => {
  it("prend l'argent d'avance, et livre l'objet au jour dit, à la facture promise", async () => {
    const faits = await dire("Je commande une épée longue en acier à la forge", 3);
    expect(faits?.[0]).toContain("Commande passée");
    const c = sac().crafting!.orders![0]!;
    expect(c).toMatchObject({ key: "longsword", make: { material: "steel" }, ordered_day: 3, site_id: "v1", town: "Valclair" });
    expect(c.ready_day).toBeGreaterThan(3);
    expect(sac().currency.gp).toBeLessThan(500);
    expect(zInventoryBlockData.safeParse(sac()).success).toBe(true);

    expect((await dire("Je vais chercher ma commande", c.ready_day - 1))?.[0]).toContain("encore 1 jour");
    expect((await dire("Je vais chercher ma commande", c.ready_day, "v2"))?.[0]).toContain("Valclair");
    expect(sac().items).toHaveLength(0);

    await dire("Je vais chercher ma commande", c.ready_day);
    expect(sac().items).toMatchObject([{ ref: { key: "longsword" }, made: { material: "steel", craft: c.craft, origin: "town:v1" } }]);
    expect(sac().crafting!.orders).toEqual([]);
    expect(zInventoryBlockData.safeParse(sac()).success).toBe(true);
  });
  it("ne prend rien quand la bourse ne suit pas, que la matière manque, ou que le monde n'a que des pièces ordinaires", async () => {
    sac().currency.gp = 1;
    expect((await dire("Je commande un harnois en acier", 3))?.[0]).toContain("la bourse n'en a que");
    expect((await dire("Je commande une dague en fer d'étoile", 3))?.[0]).toContain("n'est pas prise");
    etat.butin = undefined;
    expect((await dire("Je commande une dague en acier", 3))?.[0]).toContain("à l'étal");
    expect(sac().crafting).toBeUndefined();
    expect(sac().currency.gp).toBe(1);
  });
  it("laisse passer ce qui n'est pas une commande", async () => {
    expect(await dire("Je commande une bière", 3)).toBeNull();
    expect(await dire("Je vais chercher ma commande", 3)).toBeNull();
  });
});
