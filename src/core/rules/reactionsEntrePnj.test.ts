import { describe, expect, it } from "vitest";
import { paradeContreUnPnj } from "./reactionsEntrePnj";

/**
 * V4-224 — la Parade ou le Bouclier d'un PNJ touché par l'attaque d'un autre PNJ (en solo, un compagnon contre
 * un ennemi, ou l'inverse) : le moteur ne la joue que si elle fait rater le coup, comme contre le personnage.
 */
const PARADE = { name: "Parry", text: "Trigger: The knight is hit by a melee attack roll while holding a weapon. Response: The knight adds 2 to its AC against that attack, possibly causing it to miss." };
const BOUCLIER = { name: "Protective Magic (3/Day)", text: "The mage casts Shield in response to a trigger.", play: { spellcasting: { spells: [{ key: "shield" }] }, usage: { kind: "per_day", times: 3 } } };
const base = { etats: [], total: 16, naturel: 10, ca: 15, corpsACorps: true, armeEnMain: true, usagesDuBouclier: 0, reactionLibre: true };

describe("V4-224 — la Parade contre un PNJ", () => {
  it("pare le coup qu'elle fait rater (16 contre CA 15 + 2)", () => {
    expect(paradeContreUnPnj({ ...base, reactions: [PARADE] })).toMatchObject({ nom: "Parry", ca: 17, reaction: true, bouclier: null });
  });
  it("ne gaspille pas sa réaction quand le coup touche quand même", () => {
    expect(paradeContreUnPnj({ ...base, total: 19, reactions: [PARADE] })).toBeNull();
  });
  it("un critique touche quoi qu'il arrive", () => {
    expect(paradeContreUnPnj({ ...base, naturel: 20, reactions: [PARADE] })).toBeNull();
  });
  it("au corps à corps seulement, et une arme en main", () => {
    expect(paradeContreUnPnj({ ...base, corpsACorps: false, reactions: [PARADE] })).toBeNull();
    expect(paradeContreUnPnj({ ...base, armeEnMain: false, reactions: [PARADE] })).toBeNull();
  });
  it("sans réaction libre ce round, rien", () => {
    expect(paradeContreUnPnj({ ...base, reactionLibre: false, reactions: [PARADE] })).toBeNull();
  });
  it("le Bouclier en réaction : +5, contre un tir aussi, ses usages du jour comptés", () => {
    expect(paradeContreUnPnj({ ...base, total: 18, corpsACorps: false, reactions: [BOUCLIER] })).toMatchObject({ ca: 20, reaction: true, bouclier: { cle: "protective-magic", usages: 3 } });
    expect(paradeContreUnPnj({ ...base, total: 18, usagesDuBouclier: 3, reactions: [BOUCLIER] })).toBeNull();
  });
  it("son Bouclier déjà levé ce round tient sans nouvelle réaction", () => {
    expect(paradeContreUnPnj({ ...base, total: 18, reactionLibre: false, etats: ["shield_spell"], reactions: [] })).toMatchObject({ ca: 20, reaction: false });
  });
});
