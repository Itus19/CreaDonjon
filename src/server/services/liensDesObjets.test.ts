import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { Harmonisation } from "@/src/core/rules/harmonisation";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ charger: vi.fn(), ecrire: vi.fn(), declencher: vi.fn(), fiche: vi.fn() }));
vi.mock("@/src/server/services/sacEcriture", async (original) => ({ ...(await original<object>()), loadInventory: m.charger, writeInventory: m.ecrire }));
vi.mock("@/src/server/services/maledictionsEtIdentification", async (original) => ({ ...(await original<object>()), declencherApresLeGeste: m.declencher, refusSurObjetMaudit: async () => null }));
vi.mock("@/src/server/services/characterActions", async (original) => ({ ...(await original<object>()), resolveCharacterActionContext: m.fiche }));

import { setItemEquipped } from "./inventoryActions";
import { nouerAuRepos } from "./liensDesObjets";

const ligne = (id: string, plus: object = {}) => ({ id, qty: 1, ref: { kind: "rule", key: id }, ...plus }) as InventoryItem;
const sac = (items: InventoryItem[]) => ({ __v: 1 as const, items, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });
const REGLE: Harmonisation = { limit: "fixed", count: 3, bond: "short_rest" };
const partie = (limite: number | null, harmonisation: Harmonisation = REGLE) => m.fiche.mockResolvedValue({ sheet: { attunementSlots: limite }, harmonisation });
const ecrit = () => m.ecrire.mock.calls.at(-1)![2].items as InventoryItem[];
const base = {} as never;

beforeEach(() => {
  vi.clearAllMocks();
  m.ecrire.mockImplementation(async (_s: unknown, c: object, data: object) => ({ block: { ...c, data }, before: null }));
  m.declencher.mockResolvedValue(null);
  partie(3);
});

describe("se lier à un objet", () => {
  const geste = (items: InventoryItem[], g: object) => {
    m.charger.mockResolvedValue({ data: sac(items) });
    return setItemEquipped(base, { entityId: "e", itemId: "anneau", actorUserId: "u", campaignId: "c", ...g });
  };

  it("attend le prochain repos, sans réveiller la malédiction avant", async () => {
    await geste([ligne("anneau")], { attuned: true });
    expect(ecrit()[0]).toMatchObject({ bonding: true });
    expect(ecrit()[0]!.attuned).toBeUndefined();
    expect(m.declencher).not.toHaveBeenCalled();
  });

  it("se noue aussitôt quand la partie le veut, et hors d'une partie", async () => {
    partie(3, { ...REGLE, bond: "instant" });
    await geste([ligne("anneau")], { attuned: true });
    expect(ecrit()[0]!.attuned).toBe(true);
    partie(3);
    await geste([ligne("anneau")], { attuned: true, campaignId: null });
    expect(ecrit()[0]!.attuned).toBe(true);
    expect(m.declencher).toHaveBeenCalledTimes(2);
  });

  it("refuse au-delà de la limite de la partie, les liens en attente comptés", async () => {
    partie(2);
    expect(await geste([ligne("anneau"), ligne("cape", { attuned: true }), ligne("amulette", { bonding: true })], { attuned: true })).toEqual({ error: "attunement_full", limit: 2 });
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("renoncer efface l'attente ; délier ne lit pas la fiche", async () => {
    await geste([ligne("anneau", { bonding: true })], { attuned: false });
    expect(ecrit()[0]).toEqual(ligne("anneau", { attuned: false }));
    expect(m.fiche).not.toHaveBeenCalled();
  });

  it("dans une partie sans liens, enfiler un objet maudit réveille sa malédiction", async () => {
    partie(null, { ...REGLE, limit: "none" });
    const maudit = { id: "anneau", qty: 1, ref: { kind: "rule", key: "berserker-axe" } } as InventoryItem;
    await geste([maudit], { equipped: true });
    expect(m.declencher.mock.calls[0]![1]).toMatchObject({ geste: "attune" });
  });
});

describe("le repos noue les liens voulus", () => {
  const repos = (items: InventoryItem[], quoi: "short" | "long", harmonisation = REGLE) => {
    m.charger.mockResolvedValue({ data: sac(items) });
    return nouerAuRepos(base, { entityId: "e", campaignId: "c", actorUserId: "u", repos: quoi, harmonisation, sac: sac(items), nomDe: (i) => i.id });
  };

  it("noue, le dit, et réveille alors la malédiction", async () => {
    m.declencher.mockResolvedValueOnce({ fait: "Une malédiction te prend.", item: ligne("anneau", { attuned: true, curse_known: true }) });
    expect(await repos([ligne("anneau", { bonding: true }), ligne("cape")], "short")).toEqual(["Le lien avec anneau est noué.", "Une malédiction te prend."]);
    expect(ecrit()).toEqual([ligne("anneau", { attuned: true, curse_known: true }), ligne("cape")]);
  });

  it("ne lit rien sans lien en attente, et attend le repos long quand la partie le demande", async () => {
    expect(await repos([ligne("anneau", { attuned: true })], "long")).toEqual([]);
    expect(m.charger).not.toHaveBeenCalled();
    expect(await repos([ligne("anneau", { bonding: true })], "short", { ...REGLE, bond: "long_rest" })).toEqual([]);
    expect(m.ecrire).not.toHaveBeenCalled();
  });
});
