import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { SeededRng } from "@/src/core/dice/rng";
import { GENERATOR_TOOLS } from "@/src/core/generators/tools";
import { renderGeneratorTemplate } from "@/src/core/generators/render";
import { RANDOM_VARIANT_VALUE } from "@/src/core/generators/variants";
import { tableFournie } from "@/src/core/generators/contenu";
import type { RandomTableBlockData } from "@/src/core/schemas/blocks/randomTable";

/** V4-259 — Un monde dont l'outil vient d'être ouvert : toutes les sections vierges, aucune table. Le vrai moteur, la base en mémoire. */

type Bloc = { id: string; entity_id: string; block_type: string; data: unknown; display: object; display_order: number; version: number; visibility_level: string; visibility_scope_id: null };
let blocs: Bloc[];
let lectures = 0;

const bloc = (id: string, block_type: string, data: unknown): Bloc => ({ id, entity_id: "gen", block_type, data, display: {}, display_order: 0, version: 1, visibility_level: "gm", visibility_scope_id: null });

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => ({
  getBlockById: async (_s: unknown, id: string) => blocs.find((b) => b.id === id) ?? null,
  listBlocksForEntity: async () => {
    lectures += 1;
    return blocs;
  },
  maxDisplayOrder: async () => 0,
  insertBlock: async (_s: unknown, p: { blockType: string; data: unknown }) => {
    const cree = bloc(`copie-${blocs.length}`, p.blockType, p.data);
    blocs.push(cree);
    return cree;
  },
}));

const { drawGeneratorSection, drawTableSlotsFromGeneratorBlock, listGeneratorSectionTables, resolveGeneratorToolsForEntity } = await import("./generators");
const supabase = {} as SupabaseClient<Database>;

beforeEach(() => {
  lectures = 0;
  blocs = GENERATOR_TOOLS.flatMap((t) => t.sections).map((s) => bloc(s.key, "generator", { __v: 1, key: s.key, slots: [{ key: "resultat", table: "nouvelle-table" }], template: "{resultat}" }));
});

describe("générateurs sans aucune table en base (V4-259)", () => {
  it("tire un texte complet pour chaque section, quelles que soient les variantes", async () => {
    for (const tool of GENERATOR_TOOLS) {
      for (let graine = 1; graine <= 30; graine++) {
        const rng = new SeededRng(graine);
        const variant = Object.fromEntries((tool.variants ?? []).map((a) => [a.key, a.allowRandom ? RANDOM_VARIANT_VALUE : a.options[graine % a.options.length]!.key]));
        for (const section of tool.sections) {
          const tirage = await drawTableSlotsFromGeneratorBlock(supabase, section.key, rng, { variant });
          const etiquettes = Object.fromEntries(Object.entries(tirage!.resolvedVariant).map(([k, v]) => [k, v.label]));
          const texte = renderGeneratorTemplate(tirage!.generator.template, { ...tirage!.slotTexts, ...etiquettes });
          expect(texte, section.key).not.toMatch(/[{}]|undefined/);
          expect(tirage!.slots.length).toBe(tirage!.generator.slots.length);
        }
      }
    }
  });

  it("lit les blocs une seule fois par tirage, même pour les onze emplacements du menu", async () => {
    const menu = await drawTableSlotsFromGeneratorBlock(supabase, "taverne-menu", new SeededRng(1), { variant: { wealth: "correcte", zone: "ville" } });
    expect(menu!.slots).toHaveLength(11);
    expect(lectures).toBe(1);
  });

  it("accorde l'adjectif d'une enseigne, aussi quand on ne relance que lui", async () => {
    const adjectifs = tableFournie("adjectifs-tavernes")!.entries;
    for (let graine = 1; graine <= 40; graine++) {
      const tirage = await drawTableSlotsFromGeneratorBlock(supabase, "taverne-nom", new SeededRng(graine), { onlySlotKey: "adjectif", knownSlotTiers: { mot: "f" } });
      expect(adjectifs.some((a) => a.tier === "f" && a.text === tirage!.slotTexts.adjectif)).toBe(true);
    }
  });

  it("montre à l'écran la section remplie, pas la section vierge", async () => {
    const taverne = (await resolveGeneratorToolsForEntity(supabase, "gen")).find((t) => t.key === "taverne")!;
    expect(taverne.sections[0]!.data.slots.map((s) => s.key)).toEqual(["mot", "adjectif"]);
  });

  it("copie les tables d'une section à l'ouverture de l'édition, une seule fois, puis tire ce que le MJ a écrit", async () => {
    const params = { userId: "mj", variant: { wealth: "modeste", zone: "bourg" } };
    const ouvertes = await listGeneratorSectionTables(supabase, "taverne-etablissement", new SeededRng(1), params);
    expect(ouvertes!.map((t) => (t.data as unknown as RandomTableBlockData).key)).toEqual(["ambiance-taverne-bourg", "patrons-taverne-modeste"]);
    const total = blocs.length;
    await listGeneratorSectionTables(supabase, "taverne-etablissement", new SeededRng(1), params);
    expect(blocs).toHaveLength(total);

    const copie = blocs.find((b) => (b.data as { key?: string }).key === "patrons-taverne-modeste")!;
    copie.data = { __v: 1, key: "patrons-taverne-modeste", die: "d1", entries: [{ range: { min: 1, max: 1 }, weight: 1, text: "Durnan." }], unique_draws: false };
    const tirage = await drawTableSlotsFromGeneratorBlock(supabase, "taverne-etablissement", new SeededRng(3), params);
    expect(tirage!.slotTexts.patron).toBe("Durnan.");
  });

  it("garde la section que le MJ a écrite lui-même", async () => {
    blocs.find((b) => b.id === "taverne-nom")!.data = { __v: 1, key: "taverne-nom", slots: [{ key: "nom", table: "mes-noms" }], template: "{nom}" };
    blocs.push(bloc("t", "random_table", { __v: 1, key: "mes-noms", die: "d1", entries: [{ range: { min: 1, max: 1 }, weight: 1, text: "Le Portail Béant" }], unique_draws: false }));
    const tirage = await drawTableSlotsFromGeneratorBlock(supabase, "taverne-nom", new SeededRng(1));
    expect(tirage!.slotTexts).toEqual({ nom: "Le Portail Béant" });
  });

  it("solo : laisse la main au tirage de secours tant que le MJ n'a rien retouché", async () => {
    const tirer = () => drawTableSlotsFromGeneratorBlock(supabase, "pnj-nom", new SeededRng(1), { seulementDuMj: true });
    expect(await tirer()).toBeNull();
    await listGeneratorSectionTables(supabase, "pnj-nom", new SeededRng(1), { userId: "mj" });
    expect(await tirer()).toBeNull();
    const prenoms = blocs.find((b) => (b.data as { key?: string }).key === "prenoms-pnj")!;
    prenoms.data = { __v: 1, key: "prenoms-pnj", die: "d1", entries: [{ range: { min: 1, max: 1 }, weight: 1, text: "Drizzt" }], unique_draws: false };
    expect((await tirer())!.slotTexts.prenom).toBe("Drizzt");
  });

  it("tire le menu dans un monde où personne n'a ouvert l'outil", async () => {
    const menu = await drawGeneratorSection(supabase, { entityId: null, sectionKey: "taverne-menu" }, new SeededRng(7), { variant: { wealth: "reputee", zone: "ville" } });
    expect(menu!.slots.every((s) => s.price || s.items?.every((i) => i.price))).toBe(true);
    expect(lectures).toBe(0);
  });
});
