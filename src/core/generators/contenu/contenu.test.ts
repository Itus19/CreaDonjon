import { describe, expect, it } from "vitest";
import { COIN_VALUE_CP } from "../../rules/currency";
import { zGeneratorBlockData } from "../../schemas/blocks/generator";
import { zRandomTableBlockData } from "../../schemas/blocks/randomTable";
import srd from "../../../../data/srd/srd-2024.json";
import { GENERATOR_TOOLS } from "../tools";
import { isFragmentNameSlot, isProseSlot } from "../types";
import { orderedNeighbors } from "../variants";
import { SECTIONS_FOURNIES, TABLES_FOURNIES, sectionFournie, sectionVierge, tableFournie } from "./index";

/** Toutes les clés que `{axe}` peut donner à un gabarit, pour un outil. */
function clesPossibles(gabarit: string, tool: (typeof GENERATOR_TOOLS)[number]): string[] {
  const axe = (tool.variants ?? []).find((a) => gabarit.includes(`{${a.key}`));
  if (!axe) return [gabarit];
  return axe.options.map((o) => {
    const { below, above } = orderedNeighbors(axe, o.key);
    return gabarit.replace(`{${axe.key}}`, o.key).replace(`{${axe.key}_below}`, below).replace(`{${axe.key}_above}`, above);
  });
}

