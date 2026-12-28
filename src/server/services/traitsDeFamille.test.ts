import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { TRAITS_TRANSMIS, lireLesTraits } from "@/src/core/worldgen/traits";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import type { InfoboxBlockData } from "@/src/core/schemas/blocks/infobox";

/** V4-33 — La base est simulée : on vérifie d'où viennent les traits, et sur quelle page ils se posent. */

type Bloc = { id?: string; version?: number; entity_id: string; block_type: string; display: { label: string }; data: unknown; visibility_level: string };
let blocs: Bloc[] = [];
let famille: [parent: string, enfant: string][] = [];
const fiches: { id: string; data: { species: unknown; ancestries?: unknown } }[] = [];
const crees: { entityId: string; data: InfoboxBlockData; visibilityLevel: string }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/relations", () => ({
  listFamilyRelationsForWorld: async () => famille.map(([source_entity_id, target_entity_id]) => ({ source_entity_id, target_entity_id, relation_type: "parent_of", visibility_level: "public" })),
  listRelationsOfTypesFromSources: async () => [],
  listPartOfRelationsForWorld: async () => [],
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)),
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id })) }));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { id: string; data: { species: unknown } }) => {
    fiches.push(p);
    return { ok: true };
  },
  createBlockWithData: async (_s: unknown, p: { entityId: string; data: InfoboxBlockData; visibilityLevel: string }) => {
    crees.push(p);
    return { ok: true };
  },
}));

const { airsDeFamille, heritagesDesGens, poserLesTraitsDeFamille } = await import("./traitsDeFamille");
const supabase = {} as SupabaseClient<Database>;

const texte = (entity_id: string, v: string, label = "Description", level = "public"): Bloc => ({
  entity_id,
  block_type: "text",
  display: { label },
  visibility_level: "public",
  data: { __v: 1, segments: [{ id: "s", blockType: "paragraph", visibility: { level, scopeId: null }, content: [{ t: "text", v }], align: "left" }] },
});
const encadre = (entity_id: string, value: string): Bloc => ({ entity_id, block_type: "infobox", display: { label: "Traits physiques" }, visibility_level: "public", data: { __v: 1, entries: [{ label: "Yeux", value }] } });
const poser = (ids: string[]) => poserLesTraitsDeFamille(supabase, { worldId: "w", scene: null, ids, traits: TRAITS_TRANSMIS, callerId: "u" });
const yeuxDe = (id: string) => lireLesTraits(crees.find((c) => c.entityId === id)!.data.entries).traits.eyes;

beforeEach(() => {
  blocs = [];
  famille = [];
  crees.length = 0;
  fiches.length = 0;
});

describe("poserLesTraitsDeFamille — V4-33", () => {
  it("l'héritier ou l'héritière tire ses traits du personnage (sa description) et de l'autre parent connu", async () => {
    const enfants = Array.from({ length: 80 }, (_, i) => `e${i}`);
    famille = enfants.flatMap((e): [string, string][] => [["pj", e], ["autre", e]]);
    blocs = [texte("pj", "Une guerrière aux yeux ambrés."), encadre("autre", "verts")];
    await poser(enfants);
    const yeux = enfants.map(yeuxDe);
    expect(yeux.filter((y) => y === "amber").length).toBeGreaterThan(20);
    expect(yeux.filter((y) => y === "green").length).toBeGreaterThan(20);
    expect(yeux.filter((y) => y === "amber" || y === "green").length).toBeGreaterThan(56);
    expect(crees.every((c) => c.visibilityLevel === "public")).toBe(true);
  });

  it("tait ce que la page dit, et ne touche ni une page déjà décrite, ni une personne sans parent connu", async () => {
    famille = ["dite", "encadree", "decrite"].map((e): [string, string] => ["pj", e]);
    blocs = [texte("dite", "Des yeux bleus."), encadre("encadree", "gris"), texte("decrite", "Un beau portrait.", "Apparence")];
    await poser(["dite", "encadree", "decrite", "orpheline"]);
    expect(crees.map((c) => c.entityId)).toEqual(["dite"]);
    expect(yeuxDe("dite")).toBeUndefined();
  });
});

