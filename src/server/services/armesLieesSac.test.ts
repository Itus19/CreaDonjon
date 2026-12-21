import { beforeEach, describe, expect, it, vi } from "vitest";

// V4-197 (Arme occulte) — le lien et la convocation côté serveur, base simulée. Données inventées.
vi.mock("server-only", () => ({}));

const sacs = new Map<string, { items: Record<string, unknown>[] }>();
const ecrits: { entityId: string; items: Record<string, unknown>[] }[] = [];
let combat: { status: string } | null = null;
const fermes = new Set<string>();

vi.mock("@/src/server/repos/combats", () => ({ getActiveCombatForCampaign: async () => combat }));
vi.mock("@/src/server/repos/blocks", () => ({
  listEntitiesHoldingItem: async (_s: unknown, id: string) => [...sacs].filter(([, d]) => d.items.some((i) => i.id === id)).map(([e]) => e),
  listEntitiesHoldingItemsBondedTo: async (_s: unknown, moi: string) => [...sacs].filter(([, d]) => d.items.some((i) => i.bonded_to === moi)).map(([e]) => e),
}));
vi.mock("@/src/server/services/characterActions", () => ({ itemLabel: (i: { label?: string }) => i.label ?? "" }));
vi.mock("@/src/server/services/sacEcriture", () => ({
  loadInventory: async (_s: unknown, entityId: string) => (sacs.has(entityId) ? { entityId, data: sacs.get(entityId) } : null),
  writeInventory: async (_s: unknown, current: { entityId: string }, next: { items: Record<string, unknown>[] }) => {
    if (fermes.has(current.entityId)) return { error: "forbidden" };
    sacs.set(current.entityId, next);
    ecrits.push({ entityId: current.entityId, items: next.items });
    return { block: {} };
  },
}));

const { preparerLeLienDArme, ecrireLeLienDArme } = await import("./armesLieesSac");

const MOI = "chevalier";
const epee = { id: "l1", label: "Épée longue", qty: 1, ref: { kind: "rule", key: "longsword" } };
const hache = { id: "l2", label: "Hache", qty: 1, ref: { kind: "rule", key: "handaxe" } };
const ctxAvec = (items: Record<string, unknown>[]) =>
  ({ inventoryData: { items }, weaponByKey: { longsword: { isRanged: false }, handaxe: { isRanged: false } }, ruleNameByKey: {} }) as never;
const lier = { id: "lier", bond_weapon: { max: 2 } } as never;
const convoquer = { id: "convoquer", summon_bonded: true } as never;

beforeEach(() => {
  sacs.clear();
  ecrits.length = 0;
  combat = null;
  fermes.clear();
});

describe("preparerLeLienDArme", () => {
  it("refuse le rituel en plein combat", async () => {
    combat = { status: "running" };
    const r = await preparerLeLienDArme({} as never, { activation: lier, ctx: ctxAvec([epee]), entityId: MOI, campaignId: "c", objetDuSac: "l1" });
    expect(r).toEqual({ ok: false, reason: "bond_in_combat" });
  });

  it("lit l'arme dans la phrase du solo, et dit pourquoi un lien est refusé", async () => {
    const r = await preparerLeLienDArme({} as never, { activation: lier, ctx: ctxAvec([epee, hache]), entityId: MOI, campaignId: "c", phrase: "Je lie ma hache" });
    expect(r).toMatchObject({ ok: true, genre: "lier", itemId: "l2" });
    const autre = await preparerLeLienDArme({} as never, { activation: lier, ctx: ctxAvec([{ ...epee, bonded_to: "x" }]), entityId: MOI, campaignId: "c", objetDuSac: "l1" });
    expect(autre).toEqual({ ok: false, reason: "bond_refused", detail: "bonded_to_other" });
  });

  it("trouve l'arme liée dans le sac d'une autre créature", async () => {
    sacs.set("gobelin", { items: [{ ...epee, bonded_to: MOI, equipped: true }] });
    const r = await preparerLeLienDArme({} as never, { activation: convoquer, ctx: ctxAvec([]), entityId: MOI, campaignId: "c" });
    expect(r).toMatchObject({ ok: true, genre: "convoquer", itemId: "l1", chez: "gobelin" });
  });
});

describe("ecrireLeLienDArme", () => {
  it("pose le lien sur la ligne du sac", async () => {
    sacs.set(MOI, { items: [epee] });
    const phrases = await ecrireLeLienDArme({} as never, { ok: true, genre: "lier", itemId: "l1", nom: "Épée longue", max: 2 }, { entityId: MOI, entityName: "Aube", callerId: "u" });
    expect(sacs.get(MOI)?.items[0]).toMatchObject({ id: "l1", bonded_to: MOI });
    expect(phrases[0]).toContain("liée à Aube");
  });

  it("reprend l'arme dans l'autre sac et la met en main", async () => {
    sacs.set(MOI, { items: [] });
    sacs.set("gobelin", { items: [{ ...epee, bonded_to: MOI, equipped: true }] });
    await ecrireLeLienDArme({} as never, { ok: true, genre: "convoquer", itemId: "l1", nom: "Épée longue", chez: "gobelin" }, { entityId: MOI, entityName: "Aube", callerId: "u" });
    expect(sacs.get("gobelin")?.items).toEqual([]);
    expect(sacs.get(MOI)?.items[0]).toMatchObject({ id: "l1", equipped: true, bonded_to: MOI });
  });

  it("un sac fermé à l'appelant laisse la main au MJ, sans rien écrire chez soi", async () => {
    sacs.set(MOI, { items: [] });
    sacs.set("gobelin", { items: [{ ...epee, bonded_to: MOI }] });
    fermes.add("gobelin");
    const phrases = await ecrireLeLienDArme({} as never, { ok: true, genre: "convoquer", itemId: "l1", nom: "Épée longue", chez: "gobelin" }, { entityId: MOI, entityName: "Aube", callerId: "u" });
    expect(ecrits).toEqual([]);
    expect(phrases[0]).toContain("le MJ la rend");
  });
});
