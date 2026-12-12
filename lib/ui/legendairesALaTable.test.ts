import { describe, expect, it } from "vitest";
import { legendairesDeLaLigne, legendairesDuProfil, pastilles, usagesApresLegendaire } from "./legendairesALaTable";

// Le dragon rouge adulte du SRD 5.2.1 (anglais), tel que l'import le garde.
const REND = { name: "Rend", text: "Melee Attack Roll: +14, reach 10 ft. Hit: 17 (2d8 + 8) Slashing damage plus 7 (2d6) Fire damage." };
const SPELLCASTING = {
  name: "Spellcasting",
  text: "The dragon casts one of the following spells, requiring no Material components and using Charisma as the spellcasting ability (spell save DC 18): At Will: Command (level 2 version), Detect Magic, Scorching Ray. 1/Day: Fireball",
};
const POUNCE = { name: "Pounce", text: "The dragon moves up to half its Speed, and it makes one Rend attack." };
const FIERY_RAYS = { name: "Fiery Rays", text: "The dragon uses Spellcasting to cast Scorching Ray. The dragon can't take this action again until the start of its next turn." };
const DISRUPT = {
  name: "Disrupt Life",
  text: "Constitution Saving Throw: DC 20, each creature that isn't an Undead in a 20-foot Emanation originating from the lich. Failure: 31 (9d6) Necrotic damage. Success: Half damage.",
};
const WING = { name: "Wing Attack (Costs 2 Actions)", text: "The dragon beats its wings." };
const LR = { name: "Legendary Resistance (3/Day, or 4/Day in Lair)", text: "If the dragon fails a saving throw, it can choose to succeed instead." };

describe("V4-115 — la créature légendaire à l'écran d'initiative (esquisse A)", () => {
  it("dit le budget, les Résistances, et ce que chaque rangée jouera", () => {
    const l = legendairesDeLaLigne({ actions: [REND, SPELLCASTING], legendaires: [POUNCE, FIERY_RAYS, DISRUPT, WING], traits: [LR], resourcesUsed: { "legendary-resistance": 1 } })!;
    expect(l.budget).toBe(3);
    expect(l.restant).toBe(3);
    expect(l.resistance).toEqual({ max: 3, reste: 2 });
    const [pounce, rays, disrupt, wing] = l.actions;
    expect(pounce!.jeu).toEqual({ kind: "attaque", attaques: [{ nom: "Rend", touche: 14, degats: "2d8 + 8 slashing + 2d6 fire" }] });
    expect(rays!.jeu).toEqual({ kind: "sort", cle: "scorching-ray" });
    expect(disrupt!.jeu).toMatchObject({ kind: "sauvegarde", dd: 20 });
    expect(wing!.jeu).toEqual({ kind: "geste" });
    expect(wing!.cout).toBe(2);
  });

  it("une action verrouillée ou trop chère pour le budget restant se grise", () => {
    const apres = usagesApresLegendaire({}, FIERY_RAYS);
    expect(apres).toEqual({ "legendary-actions": 1, "legendary-lock:fiery-rays": 1 });
    const l = legendairesDeLaLigne({ actions: [REND, SPELLCASTING], legendaires: [POUNCE, FIERY_RAYS, WING], traits: [], resourcesUsed: { ...apres, "legendary-actions": 2 } })!;
    expect(l.restant).toBe(1);
    expect(l.actions.map((a) => [a.verrouillee, a.possible])).toEqual([
      [false, true],
      [true, false],
      [false, false],
    ]);
    expect(l.resistance).toBeNull();
  });

  it("rien pour une créature ordinaire ; les pastilles pleines disent ce qui reste", () => {
    expect(legendairesDeLaLigne({ actions: [REND], legendaires: [], traits: [], resourcesUsed: null })).toBeNull();
    expect(pastilles(2, 3)).toBe("◆◆◇");
    expect(pastilles(0, 3)).toBe("◇◇◇");
  });

  it("sans fiche dépliée, le profil du combat et les usages de la ligne donnent les pastilles", () => {
    expect(legendairesDuProfil({ budget: 3, resistance: 3 }, { "legendary-actions": 1, "legendary-resistance": 2 })).toMatchObject({ budget: 3, restant: 2, resistance: { max: 3, reste: 1 } });
    expect(legendairesDuProfil(undefined, {})).toBeNull();
  });

  it("dans son antre (bouton « Antre »), le budget et les Résistances d'antre jouent", () => {
    const profil = { budget: 3, resistance: 3, antre: { budget: 4, resistance: 4 } };
    expect(legendairesDuProfil(profil, {})).toMatchObject({ budget: 3, aUnAntre: true, resistance: { max: 3 } });
    expect(legendairesDuProfil(profil, { "legendary-actions": 3 }, ["dans_son_antre"])).toMatchObject({ budget: 4, restant: 1, resistance: { max: 4, reste: 4 } });
    expect(legendairesDuProfil({ budget: 3, resistance: null }, {})).toMatchObject({ aUnAntre: false });
  });
});
