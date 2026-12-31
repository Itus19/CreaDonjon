import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { EffectsBlockData } from "../schemas/rule-blocks/spellBlocks";
import { parseFormula } from "../formula";
import { MAGIE_D_ESSAI as JEU } from "./magieEssai";
import { raisonDEtreAPart, rangerUnSort } from "./rangerUnSort";
import { recetteDuSort } from "./recettes";
import { effectsV1ToV2 } from "./spellForm";

/** V5-39 — ranger un sort du SRD : son intention et son élément, d'après sa charge. */
const BOULE_DE_FEU = effectsV1ToV2({ effects: [{ id: "e1", formula: parseFormula("8d6"), damage_type: "fire", save: { ability: "dex", effect_on_success: "half" } }] });
const V2 = JSON.parse(readFileSync("data/srd/spell-effects-2024.json", "utf-8")) as Record<string, { payload?: EffectsBlockData }>;

describe("ranger un sort", () => {
  it("Boule de feu : Blesser et Feu, 5 points", () => {
    expect(recetteDuSort(JEU, { cle: "fireball", casting: { level: 3, school: "Evocation" }, effects: BOULE_DE_FEU })).toEqual({ cost: 5, skills: ["i-harm", "e-feu"] });
  });
  it("la fiche d'une compétence qui nomme un sort l'emporte sur la lecture", () => {
    const jeu = JEU.map((c) => (c.key === "e-eau" && c.magic?.kind === "element" ? { ...c, magic: { ...c.magic, spells: ["fireball"] } } : c));
    expect(rangerUnSort(jeu, "fireball", { casting: { school: "Evocation" }, effects: BOULE_DE_FEU })).toEqual(["i-harm", "e-eau"]);
    expect(rangerUnSort(jeu, "autre", { casting: { school: "Evocation" }, effects: BOULE_DE_FEU })).toEqual(["i-harm", "e-feu"]);
  });
  it("sans élément sûr, rien : on n'invente pas", () => {
    expect(rangerUnSort(JEU, "augury", { casting: { school: "Divination" } })).toBeNull();
  });
  it("un sort mis à part n'engage que la compétence qui canalise, et dit pourquoi", () => {
    const jeu = JEU.map((c) => (c.magic?.kind === "well" ? { ...c, magic: { ...c.magic, apart: [{ spell: "fireball", why: "Raison d'essai." }] } } : c));
    expect(raisonDEtreAPart(jeu, "fireball")).toBe("Raison d'essai.");
    expect(recetteDuSort(jeu, { cle: "fireball", casting: { level: 3, school: "Evocation" }, effects: BOULE_DE_FEU }).skills).toEqual(["c-puits"]);
  });
  it("l'intention se lit dans la charge : l'esprit contraint, l'état entrave, le reste suit ses nombres", () => {
    const jeu = JEU.map((c) => (c.key === "e-tout" && c.magic?.kind === "element" ? { ...c, magic: { ...c.magic, spells: Object.keys(V2) } } : c));
    const verbe = (cle: string) => rangerUnSort(jeu, cle, { casting: { school: "Transmutation" }, effects: V2[cle]?.payload })?.[0];
    const attendu = { fly: "i-move", invisibility: "i-deceive", "mage-armor": "i-protect", darkvision: "i-perceive", bless: "i-strengthen", command: "i-compel" };
    for (const [cle, v] of Object.entries(attendu)) expect(verbe(cle), cle).toBe(v);
  });
});
