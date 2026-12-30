import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-195 (Glyphe de garde) — le sort pose son glyphe dans les pièges du lieu, avec les chiffres du lanceur, et le
 * lanceur le connaît d'office. Lectures et écritures simulées.
 */

let blocLu: { id: string; version: number; display: unknown; visibility_level: string; data: unknown } | null = null;
const creations: { data: unknown }[] = [];
const majs: { data: unknown }[] = [];
const revelees: { facets: string[]; userId: string | null | undefined }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async () => (blocLu ? [blocLu] : []) }));
vi.mock("@/src/server/services/blocks", () => ({
  createBlockWithData: async (_s: unknown, p: { data: unknown }) => {
    creations.push({ data: p.data });
    return { ok: true };
  },
  updateBlockContent: async (_s: unknown, p: { data: unknown }) => {
    majs.push({ data: p.data });
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/facetDiscoveries", () => ({
  revealFacets: async (_s: unknown, p: { facets: string[]; userId?: string | null }) => {
    revelees.push({ facets: p.facets, userId: p.userId });
    return { revealed: p.facets };
  },
}));

const signes: { locationId: string; userId: string; detections: readonly string[]; trap: object }[] = [];
vi.mock("@/src/server/services/engineSigning", () => ({
  placeSpellTrapForEngine: async (_s: unknown, p: (typeof signes)[number]) => {
    signes.push(p);
    return "glyph-of-warding-3";
  },
}));

const { poserLePiegeDuSort } = await import("./pieges");
const supabase = {} as SupabaseClient<Database>;

beforeEach(() => {
  blocLu = null;
  creations.length = 0;
  majs.length = 0;
  revelees.length = 0;
});

describe("V4-195 — le Glyphe de garde posé par le sort", () => {
  it("sans bloc « Pièges » : il est créé avec le glyphe, et le lanceur le connaît", async () => {
    const pose = await poserLePiegeDuSort(supabase, { campaignId: "c", locationId: "lieu", piece: "Crypte", objet: "coffre", cle: "glyph-of-warding", sort: { dd: 15, type: "cold", des: 5 }, userId: "u" });
    expect(pose).toMatchObject({ id: "glyph-of-warding-1", piece: "Crypte", objet: "coffre", etat: "arme", sort: { dd: 15, type: "cold", des: 5 } });
    expect(creations).toHaveLength(1);
    expect(revelees).toEqual([{ facets: ["trap:glyph-of-warding-1--glyphe"], userId: "u" }]);
  });

  it("un bloc qui a déjà un glyphe : le second prend le numéro suivant", async () => {
    blocLu = { id: "b", version: 2, display: {}, visibility_level: "gm", data: { __v: 1, traps: [{ id: "glyph-of-warding-1", cle: "glyph-of-warding", palier: 1, piece: null, objet: null, etat: "arme", declenchements: 0 }] } };
    const pose = await poserLePiegeDuSort(supabase, { campaignId: "c", locationId: "lieu", piece: null, objet: null, cle: "glyph-of-warding", sort: { dd: 14, type: "fire", des: 6 }, userId: "u" });
    expect(pose?.id).toBe("glyph-of-warding-2");
    expect((majs[0]!.data as { traps: unknown[] }).traps).toHaveLength(2);
  });
});

describe("V4-195 — le glyphe d'une personne qui joue, signé", () => {
  it("le piège part sans identifiant, avec les détections que le lanceur connaît et l'affichage du bloc", async () => {
    const { poserLePiegeDuSortSigne } = await import("./pieges");
    const id = await poserLePiegeDuSortSigne(supabase, { campaignId: "c", locationId: "lieu", piece: null, objet: "coffre", cle: "glyph-of-warding", sort: { dd: 15, type: "fire", des: 5 }, userId: "u" });
    expect(id).toBe("glyph-of-warding-3");
    expect(signes[0]).toMatchObject({ locationId: "lieu", userId: "u", detections: ["glyphe"], trap: { cle: "glyph-of-warding", objet: "coffre", sort: { dd: 15 } } });
    expect(signes[0]!.trap).not.toHaveProperty("id");
  });
});
