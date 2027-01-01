import { describe, expect, it } from "vitest";
import { zMagieDeCompetence } from "../schemas/rule-blocks/magicBlocks";
import { zEffectsBlockData, zSpellCastingBlockData } from "../schemas/rule-blocks/spellBlocks";
import { ETAT_D_ESSAI, MAGIE_D_ESSAI as CATALOGUE, SORTS_DE_REFERENCE } from "./magieEssai";
import { lecteurDeCompetences } from "./competences";
import { composer, contrecoup, effortDuSort, melangeCache, plafondDuSort, zComposition, type Composition } from "./composer";
import { runEffectList } from "./effectList";
import { heuresPour } from "./pratique";
import { CLES_DE_POUVOIR, niveauDuCout, pouvoirDe } from "./pouvoirsMagiques";
import { spellSummary } from "./spellCast";
import { effectsV1ToV2 } from "./spellForm";
import { parseFormula } from "../formula";

const c = (x: Record<string, unknown>): Composition => zComposition.parse(x);
const faire = (x: Record<string, unknown>) => {
  const r = composer(CATALOGUE, c(x), "Essai");
  if (!r.ok) throw new Error(JSON.stringify(r.refus));
  return r.sort;
};
const refus = (x: Record<string, unknown>) => {
  const r = composer(CATALOGUE, c(x), "Essai");
  return r.ok ? null : r.refus;
};
const BLESSER_FEU = { intention: "i-harm", elements: ["e-feu"], pouvoir: "damage", tranches: 4 };
const BOULE = { ...BLESSER_FEU, zone: { forme: "sphere", taille: 6 } };

