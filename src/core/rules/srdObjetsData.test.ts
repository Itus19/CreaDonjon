import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zActivationBlockData, zRuleResourcesBlockData } from "../schemas/rule-blocks/playable";
import { ITEM_RECEIVES, zModifiersBlockData } from "../schemas/rule-blocks/blocks";
import { lancersDeLObjet, nombresFixes, SORT_INSCRIT, tableauParNiveau } from "./objetQuiLance";

/**
 * V4-59 (ADR 0157) — `data/srd/objets-2024.json` est de la donnée saisie à la main d'après le texte du SRD :
 * une clé mal tapée attacherait les briques à une fiche inexistante, un sort mal nommé ne se lancerait jamais.
 */
type Entree = { receives?: string; resources?: unknown[]; activation?: unknown; modifiers?: unknown };
const RAW = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2024.json"), "utf-8")) as Record<string, Entree>;
const SRD = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/srd-2024.json"), "utf-8")) as Record<string, { index?: string }[]>;
const SORTS = (JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/srd-2014.json"), "utf-8")) as Record<string, { index?: string }[]>).Spells ?? [];
const entrees = Object.entries(RAW).filter(([k]) => !k.startsWith("_"));
// V4-132 : aussi l'équipement d'aventure qu'on jette ou qu'on pose (Acide, Chausse-trappes…).
const objets = new Set([...(SRD["Magic-Items"] ?? []), ...(SRD.Equipment ?? [])].map((m) => m.index));
const sorts = new Set(SORTS.map((s) => s.index));

describe("data/srd/objets-2024.json", () => {
  it.each(entrees)("%s : un objet du SRD 2024, aux blocs valides", (cle, e) => {
    expect(objets.has(cle)).toBe(true);
    if (e.resources) expect(() => zRuleResourcesBlockData.parse({ resources: e.resources })).not.toThrow();
    if (e.modifiers) expect(() => zModifiersBlockData.parse(e.modifiers)).not.toThrow();
    if (e.receives) expect(ITEM_RECEIVES).toContain(e.receives);
  });

  it.each(entrees.filter(([, e]) => e.activation))("%s : chaque sort lancé existe, et ses charges viennent de l'objet", (cle, e) => {
    const block = zActivationBlockData.parse(e.activation);
    const lancers = lancersDeLObjet(block, { itemKey: cle });
    // V4-114 : une activation qui ne lance pas de sort (Sac à malices : une table tirée) n'a pas de lancer.
    expect(lancers.length).toBe(block.activations.filter((a) => a.effects.some((x) => x.action === "cast_spell")).length);
    const ressources = new Set(((e.resources ?? []) as { key: string }[]).map((r) => r.key));
    for (const l of lancers) {
      if (l.spell !== SORT_INSCRIT) expect(sorts.has(l.spell)).toBe(true);
      for (const c of l.charges) expect(ressources.has(c.key)).toBe(true);
    }
  });

  it("le Parchemin de sort : DD et attaque du tableau du SRD", () => {
    const [l] = lancersDeLObjet(zActivationBlockData.parse(RAW["spell-scroll"]!.activation), { itemKey: "spell-scroll" });
    expect(tableauParNiveau(l!).map((r) => [r.dc, r.attackBonus])).toEqual([
      [13, 5], [13, 5], [13, 5], [15, 7], [15, 7], [17, 9], [17, 9], [18, 10], [18, 10], [19, 11],
    ]);
    expect(l!.consomme).toBe(true);
  });

  it("la Baguette de boules de feu : DD 15, niveau 3 et plus", () => {
    const [l] = lancersDeLObjet(zActivationBlockData.parse(RAW["wand-of-fireballs"]!.activation), { itemKey: "wand-of-fireballs" });
    expect(nombresFixes(l!, 3)).toEqual({ dc: 15 });
  });
});

/** V4-132 — `data/srd/objets-2014.json` : les objets jetés ou posés du SRD 5.1, selon leurs règles de 2014. */
describe("data/srd/objets-2014.json", () => {
  const RAW_2014 = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2014.json"), "utf-8")) as Record<string, Entree>;
  const SRD_2014 = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/srd-2014.json"), "utf-8")) as Record<string, { index?: string }[]>;
  const equipement = new Set((SRD_2014.Equipment ?? []).map((m) => m.index));
  const entrees2014 = Object.entries(RAW_2014).filter(([k]) => !k.startsWith("_"));

  it.each(entrees2014)("%s : un objet du SRD 5.1, à l'activation valide qui le consomme", (cle, e) => {
    expect(equipement.has(cle)).toBe(true);
    const block = zActivationBlockData.parse(e.activation);
    expect(block.activations[0]!.cost.consume_item?.key).toBe(cle);
    // 2014 : une action, jamais le remplacement d'une attaque.
    expect(block.activations[0]!.cost.action).toBe("action");
  });

  it("les fioles se lancent par un jet d'attaque d'arme improvisée (Dextérité, sans maîtrise)", () => {
    for (const cle of ["acid-vial", "alchemists-fire-flask", "holy-water-flask"]) {
      const effet = zActivationBlockData.parse(RAW_2014[cle]!.activation).activations[0]!.effects[0]!;
      expect(effet).toMatchObject({ action: "attack", reach: "ranged", source: "weapon", bonus: { op: "ref", name: "ability.dex" } });
    }
  });
});
