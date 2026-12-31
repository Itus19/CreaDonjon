import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import { parseFormula } from "../formula/parser";
import { langueTiree } from "../worldgen/langue";
import { zActionsBlockData, zStatBlockBlockData, type StatBlockBlockData } from "../schemas/rule-blocks";
import { zCreatureTemplateBlockData } from "../schemas/rule-blocks/creatureTemplate";
import { actionDeFiche } from "./actionDeCreature";
import { npcSaveActionFromAction } from "./actionsDeSauvegarde";
import { assembler, cleDAssemblage, convient, lireLaCleDAssemblage, nomPropreDeCreature, tirerDesPieces, type CreatureEnBlocs, type FicheDAssemblage } from "./assemblerCreature";
import { nombresDeLaCreature } from "./creatureSansClasse";
import { regenerationDesTraits } from "./legendaires";
import { attaquesDeLaFiche } from "./multiattaque";
import { nomComplet, nomDeLAssemblage } from "@/src/i18n/creatureAssembleeFr";

/** V5-44 — le loup du SRD 5.2.1 ; les fiches d'essai ne sont pas celles du ruleset. */
const bloc: StatBlockBlockData = {
  size: "Medium", creature_type: "Beast", armor_class: 12, hit_points: 11, hit_dice: "2d8 + 2", speed: { walk: { value: 12, unit: "m" } },
  abilities: { str: 14, dex: 15, con: 12, int: 3, wis: 12, cha: 6 }, challenge_rating: 0.25, proficiency_bonus: 2,
};
const loup: CreatureEnBlocs = {
  bloc,
  actions: { actions: [{ name: "Morsure", description: "Corps à corps : +4, allonge 1,50 m. Touché : 5 (1d6 + 2) dégâts perforants." }] },
  traits: { traits: [{ name: "Tactique de meute", description: "…" }] },
};
const piece = (p: Partial<FicheDAssemblage> & Pick<FicheDAssemblage, "key">): FicheDAssemblage => ({ kind: "elite", name: p.key, epithet: { m: p.key, f: `${p.key}e` }, weight: 1, challenge_steps: 1, ...p });
const ancien = piece({ key: "ancien", kind: "template", hit_points: { mult: 2 }, attack: 2, damage: 1, save_dc: 2, armor_class: 1, abilities: { con: 4 }, challenge_steps: 2 });
const enflamme = piece({
  key: "enflamme", groups: ["element"], damage_immunities: ["fire"], values: { burn: parseFormula("{tier}d6") }, extra_damage: [{ dice: { op: "ref", name: "burn" }, type: "fire" }],
  traits: [{ name: "Pelage de braise", description: "Sa morsure inflige {burn} dégâts de feu de plus." }],
});
const souffle = piece({
  key: "souffleur", groups: ["element"],
  actions: [{ id: "souffle", name: "Souffle", description: "Dextérité : DD {dd}.", play: { cost: "action", usage: { kind: "recharge", min: 5, max: 6 }, targets: { kind: "area", area: { shape: "cone", size: 4.5, origin: "self" } }, effects: [{ action: "saving_throw", who: "target", ability: "dex", dc: { op: "ref", name: "dd" }, on_fail: [{ action: "deal_damage", who: "target", amount: parseFormula("3d6"), damage_type: "cold" }], on_pass: [] }] } }],
  values: { dd: parseFormula("8 + {prof} + {con.mod}") },
});
const regenerant = piece({ key: "regenerant", fits: { not_types: ["construct"] }, values: { heal: parseFormula("5 * {tier}") }, traits: [{ id: "regeneration", name: "Régénération", description: "Elle récupère {heal} PV au début de son tour si elle a au moins 1 point de vie." }] });
const volante = piece({ key: "ailee", fits: { needs: ["no_fly"] }, speed: { gains: { fly: { value: 18, unit: "m" } } } });
const geant = piece({ key: "geant", kind: "template", size: 1, speed: { mult: 1.25 } });
const fiches = [ancien, enflamme, souffle, regenerant, volante, geant];
const attaque = (c: CreatureEnBlocs) => attaquesDeLaFiche(c.actions!.actions.map(actionDeFiche)).attaques[0]!;

