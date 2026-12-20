import { describe, expect, it } from "vitest";
import { formesPermises, fuiteBrumeuseDe, lycanthropieDe, nomSansForme, utilisableDansLaForme, vraieFormeDe } from "./formesDeMonstre";
import { multiattaqueDesActions, sequenceDeMultiattaque } from "./multiattaque";
import { npcAttacks } from "./npcRolls";

const loupGarou = [
  { name: "Multiattack", text: "The werewolf makes two attacks, using Scratch or Longbow in any combination. It can replace one attack with a Bite attack." },
  { name: "Bite (Wolf or Hybrid Form Only)", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 12 (2d8 + 3) Piercing damage." },
  { name: "Scratch", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 10 (2d6 + 3) Slashing damage." },
  { name: "Longbow (Humanoid or Hybrid Form Only)", text: "Ranged Attack Roll: +4, range 150/600 ft. Hit: 11 (2d8 + 2) Piercing damage." },
  {
    name: "Shape-Shift",
    text: "The werewolf shape-shifts into a Large wolf-humanoid hybrid form or a Medium wolf, or it returns to its true humanoid form. Its game statistics, other than its size, are the same in each form.",
    play: { cost: "bonus" as const },
  },
];

describe("V4-184 — les formes d'une créature qui change de forme", () => {
  it("lit le nom d'une action sans sa mention de forme, et les formes qui la permettent", () => {
    expect(nomSansForme("Bite (Wolf or Hybrid Form Only)")).toBe("Bite");
    expect(nomSansForme("Multiattack (Vampire Form Only)")).toBe("Multiattack");
    expect(nomSansForme("Charm (Recharge 5-6)")).toBe("Charm (Recharge 5-6)");
    expect(formesPermises("Bite (Bat or Vampire Form Only)")).toEqual(["bat", "vampire"]);
    expect(formesPermises("Scratch")).toBeNull();
  });

  it("une action sans mention se joue dans toute forme ; une action marquée, seulement dans les siennes", () => {
    expect(utilisableDansLaForme("Scratch", "wolf")).toBe(true);
    expect(utilisableDansLaForme("Longbow (Humanoid or Hybrid Form Only)", "hybrid")).toBe(true);
    expect(utilisableDansLaForme("Longbow (Humanoid or Hybrid Form Only)", "wolf")).toBe(false);
    expect(utilisableDansLaForme("Bite (Wolf or Hybrid Form Only)", "humanoid")).toBe(false);
  });

  it("la vraie forme : humanoïde pour un lycanthrope, vampire pour le vampire", () => {
    expect(vraieFormeDe(loupGarou)).toBe("humanoid");
    expect(vraieFormeDe([{ name: "Shape-Shift", text: "If the vampire isn't in sunlight, it shape-shifts into a Tiny bat (Speed 5 ft., Fly Speed 30 ft.) or a Medium cloud of mist (Speed 5 ft., Fly Speed 20 ft. [hover]), or it returns to its vampire form." }])).toBe("vampire");
    expect(vraieFormeDe([{ name: "Claw", text: "Melee Attack Roll: +5" }])).toBeNull();
  });

  it("lit la lycanthropie : la forme hybride, l'animal et leurs tailles", () => {
    expect(lycanthropieDe(loupGarou)).toEqual({ nom: "Shape-Shift", bonus: true, hybride: "large", animal: { nom: "wolf", taille: "medium" } });
    expect(lycanthropieDe([{ name: "Shape-Shift", text: "The wererat shape-shifts into a Medium rat-humanoid hybrid or a Small rat, or it returns to its true humanoid form." }])).toMatchObject({ hybride: "medium", animal: { nom: "rat", taille: "small" } });
    expect(lycanthropieDe([{ name: "Shape-Shift", text: "The werebear shape-shifts into a Large bear-humanoid hybrid form or a Large bear, or it returns to its true humanoid form." }])).toMatchObject({ hybride: "large", animal: { nom: "bear", taille: "large" } });
    expect(lycanthropieDe([{ name: "Shape-Shift", text: "The imp shape-shifts to resemble a rat (Speed 20 ft.), or it returns to its true form." }])).toBeNull();
  });

  it("la multiattaque du loup-garou se lit malgré les mentions de forme, et sa séquence suit la forme tenue", () => {
    const multi = multiattaqueDesActions(loupGarou);
    expect(multi).toEqual({ options: [{ steps: [{ attacks: ["Scratch", "Longbow (Humanoid or Hybrid Form Only)"], count: 2 }] }], replace: { count: 1, with: ["Bite (Wolf or Hybrid Form Only)"] } });
    const attaques = npcAttacks(loupGarou);
    const hybride = sequenceDeMultiattaque(multi!, attaques, (a) => a.melee && utilisableDansLaForme(a.name, "hybrid"));
    expect(hybride.map((a) => a.name)).toEqual(["Bite (Wolf or Hybrid Form Only)", "Scratch"]);
    const humaine = sequenceDeMultiattaque(multi!, attaques, (a) => a.melee && utilisableDansLaForme(a.name, "humanoid"));
    expect(humaine.map((a) => a.name)).toEqual(["Scratch", "Scratch"]);
  });

  it("la multiattaque du vampire (« Vampire Form Only ») se lit, avec sa Morsure en usage", () => {
    const vampire = [
      { name: "Multiattack (Vampire Form Only)", text: "The vampire makes two Grave Strike attacks and uses Bite." },
      { name: "Grave Strike (Vampire Form Only)", text: "Melee Attack Roll: +9, reach 5 ft. Hit: 8 (1d8 + 4) Bludgeoning damage plus 7 (2d6) Necrotic damage." },
      { name: "Bite (Bat or Vampire Form Only)", text: "Constitution Saving Throw: DC 17, one creature within 5 feet that is willing or that has the Grappled, Incapacitated, or Restrained condition." },
    ];
    expect(multiattaqueDesActions(vampire)).toEqual({ options: [{ steps: [{ attacks: ["Grave Strike (Vampire Form Only)"], count: 2 }] }], uses: ["Bite"] });
  });
});

describe("fuiteBrumeuseDe (V4-184)", () => {
  const FUITE = { name: "Misty Escape", text: "If the vampire drops to 0 Hit Points outside its resting place, the vampire uses Shape-Shift to become mist (no action required). If it can't use ShapeShift, it is destroyed." };
  const FORME = { name: "Shape-Shift", text: "If the vampire isn't in sunlight or running water, it shape-shifts into a Tiny bat (Speed 5 ft., Fly Speed 30 ft.) or a Medium cloud of mist (Speed 5 ft., Fly Speed 30 ft. [hover]), or it returns to its vampire form." };
  it("le trait et la métamorphose en brume", () => {
    expect(fuiteBrumeuseDe([FUITE], [FORME])).toEqual({ nom: "Misty Escape" });
  });
  it("sans métamorphose, ou sans le trait : rien", () => {
    expect(fuiteBrumeuseDe([FUITE], [])).toBeNull();
    expect(fuiteBrumeuseDe([], [FORME])).toBeNull();
  });
});