describe("contenu fourni des générateurs (V4-259)", () => {
  it("remplit chaque section de chaque outil, et rien d'autre", () => {
    const attendues = GENERATOR_TOOLS.flatMap((t) => t.sections.map((s) => s.key)).sort();
    expect(SECTIONS_FOURNIES.map((s) => s.key).sort()).toEqual(attendues);
  });

  it("passe les mêmes schémas que les blocs du wiki", () => {
    for (const s of SECTIONS_FOURNIES) expect(zGeneratorBlockData.parse({ __v: 1, ...s })).toEqual({ __v: 1, ...s });
    for (const t of TABLES_FOURNIES) expect(zRandomTableBlockData.parse({ __v: 1, ...t })).toEqual({ __v: 1, ...t });
  });

  it("n'a ni clé ni ligne en double, et des plages sans trou", () => {
    expect(new Set(TABLES_FOURNIES.map((t) => t.key)).size).toBe(TABLES_FOURNIES.length);
    for (const t of TABLES_FOURNIES) {
      const lignes = t.entries.map((e) => `${e.tier ?? ""}|${e.text}`);
      expect(lignes.filter((l, i) => lignes.indexOf(l) !== i), t.key).toEqual([]);
      expect(t.die).toBe(`d${t.entries.length}`);
      expect(t.entries.map((e) => e.range.min)).toEqual(t.entries.map((_, i) => i + 1));
    }
  });

  it("trouve une table et des entrées pour chaque emplacement et chaque variante, sans table orpheline", () => {
    const utilisees = new Set<string>();
    for (const tool of GENERATOR_TOOLS) {
      for (const { key } of tool.sections) {
        const section = sectionFournie(key)!;
        for (const slot of section.slots) {
          expect(section.template, `${key} : {${slot.key}}`).toContain(`{${slot.key}}`);
          if (isProseSlot(slot)) continue;
          const gabarits = isFragmentNameSlot(slot) ? [slot.fragments.starts, slot.fragments.mids!, slot.fragments.ends] : [slot.table];
          const cles = gabarits.flatMap((g) => clesPossibles(g, tool));
          for (const cle of cles) {
            utilisees.add(cle);
            expect(tableFournie(cle), cle).not.toBeNull();
          }
          const tier = slot.tier;
          if (!tier) continue;
          for (const cle of isFragmentNameSlot(slot) ? [slot.fragments.ends] : cles) {
            const paliers = new Set(tableFournie(cle)!.entries.map((e) => e.tier));
            const attendus = tier.fromSlot ? ["m", "f"] : tool.variants!.find((a) => a.key === tier.axis)!.options.map((o) => o.key);
            expect([...paliers].sort(), cle).toEqual([...attendus].sort());
          }
        }
      }
    }
    expect(TABLES_FOURNIES.map((t) => t.key).filter((k) => !utilisees.has(k))).toEqual([]);
  });

  it("donne au menu et à l'échoppe des prix distincts dans un même palier", () => {
    for (const t of TABLES_FOURNIES.filter((x) => /^(entrees|plats|desserts|boissons|objets)-/.test(x.key))) {
      const prix = t.entries.map((e) => `${e.tier}|${e.price ? e.price.amount * COIN_VALUE_CP[e.price.coin] : "sans prix"}`);
      expect(prix.filter((p, i) => p.endsWith("sans prix") || prix.indexOf(p) !== i), t.key).toEqual([]);
    }
  });

  it("recolle tous les prénoms sans lettre de liaison", () => {
    const voyelle = /[aeiouyàâäéèêëîïôöùûüœæ]/i;
    for (const t of TABLES_FOURNIES) {
      if (/^(debuts|milieux)-/.test(t.key)) expect(t.entries.filter((e) => voyelle.test(e.text.at(-1)!)).map((e) => e.text), t.key).toEqual([]);
      if (/^(milieux|fins)-/.test(t.key)) expect(t.entries.filter((e) => !voyelle.test(e.text[0]!)).map((e) => e.text), t.key).toEqual([]);
    }
  });

  it("donne à chaque espèce des règles un onglet, et des sons à elle (V4-318)", () => {
    const species = (srd as unknown as { Species: { index: string }[] }).Species;
    const cultures = GENERATOR_TOOLS.find((t) => t.key === "noms")!.sections.map((s) => s.key.replace("noms-", ""));
    expect(cultures).toHaveLength(species.length);
    const debuts = cultures.flatMap((c) => tableFournie(`debuts-${c}`)!.entries.map((e) => e.text));
    const familles = cultures.flatMap((c) => tableFournie(`familles-${c}`)!.entries.map((e) => e.text));
    expect(familles.filter((f, i) => familles.indexOf(f) !== i)).toEqual([]);
    // Un début partagé reste une exception entre deux peuples voisins (Gar, Nor, Cor…), jamais une habitude.
    expect(debuts.filter((d, i) => debuts.indexOf(d) !== i).length).toBeLessThanOrEqual(5);
  });

  it("ne cite au butin que des fiches du SRD, à leur rareté", () => {
    const paliers: Record<string, string> = { Common: "commun", Uncommon: "peu-commun", Rare: "rare", "Very Rare": "tres-rare", Legendary: "legendaire" };
    const { "Magic-Items": magiques, Equipment: equipement } = srd as unknown as Record<string, { index: string; rarity: { name: string } }[]>;
    const raretes = new Map(magiques!.map((m) => [m.index, m.rarity.name]));
    const courants = new Set(equipement!.map((e) => e.index));
    for (const e of tableFournie("butin-objets-magiques")!.entries) {
      const ref = e.refs![0]!;
      const cle = ref.kind === "rule" ? ref.key : "";
      expect(raretes.has(cle) || courants.has(cle), cle).toBe(true);
      const palier = paliers[raretes.get(cle) ?? ""];
      if (palier) expect(e.tier, cle).toBe(palier);
    }
  });

  it("reconnaît une section vierge, et jamais une section que le MJ a touchée", () => {
    const vierge = { key: "taverne-nom", slots: [{ key: "resultat", table: "nouvelle-table" }], template: "{resultat}" };
    expect(sectionVierge(vierge, new Set())).toBe(true);
    expect(sectionVierge(vierge, new Set(["nouvelle-table"]))).toBe(false);
    expect(sectionVierge({ ...vierge, template: "Chez {resultat}" }, new Set())).toBe(false);
    expect(sectionVierge(sectionFournie("taverne-nom")!, new Set())).toBe(false);
  });
});