describe("l'assembleur de créatures (§9)", () => {
  it("un loup ancien et enflammé a les points de vie du gabarit et brûle à la touche", () => {
    const c = assembler(loup, [enflamme, ancien]);
    expect(c.bloc).toMatchObject({ hit_points: 22, armor_class: 13, challenge_rating: 2, xp: 450, damage_immunities: ["fire"], hit_dice: "4d8 + 2" });
    expect(attaque(c)).toMatchObject({ attackBonus: 6, damage: [{ count: 1, faces: 6, bonus: 3, type: "piercing" }, { count: 1, faces: 6, bonus: 0, type: "fire" }] });
    // Le texte dit les mêmes nombres que le moteur.
    expect(c.actions!.actions[0]!.description).toBe("Corps à corps : +6, allonge 1,50 m. Touché : 6 (1d6 + 3) dégâts perforants. En plus : 3 (1d6) dégâts de feu.");
    expect(c.traits!.traits.map((t) => t.name)).toEqual(["Tactique de meute", "Pelage de braise"]);
    expect(c.traits!.traits[1]!.description).toBe("Sa morsure inflige 3 (1d6) dégâts de feu de plus.");
    // Le danger du monde sans classes le voit.
    expect(nombresDeLaCreature(c.bloc, c.actions).degatsParRound).toBeGreaterThan(nombresDeLaCreature(bloc, loup.actions).degatsParRound);
    expect(zStatBlockBlockData.safeParse(c.bloc).success && zActionsBlockData.safeParse(c.actions).success).toBe(true);
  });
  it("la base n'est pas modifiée, et sans pièce rien ne change", () => {
    const avant = structuredClone(loup);
    assembler(loup, fiches);
    expect(loup).toEqual(avant);
    expect(assembler(loup, [])).toBe(loup);
  });
  it("ce qu'une pièce ajoute se joue : un souffle à son DD, une régénération", () => {
    const c = assembler(loup, [ancien, souffle, regenerant]);
    // Le DD se compte sur les nombres de la base : 8 + 2 + 1.
    expect(npcSaveActionFromAction(actionDeFiche(c.actions!.actions[1]!))).toMatchObject({ ability: "dex", dc: 11, failDamage: { count: 3, faces: 6, type: "cold" } });
    expect(c.actions!.actions[1]!.description).toBe("Dextérité : DD 11.");
    expect(regenerationDesTraits(c.traits!.traits.map((t) => ({ ...t, text: t.description })))).toMatchObject({ brique: { amount: { op: "num", value: 5 } }, auMoinsUnPv: true });
  });
  it("une attaque de plus : la multiattaque naît, ou s'allonge", () => {
    const vif = piece({ key: "vif", extra_attack: true });
    const compte = (c: CreatureEnBlocs) => attaquesDeLaFiche(c.actions!.actions.map(actionDeFiche)).multiattaque?.options[0]?.steps[0]?.count;
    const une = assembler(loup, [vif]);
    expect(compte(une)).toBe(2);
    expect(nombresDeLaCreature(une.bloc, une.actions).degatsParRound).toBe(11);
    expect(compte(assembler(une, [piece({ key: "vif2", extra_attack: true })]))).toBe(3);
  });
  it("la taille, la vitesse et les sauvegardes suivent", () => {
    const c = assembler(loup, [geant, volante, piece({ key: "beni", saves: 2 })]).bloc;
    expect(c.size).toBe("Large");
    expect(c.speed).toMatchObject({ walk: { value: 15 }, fly: { value: 18 } });
    expect(c.saving_throws).toContainEqual({ ability: "dex", bonus: 4 });
  });
});

describe("le tirage et la clé", () => {
  const tirer = (graine: number) => tirerDesPieces(loup, fiches, new SeededRng(graine)).map((p) => p.key);
  it("la même graine donne la même créature, et l'ordre des fiches n'y change rien", () => {
    for (let g = 0; g < 50; g++) {
      expect(tirer(g)).toEqual(tirer(g));
      expect(tirerDesPieces(loup, [...fiches].reverse(), new SeededRng(g)).map((p) => p.key)).toEqual(tirer(g));
    }
    expect(new Set(Array.from({ length: 50 }, (_, g) => tirer(g).join())).size).toBeGreaterThan(8);
  });
  it("jamais deux fiches d'un même groupe, ni une fiche qui ne va pas à la base ou au lieu", () => {
    for (let g = 0; g < 200; g++) {
      const cles = tirer(g);
      expect(cles.includes("enflamme") && cles.includes("souffleur")).toBe(false);
      expect(cles.length).toBeGreaterThanOrEqual(2);
      expect(cles.length).toBeLessThanOrEqual(4);
      expect(tirerDesPieces(loup, fiches, new SeededRng(g), { poids: (f) => (f.key === "ancien" ? 0 : f.weight) }).map((p) => p.key)).not.toContain("ancien");
    }
    expect(convient(regenerant, { ...loup, bloc: { ...bloc, creature_type: "Construct" } })).toBe(false);
    expect(convient(volante, { ...loup, bloc: { ...bloc, speed: { fly: { value: 9, unit: "m" } } } })).toBe(false);
  });
  it("la clé est la recette", () => {
    const cle = cleDAssemblage("wolf", ["gabarit-ancien", "elite-enflamme"]);
    expect(cle).toBe("wolf--gabarit-ancien--elite-enflamme");
    expect(lireLaCleDAssemblage(cle)).toEqual({ base: "wolf", pieces: ["gabarit-ancien", "elite-enflamme"] });
    for (const fausse of ["wolf", "giant-wolf-spider", "wolf--", "wolf--a--a", "--a", "w--a--b--c--d--e"]) expect(lireLaCleDAssemblage(fausse)).toBeNull();
  });
  it("le nom s'accorde, et le nom propre vient de la langue du pays", () => {
    const e = [{ m: "ancien", f: "ancienne" }, { m: "enflammé", f: "enflammée" }];
    expect(nomDeLAssemblage("Loup", e)).toBe("Loup ancien et enflammé");
    expect(nomDeLAssemblage("Goule", e)).toBe("Goule ancienne et enflammée");
    const langue = langueTiree(new SeededRng(3));
    const nom = nomPropreDeCreature(langue, new SeededRng(7));
    expect(nom).toBe(nomPropreDeCreature(langue, new SeededRng(7)));
    expect(nomComplet(nom, "Loup ancien")).toBe(`${nom}, loup ancien`);
  });
  it("une fiche mal écrite est refusée", () => {
    expect(zCreatureTemplateBlockData.safeParse({ kind: "elite", epithet: { m: "a", f: "a" }, weight: 1, challenge_steps: 0, hp: 3 }).success).toBe(false);
  });
});
