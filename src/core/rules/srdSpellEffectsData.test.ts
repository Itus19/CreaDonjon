import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseFormula } from "../formula";
import { zScalingBlockData } from "../schemas/rule-blocks/blocks";
import { effectsV1ToV2, zEffectV1 as zEffectData } from "./spellForm";
import { spellGenre } from "./spellCast";
import { zEffectsBlockData } from "../schemas/rule-blocks/spellBlocks";

/**
 * V3.2-213 — `data/srd/spell-effects-2024.json` est de la DONNÉE écrite à la
 * main (ADR 0059). L'import l'arrête aussi sur une faute ; ce test la voit
 * en quelques millisecondes, sans base.
 */
type Saisie = { _regle?: string; effect?: Record<string, unknown>; payload?: unknown; scaling?: Record<string, string> };
const RAW = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, Saisie | string[]>;
const SAISIES = Object.entries(RAW).filter((e): e is [string, Saisie] => !e[0].startsWith("_"));

function spellKeys(file: string): Set<string> {
  const data = JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${file}`), "utf-8")) as { Spells: { index: string }[] };
  return new Set(data.Spells.map((s) => s.index));
}
const SPELLS_2024 = new Set([...spellKeys("srd-2014.json"), ...spellKeys("srd-2024.json")]);

const effetDe = (s: Saisie) => {
  const { formula, ...rest } = s.effect ?? {};
  return { id: "e1", ...rest, ...(typeof formula === "string" ? { formula: parseFormula(formula) } : {}) };
};

describe("les briques des sorts SRD 2024 écrites à la main", () => {
  it.each(SAISIES)("%s : le sort existe, l'effet et la montée en puissance sont valides", (key, saisie) => {
    expect(SPELLS_2024.has(key), `sort inconnu ${key}`).toBe(true);
    expect(saisie._regle).toBeTruthy();
    // V4-151 : une charge déjà en forme 2 (`payload`), que la forme 1 ne sait pas dire (le seuil de points de vie).
    if (saisie.payload !== undefined) expect(zEffectsBlockData.safeParse(saisie.payload).success).toBe(true);
    else expect(zEffectData.safeParse(effetDe(saisie)).success).toBe(true);
    if (saisie.scaling) {
      for (const f of Object.values(saisie.scaling)) parseFormula(f);
      expect(zScalingBlockData.safeParse({ axis: "slot_level", base: 1, rule: null, table: saisie.scaling }).success).toBe(true);
    }
  });

  it("chaque sort a le genre que le moteur sait jouer", () => {
    const genres = Object.fromEntries(SAISIES.map(([k, s]) => [k, spellGenre(s.payload !== undefined ? zEffectsBlockData.parse(s.payload) : effectsV1ToV2({ effects: [effetDe(s)] }))]));
    expect(genres).toEqual({ "chromatic-orb": "attack", "false-life": "temp_hp", "detect-magic": "detect", elementalism: "described", mending: "world", "glyph-of-warding": "world", "misty-step": "teleport", "dimension-door": "teleport", thunderwave: "save", "water-breathing": "buff", "feather-fall": "buff", "water-walk": "buff", "power-word-heal": "heal", "power-word-kill": "threshold", "power-word-stun": "threshold",
      // V4-112 : révéler, relever un mort, mettre fin à un effet.
      "detect-evil-and-good": "detect",
      "detect-poison-and-disease": "detect",
      revivify: "raise",
      "raise-dead": "raise",
      resurrection: "raise",
      "true-resurrection": "raise",
      "dispel-magic": "end_effect",
      "remove-curse": "end_effect",
      "greater-restoration": "end_effect",
      "lesser-restoration": "end_effect", command: "save", suggestion: "save", confusion: "save", "dominate-beast": "save", "dominate-person": "save", "dominate-monster": "save",
      // V4-116 : le monde répond (objet, illusion, voyage lointain).
      knock: "world", "arcane-lock": "world", "minor-illusion": "world", "silent-image": "world", "major-image": "world", teleport: "world", "plane-shift": "world", "word-of-recall": "world", "teleportation-circle": "world", "transport-via-plants": "world", "hallucinatory-terrain": "world",
      // V4-192 : les sorts de classe des niveaux 0 à 3 qui restaient.
      bless: "buff", "shield-of-faith": "buff", "purify-food-and-drink": "described", aid: "buff", "protection-from-poison": "buff", "locate-object": "described", "create-food-and-water": "described", "zone-of-truth": "described", heroism: "buff", "magic-weapon": "buff", "protection-from-evil-and-good": "buff", longstrider: "buff", barkskin: "buff", darkvision: "buff", "protection-from-energy": "buff", jump: "described", alarm: "described", goodberry: "described", "speak-with-animals": "described", "animal-messenger": "described", "find-traps": "described", "locate-animals-or-plants": "described", nondetection: "described", "plant-growth": "described", "speak-with-plants": "described",
      // V4-194 : les sorts de classe des niveaux 0 à 3 des autres listes.
      "dancing-lights": "described", "druidcraft": "described", "mage-hand": "described", "message": "described", "prestidigitation": "described", "comprehend-languages": "described", "create-or-destroy-water": "described", "disguise-self": "described", "floating-disk": "described", "illusory-script": "described", "unseen-servant": "described", "arcanists-magic-aura": "described", "augury": "described", "gentle-repose": "described", "magic-mouth": "described", "rope-trick": "described", "clairvoyance": "described", "meld-into-stone": "described", "phantom-steed": "described", "sending": "described", "speak-with-dead": "described", "tiny-hut": "described", "tongues": "described", "guidance": "buff", "light": "buff", "resistance": "buff", "sorcerous-burst": "attack", "starry-wisp": "attack", "thaumaturgy": "buff", "bane": "save", "color-spray": "save", "dissonant-whispers": "save", "expeditious-retreat": "buff", "faerie-fire": "save", "hideous-laughter": "save", "ice-knife": "attack", "mage-armor": "buff", "ray-of-sickness": "attack", "sanctuary": "buff", "blindness-deafness": "save", "blur": "buff", "calm-emotions": "save", "continual-flame": "buff", "detect-thoughts": "described", "enhance-ability": "buff", "enlarge-reduce": "buff", "enthrall": "save", "invisibility": "buff", "levitate": "buff", "mind-spike": "save", "phantasmal-force": "save", "ray-of-enfeeblement": "save", "spider-climb": "buff", "warding-bond": "buff", "beacon-of-hope": "buff", "bestow-curse": "save", "fear": "save", "fly": "buff", "haste": "buff", "hypnotic-pattern": "save", "slow": "save",
      // V4-195 : les sorts écrits en complément.
      "see-invisibility": "buff", "alter-self": "buff", shillelagh: "buff", "spare-the-dying": "threshold", "mirror-image": "buff", blink: "buff", "true-strike": "weapon_attack" });
  });
});
