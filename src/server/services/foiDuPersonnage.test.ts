import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** Complément de V4-326 — la foi choisie à la création s'écrit dans l'infobox de la page, là où les temples la lisent. */
const etat = { blocs: [] as Record<string, unknown>[], versionOk: true };
const insere: Record<string, unknown>[] = [];
const change: Record<string, unknown>[] = [];

vi.mock("@/src/server/repos/blocks", () => ({
  getFaithsForWorld: async () => null,
  listBlocksByTypeForEntities: async () => etat.blocs,
  insertBlock: async (_: unknown, p: Record<string, unknown>) => void insere.push(p),
  updateBlockWithVersionCheck: async (_: unknown, p: Record<string, unknown>) => {
    change.push(p);
    return etat.versionOk ? p : null;
  },
}));

const { ecrireLaFoi, lireLaFoiDeLaPage, listerLesFois } = await import("./foiDuPersonnage");
const supabase = {} as SupabaseClient<Database>;
const boite = (id: string, entries: { label: string; value: string }[]) => ({ id, version: 3, display: {}, visibility_level: "gm", visibility_scope_id: null, data: { __v: 1, entries } });

beforeEach(() => {
  etat.blocs = [];
  etat.versionOk = true;
  insere.length = change.length = 0;
});

describe("ecrireLaFoi", () => {
  it("fait naître l'infobox d'une page neuve", async () => {
    await ecrireLaFoi(supabase, { entityId: "e", foi: "Culte du Soleil", userId: "u", pageNeuve: true });
    expect(insere).toHaveLength(1);
    expect(insere[0]).toMatchObject({ blockType: "infobox", data: { __v: 1, entries: [{ label: "Foi", value: "Culte du Soleil" }] } });
  });

  it("écrit dans l'infobox qui dit déjà une foi, sous sa version et sans changer sa visibilité", async () => {
    etat.blocs = [boite("a", [{ label: "Métier", value: "Mage" }]), boite("b", [{ label: "Religion", value: "Ancienne" }])];
    await ecrireLaFoi(supabase, { entityId: "e", foi: "Nouvelle", userId: "u" });
    expect(insere).toHaveLength(0);
    expect(change).toEqual([expect.objectContaining({ id: "b", expectedVersion: 3, visibilityLevel: "gm", data: { __v: 1, entries: [{ label: "Religion", value: "Nouvelle" }] } })]);
  });

  it("n'écrit rien quand la foi est la même, et dit une page changée entre-temps", async () => {
    etat.blocs = [boite("a", [{ label: "Foi", value: "Une" }])];
    await ecrireLaFoi(supabase, { entityId: "e", foi: "Une", userId: "u" });
    expect(change).toHaveLength(0);
    etat.versionOk = false;
    await expect(ecrireLaFoi(supabase, { entityId: "e", foi: "Autre", userId: "u" })).rejects.toThrow(/vient de changer/);
  });
});

it("lit la foi de la page, et ne propose rien sans monde généré", async () => {
  etat.blocs = [boite("a", [{ label: "Divinité", value: "Une" }])];
  expect(await lireLaFoiDeLaPage(supabase, "e")).toBe("Une");
  expect(await listerLesFois(supabase, "w")).toEqual([]);
});
