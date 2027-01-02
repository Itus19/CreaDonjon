import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { TRAITS_TRANSMIS, encadreDesTraits, lireLesTraits, tirerLesTraits, type TraitsPhysiques } from "@/src/core/worldgen/traits";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import type { InfoboxBlockData } from "@/src/core/schemas/blocks/infobox";

/** V4-33 — La base est simulée : on vérifie d'où viennent les traits, et sur quelle page ils se posent. */

type Bloc = { id?: string; version?: number; entity_id: string; block_type: string; display: { label: string }; data: unknown; visibility_level: string };
let blocs: Bloc[] = [];
let famille: [parent: string, enfant: string][] = [];
let liens: { source_entity_id: string; target_entity_id: string; relation_type: string; visibility_level: string }[] = [];
let noms: Record<string, string> = {};
const fiches: { id: string; data: { species: unknown; ancestries?: unknown } }[] = [];
const crees: { entityId: string; data: InfoboxBlockData; visibilityLevel: string }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/relations", () => ({
  listFamilyRelationsForWorld: async () => famille.map(([source_entity_id, target_entity_id]) => ({ source_entity_id, target_entity_id, relation_type: "parent_of", visibility_level: "public" })).concat(liens),
  listRelationsOfTypesFromSources: async () => [],
  listPartOfRelationsForWorld: async () => [],
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)),
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: noms[id] ?? id })) }));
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
  liens = [];
  noms = {};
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

describe("la ressemblance dans tous les sens — V5-83", () => {
  const lien = (source_entity_id: string, relation_type: string, target_entity_id: string, visibility_level = "gm") => ({ source_entity_id, relation_type, target_entity_id, visibility_level });
  const traits = (entity_id: string, t: TraitsPhysiques): Bloc => ({ ...encadre(entity_id, ""), data: encadreDesTraits(t) });
  const communs = (a: TraitsPhysiques, b: TraitsPhysiques) => TRAITS_TRANSMIS.filter((t) => a[t] !== undefined && a[t] === b[t]).length;
  const deLaVille = (id: string) => tirerLesTraits({ id, texte: "", peuples: [] });
  /** Le visage que cette personne aura, tel que le serveur le tire. */
  const visageDe = async (id: string) => tirerLesTraits({ id, texte: "", ...(await heritagesDesGens(supabase, { worldId: "w", scene: null, ids: [id] })).get(id)! });
  /** Le nombre moyen de traits communs, sur quatre-vingts familles, entre une personne déjà décrite et un proche qu'on rencontre. */
  const moyenne = async (relier: (deja: string, autre: string) => typeof liens) => {
    let somme = 0;
    for (let i = 0; i < 80; i++) {
      const [deja, autre] = [`a${i}`, `b${i}`];
      liens = relier(deja, autre);
      blocs = [traits(deja, deLaVille(deja))];
      somme += communs(deLaVille(deja), await visageDe(autre));
    }
    return somme / 80;
  };

  it("une sœur, une mère ou une grand-mère rencontrée après ressemble à qui on connaît déjà", async () => {
    const inconnus = await moyenne(() => []);
    expect(await moyenne((d, a) => [lien(d, "sibling_of", a)])).toBeGreaterThan(inconnus + 1.5);
    expect(await moyenne((d, a) => [lien(a, "parent_of", d)])).toBeGreaterThan(inconnus + 1.5);
    expect(await moyenne((d, a) => [lien(a, "parent_of", "entre"), lien("entre", "parent_of", d)])).toBeGreaterThan(inconnus + 0.5);
    expect(await moyenne((d, a) => [lien(a, "half_sibling_of", d)])).toBeGreaterThan(inconnus + 0.4);
  });

  it("un enfant adopté n'a pas le physique de sa famille d'adoption", async () => {
    liens = [];
    blocs = [traits("mere", deLaVille("mere"))];
    const seul = await visageDe("enfant");
    liens = [lien("enfant", "adopted_by", "mere"), lien("enfant", "sibling_of", "mere")];
    expect(await visageDe("enfant")).toEqual(seul);
  });

  it("une boucle entre parents et enfants ne fige rien", async () => {
    liens = [lien("a", "parent_of", "b"), lien("b", "parent_of", "a"), lien("a", "sibling_of", "b"), lien("c", "parent_of", "a"), lien("c", "parent_of", "b")];
    blocs = [traits("c", deLaVille("c"))];
    for (const id of ["a", "b", "c"]) expect((await visageDe(id)).face).toBeDefined();
  });
});

describe("la ressemblance ne trahit jamais un secret — V5-83", () => {
  const lien = (source_entity_id: string, relation_type: string, target_entity_id: string, visibility_level = "gm") => ({ source_entity_id, relation_type, target_entity_id, visibility_level });
  const airs = (entityId = "enfant", connus = ["bran", "mira"]) => airsDeFamille(supabase, { worldId: "w", entityId, connus: async () => new Set(connus) });
  beforeEach(() => {
    blocs = ["enfant", "bran", "mira"].map((id) => encadre(id, "verts"));
    noms = { bran: "Bran", mira: "Mira", enfant: "Tisserand, d'âge mûr" };
  });

  it("un père que seul le MJ connaît n'est nommé nulle part, ni par lui, ni par ses autres enfants", async () => {
    liens = [lien("bran", "parent_of", "enfant"), lien("bran", "parent_of", "mira", "public"), lien("mira", "half_sibling_of", "enfant")];
    expect(await airs()).toEqual([]);
    expect(await airs("bran", ["enfant"])).toEqual([]);
    expect(await airs("mira", ["enfant"])).toEqual([]);
    // Son nom dit un autre père : le vrai reste tu.
    noms.enfant = "Enfant de Mira";
    expect(await airs()).toEqual([]);
    // Rien d'écrit sur la page de l'enfant ne le nomme non plus.
    await poser(["neuf"]);
    liens = [lien("bran", "parent_of", "neuf")];
    await poser(["neuf"]);
    expect(crees).toHaveLength(1);
    expect(JSON.stringify(crees)).not.toMatch(/Bran|bran|parent/);
  });

  it("un témoignage que seul le MJ lit ne rend pas le lien connu", async () => {
    liens = [lien("bran", "parent_of", "mira")];
    blocs.push(texte("mira", "Selon Ode : « Bran est parent de Mira. »", "Témoignages", "gm"));
    expect(await airs("mira", ["bran"])).toEqual([]);
    blocs.push(texte("mira", "Bran est parent de Mira.", "Apparence"));
    expect(await airs("mira", ["bran"])).toEqual([]);
  });

  it("se dit quand le nom de la page ou un témoignage dit le lien, dans les deux sens, et entre frères et sœurs", async () => {
    liens = [lien("bran", "parent_of", "enfant")];
    noms.enfant = "Enfant de Bran";
    expect(await airs()).toEqual(["les yeux de Bran"]);
    expect(await airs("bran", ["enfant"])).toEqual(["les yeux de son enfant"]);
    liens = [lien("bran", "sibling_of", "mira")];
    expect(await airs("mira", ["bran"])).toEqual([]);
    blocs.push(texte("bran", "Selon Ode : « Bran et Mira sont de la même fratrie. »", "Témoignages"));
    expect(await airs("mira", ["bran"])).toEqual(["les yeux de Bran"]);
    liens = [lien("bran", "parent_of", "mira", "public"), lien("bran", "parent_of", "enfant", "public")];
    expect(await airs("mira", ["enfant"])).toEqual(["les yeux de quelqu'un de sa fratrie"]);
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