describe("les enfants de deux espèces — V4-34", () => {
  const fiche = (entity_id: string, species: string | null, plus: object = {}): Bloc => ({
    id: `fiche-${entity_id}`,
    version: 1,
    entity_id,
    block_type: "character",
    display: { label: "Personnage" },
    visibility_level: "public",
    data: { ...(defaultBlockData("character") as object), species: species ? { kind: "rule", key: species } : null, ...plus },
  });
  const enfants = Array.from({ length: 40 }, (_, i) => `e${i}`);
  const traitsDe = (id: string) => lireLesTraits(crees.find((c) => c.entityId === id)!.data.entries).traits;

  it("une seule espèce de règles, celle d'un parent, et l'autre en ascendance sur la fiche", async () => {
    famille = enfants.flatMap((e): [string, string][] => [["elfe", e], ["orque", e]]);
    blocs = [fiche("elfe", "elven-lineage-drow"), fiche("orque", "orc"), ...enfants.map((e) => fiche(e, null))];
    await poser(enfants);
    expect(fiches).toHaveLength(40);
    const cles = fiches.map(({ data }) => [data.species, ...(data.ancestries as unknown[])].map((r) => (r as { key: string }).key).join("+"));
    expect(new Set(cles)).toEqual(new Set(["elven-lineage-drow+orc", "orc+elven-lineage-drow"]));
    // Le physique mêle les deux : la marque est celle de l'espèce qui n'est pas la sienne pour les règles.
    fiches.forEach(({ id }, i) => expect(traitsDe(id.replace("fiche-", "")).ancestry).toBe(cles[i]!.startsWith("orc") ? "elf" : "orc"));
  });

  it("l'espèce choisie par la personne qui joue reste, l'autre parent s'ajoute ; une ascendance déjà écrite n'est pas touchée", async () => {
    famille = [["Une orque", "pj"], ["defunt", "pj"], ["Une orque", "faite"], ["defunt", "faite"]];
    blocs = [fiche("defunt", "human"), fiche("pj", "human"), fiche("faite", "human", { ancestries: [] })];
    await poser(["pj", "faite"]);
    expect(fiches.map((f) => [f.id, f.data.species, f.data.ancestries])).toEqual([["fiche-pj", { kind: "rule", key: "human" }, [{ kind: "rule", key: "orc" }]]]);
  });

  it("deux parents de la même espèce : ni ascendance, ni marque", async () => {
    famille = [["a", "enfant"], ["b", "enfant"]];
    blocs = [fiche("a", "elven-lineage-drow"), fiche("b", "elven-lineage-high-elf"), fiche("enfant", null)];
    await poser(["enfant"]);
    expect(fiches[0]!.data.ancestries).toBeUndefined();
    expect(traitsDe("enfant").ancestry).toBeUndefined();
  });
});

describe("heritagesDesGens — V4-33", () => {
  it("un parent jamais rencontré transmet ce qu'il montrera ce jour-là, lui-même d'après ses propres parents", async () => {
    famille = [["aieul", "parent"], ["parent", "enfant"]];
    blocs = [encadre("aieul", "ambrés")];
    const h = await heritagesDesGens(supabase, { worldId: "w", scene: null, ids: ["enfant"] });
    await poser(["parent"]);
    const montre = lireLesTraits(crees[0]!.data.entries).traits;
    expect(h.get("enfant")!.parents).toHaveLength(1);
    for (const [trait, valeur] of Object.entries(h.get("enfant")!.parents![0]!)) if (trait !== "hair_color") expect(montre[trait as "eyes"]).toBe(valeur);
  });

  it("ne lit jamais le portrait écrit par l'IA, et une boucle de parenté ne fige rien", async () => {
    famille = [["a", "b"], ["b", "a"]];
    const sans = await heritagesDesGens(supabase, { worldId: "w", scene: null, ids: ["a"] });
    blocs = [texte("b", "Ses yeux ambrés, ses cheveux roux.", "Apparence")];
    expect(await heritagesDesGens(supabase, { worldId: "w", scene: null, ids: ["a"] })).toEqual(sans);
  });
});

describe("airsDeFamille — V4-33", () => {
  it("ne se sert jamais d'une couleur que seul le MJ connaît", async () => {
    famille = [["mere", "enfant"]];
    blocs = [encadre("enfant", "verts"), texte("mere", "Des yeux verts.", "Description", "gm")];
    const airs = () => airsDeFamille(supabase, { worldId: "w", entityId: "enfant", connus: async () => new Set(["mere"]) });
    expect(await airs()).toEqual([]);
    blocs[1] = texte("mere", "Des yeux verts.");
    expect(await airs()).toEqual(["les yeux de mere"]);
  });
});