describe("V5-31 — composer", () => {
  it("Blesser + Feu, 8d6, rayon de 6 m : 5 points, et la charge de Boule de feu", () => {
    const s = faire(BOULE);
    expect(s.cout).toBe(5);
    // La fiche du SRD, telle que l'import l'écrit puis la relit.
    const { targets, effects, durable_effects } = effectsV1ToV2({ effects: [{ id: "e1", damage_type: "Fire", formula: parseFormula("8d6"), save: { ability: "dex", effect_on_success: "half" } }] });
    expect(s.effects).toEqual({ targets, effects, durable_effects, variants: null });
    expect(s.casting).toMatchObject({ level: 3, school: "Evocation", range: { kind: "distance", value: 45, unit: "m" }, area: { shape: "sphere", size: 6, origin: "point" }, casting_time: { unit: "action", amount: 1 }, duration: { unit: "instantaneous" }, concentration: false });
  });

  it("la charge se joue par l'exécuteur unique", () => {
    const s = faire(BLESSER_FEU);
    const joue = runEffectList({
      effects: s.effects.effects, durableEffects: s.effects.durable_effects, actorId: "moi", targetIds: ["cible"], originId: "essai", currentTurn: null, round: null,
      ctx: { actors: { moi: { conditions: [], features: [], numbers: { spell_save_dc: 25 } }, cible: { conditions: [], features: [], numbers: { "save.dex": 0 } } } },
      rng: { nextInt: () => 2 },
    });
    expect(joue.ok && joue.effects).toMatchObject([{ action: "saving_throw", passed: false }, { action: "deal_damage", who: "cible", amount: 24, damage_type: "fire" }]);
  });

  it.each(SORTS_DE_REFERENCE)("sort de référence : $nom, $cout points", ({ composition, cout }) => {
    const s = faire(composition);
    expect(s.cout).toBe(cout);
    expect(zEffectsBlockData.safeParse(s.effects).error).toBeUndefined();
    expect(zSpellCastingBlockData.safeParse(s.casting).error).toBeUndefined();
  });

  it("chaque pouvoir qui se joue donne une fiche de sort valide, sur chaque forme qu'il admet", () => {
    for (const pouvoir of CLES_DE_POUVOIR) {
      const p = pouvoirDe(pouvoir);
      const base = { intention: `i-${p.verbe}`, elements: ["e-tout"], pouvoir, tranches: 2, etat: p.besoins?.includes("etat") ? ETAT_D_ESSAI : undefined, metres: p.besoins?.includes("metres") ? 6 : undefined, niveau: 3, ordre: "flee", ciel: "storm", annees: 10, matiere: { de: "planches", vers: "fer" }, livres: 250 };
      if (p.manque) {
        expect(refus(base)).toEqual({ raison: "brique_absente", ticket: p.manque });
        continue;
      }
      for (const x of [{}, { cible: 3 }, { cible: "touch" }, { cible: "self" }, { zone: { forme: "cone", taille: 5 } }, { jet: "sure" }, { jet: "attack" }]) {
        const r = composer(CATALOGUE, c({ ...base, duree: p.dure ? "minute" : "instant", ...x }), "Essai");
        if (!r.ok) {
          expect(["cible_impossible", "jet_impossible"], `${pouvoir} ${JSON.stringify(x)}`).toContain(r.refus.raison);
          continue;
        }
        expect(zEffectsBlockData.safeParse(r.sort.effects).error, pouvoir).toBeUndefined();
        expect(zSpellCastingBlockData.safeParse(r.sort.casting).error, pouvoir).toBeUndefined();
        expect(r.sort.cout).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("voir à travers ne laisse aucune sauvegarde ; les pensées et les souvenirs se défendent par la Volonté ; le ciel dure (V5-40)", () => {
    const sort = (pouvoir: string, plus: Record<string, unknown> = {}) => {
      const p = pouvoirDe(pouvoir as Parameters<typeof pouvoirDe>[0]);
      return faire({ intention: `i-${p.verbe}`, elements: ["e-tout"], pouvoir, duree: p.dure ? "hour" : "instant", ...plus } as Parameters<typeof faire>[0]);
    };
    const effets = (s: ReturnType<typeof sort>) => JSON.stringify(s.effects);
    expect(effets(sort("see_through"))).not.toContain("saving_throw");
    for (const p of ["read_mind", "forget"]) expect(effets(sort(p))).toMatch(/"saving_throw".*"wis"/);
    expect(effets(sort("weather", { ciel: "fog" }))).toContain('"sky":"fog"');
    expect(spellSummary(zEffectsBlockData.parse(sort("see_through").effects)).genre).toBe("probe");
    expect(spellSummary(zEffectsBlockData.parse(sort("weather", { ciel: "fog" }).effects)).genre).toBe("world");
    expect(spellSummary(zEffectsBlockData.parse(sort("forget").effects)).genre).toBe("save");
  });

  it("figer, vieillir, reprendre un round, transmuter : les coûts et les refus (V5-41)", () => {
    const temps = (pouvoir: string, plus: Record<string, unknown>) => ({ intention: `i-${pouvoirDe(pouvoir as Parameters<typeof pouvoirDe>[0]).verbe}`, elements: ["e-tout"], pouvoir, ...plus });
    const fige = faire(temps("freeze", { duree: "minute" }));
    expect(fige.cout).toBe(8);
    expect(fige.effects.durable_effects[0]).toMatchObject({ conditions: ["incapacitated", "hors_du_temps"], concentration: true, repeat_save: {} });
    expect(faire(temps("rewind", {})).cout).toBe(9);
    expect([1, 10, 50, 100].map((annees) => faire(temps("age", { annees })).cout)).toEqual([3, 7, 9, 10]);
    const M = { de: "planches", vers: "fer" };
    expect(faire(temps("transmute", { matiere: M, livres: 1000 })).cout).toBe(10);
    expect(refus(temps("rewind", { rounds: 2 }))).toEqual({ raison: "trop_loin" });
    expect(refus(temps("age", {}))).toEqual({ raison: "il_manque", quoi: "annees" });
    expect(refus(temps("transmute", { matiere: { de: "fer", vers: "fer" }, livres: 50 }))).toEqual({ raison: "matiere_interdite" });
    for (const p of ["rewind", "transmute"]) expect(spellSummary(zEffectsBlockData.parse(faire(temps(p, p === "transmute" ? { matiere: M, livres: 50 } : {})).effects)).genre).toBe("world");
  });

  it("une boule de feu de 1 500 m lancée de l'horizon : 23 points", () => {
    expect(faire({ ...BLESSER_FEU, zone: { forme: "sphere", taille: 1500 }, portee: "horizon" }).cout).toBe(23);
  });

  it("chaque réglage se paie, et le détail le dit", () => {
    expect(faire({ ...BLESSER_FEU, cible: "touch" }).cout).toBe(3);
    expect(faire({ ...BLESSER_FEU, cible: 3 }).postes).toContainEqual({ poste: "cible", points: 2 });
    expect(faire({ ...BLESSER_FEU, zone: { forme: "sphere", taille: 24 } }).cout).toBe(9);
    expect(faire({ ...BLESSER_FEU, zone: { forme: "cone", taille: 5 }, portee: "near" }).cout).toBe(4);
    expect(faire({ ...BLESSER_FEU, portee: "horizon", jet: "sure", vitesse: "reaction" }).cout).toBe(8);
    expect(faire({ ...BLESSER_FEU, tranches: 1, cible: "touch" }).cout).toBe(1);
  });

  it("un coup porte aussi un état et une poussée, que la sauvegarde épargne", () => {
    const s = faire({ ...BLESSER_FEU, elements: ["e-tout"], tranches: 1, etat: "blinded", metres: 3, duree: "minute" });
    expect(s.cout).toBe(1 + 3 + 1 + 1);
    const [jet] = s.effects.effects;
    expect(jet).toMatchObject({ action: "saving_throw", on_fail: [{ action: "deal_damage" }, { action: "apply_effect" }, { action: "move" }], on_pass: [{ action: "deal_damage" }] });
    expect(s.effects.durable_effects[0]).toMatchObject({ conditions: ["blinded"], concentration: true, repeat_save: {} });
  });

  it("ce qui ne se peut pas se refuse avec sa raison, jamais un effet raconté", () => {
    expect(refus({ ...BLESSER_FEU, pouvoir: "heal" })).toEqual({ raison: "hors_de_l_intention" });
    expect(refus({ intention: "i-heal", elements: ["e-feu"], pouvoir: "heal", tranches: 1 })).toEqual({ raison: "hors_de_l_element" });
    expect(refus({ ...BLESSER_FEU, elements: ["e-feu", "e-tout"] })).toEqual({ raison: "ne_se_melent_pas" });
    expect(refus({ ...BLESSER_FEU, tranches: undefined })).toEqual({ raison: "il_manque", quoi: "tranches" });
    expect(refus({ ...BLESSER_FEU, type: "cold" })).toEqual({ raison: "type_etranger" });
    expect(refus({ ...BLESSER_FEU, etat: "blinded", duree: "minute" })).toEqual({ raison: "etat_etranger" });
    expect(refus({ ...BLESSER_FEU, duree: "minute" })).toEqual({ raison: "duree_inutile" });
    expect(refus({ intention: "i-hinder", elements: ["e-tout"], pouvoir: "hinder", etat: "blinded" })).toEqual({ raison: "sans_duree" });
    expect(refus({ intention: "i-hinder", elements: ["e-tout"], pouvoir: "hinder", etat: "prone" })).toBeNull();
    expect(refus({ ...BOULE, jet: "attack" })).toEqual({ raison: "jet_impossible" });
    expect(refus({ ...BLESSER_FEU, intention: "e-feu" })).toEqual({ raison: "intention_inconnue", cle: "e-feu" });
  });

  it("un mélange prend sa propre nature, et reste caché tant qu'on ne l'a pas essayé", () => {
    for (const elements of [["e-feu", "e-eau"], ["e-eau", "e-feu"]]) {
      const s = faire({ ...BLESSER_FEU, elements });
      expect(s.melange).toEqual({ key: "vapeur", name: "Vapeur" });
      expect(s.effects.effects[0]).toMatchObject({ ability: "con" });
      expect(melangeCache(s, [])).toBe(true);
      expect(melangeCache(s, ["vapeur"])).toBe(false);
    }
    expect(melangeCache(faire(BLESSER_FEU), [])).toBe(false);
  });
});

describe("V5-31 — le plafond, forcer", () => {
  const lecteur = (n: Record<string, number>) => lecteurDeCompetences(CATALOGUE, Object.fromEntries(Object.entries(n).map(([k, v]) => [k, heuresPour(v)])));

  it("Feu 4 et Blesser 9 plafonnent le sort à 4 points ; un élément jamais travaillé, à 0", () => {
    const { competences } = faire(BOULE);
    expect(plafondDuSort(lecteur({ "e-feu": 4, "i-harm": 9 }), competences)).toBe(4);
    expect(plafondDuSort(lecteur({ "e-eau": 8, "i-harm": 9 }), competences)).toBe(0);
  });

  it("sous le plafond, rien ; trois au-dessus, un jet contre 10 + le coût ; six, c'est refusé", () => {
    expect(effortDuSort(4, 4)).toEqual({ geste: "libre" });
    expect(effortDuSort(7, 4)).toEqual({ geste: "forcer", de: 3, dd: 17 });
    expect(effortDuSort(9, 4)).toEqual({ geste: "forcer", de: 5, dd: 19 });
    expect(effortDuSort(10, 4)).toEqual({ geste: "refus", de: 6 });
  });

  it("le contrecoup vient du ruleset, et lit le dépassement", () => {
    expect(contrecoup(CATALOGUE, 3)).toMatchObject({ effects: [{ action: "roll_table" }], refs: { overcast: 3 } });
    expect(contrecoup(CATALOGUE, 0)?.refs).toEqual({ overcast: 1 });
    expect(contrecoup([], 3)).toBeNull();
  });

  it("un coût vaut le niveau de sort qu'il égale", () => {
    expect([1, 2, 4, 5, 8, 13, 40].map(niveauDuCout)).toEqual([0, 1, 2, 3, 5, 9, 9]);
  });

  it("la magie d'essai suit le schéma des fiches", () => {
    for (const x of CATALOGUE) expect(zMagieDeCompetence.safeParse(x.magic).error, x.key).toBeUndefined();
  });
});
