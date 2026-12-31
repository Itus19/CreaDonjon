import { describe, expect, it } from "vitest";
import { jeuDuTexte } from "@/src/core/rules/actionDeCreature";
import { vitessesDuTexte } from "@/src/core/rules/vitessesCreature";
import type { StatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import { usageEnMots, vueCreature } from "./ficheCreature";

const stat: StatBlockBlockData = {
  size: "Huge",
  creature_type: "Dragon (Chromatic)",
  alignment: "Chaotic Evil",
  armor_class: 19,
  hit_points: 256,
  hit_dice: "19d12",
  speed: vitessesDuTexte({ walk: "40 ft.", climb: "40 ft.", fly: "80 ft." }),
  abilities: { str: 27, dex: 10, con: 25, int: 16, wis: 13, cha: 23 },
  saving_throws: [{ ability: "dex", bonus: 6 }],
  senses: { blindsight: "60 ft., Darkvision 120 ft.", passive_perception: "23" },
  languages: "Common, Draconic",
  challenge_rating: 17,
  proficiency_bonus: 6,
  xp: 18000,
};
const brut = [
  { name: "Multiattack", text: "The dragon makes three Rend attacks." },
  { name: "Rend", text: "Melee Attack Roll: +14, reach 10 ft. Hit: 13 (1d10 + 8) Slashing damage plus 5 (2d4) Fire damage." },
  { name: "Fire Breath (Recharge 5-6)", text: "Dexterity Saving Throw: DC 21, each creature in a 60-foot Cone. Failure: 59 (17d6) Fire damage. Success: Half damage." },
  { name: "Parry", text: "The dragon adds 2 to its AC against one melee attack that would hit it." },
];
const voisines = brut.map((b) => ({ id: b.name.split(" ")[0]!.toLowerCase(), name: b.name }));
const actions = {
  actions: brut.map((b, i) => ({ id: voisines[i]!.id, name: b.name, description: b.text, play: jeuDuTexte(b, voisines, i === 3 ? "reaction" : "action") })),
};

describe("la vue de la fiche de créature (V4-60, esquisse E)", () => {
  const v = vueCreature({ statBlock: stat, actions, traits: { traits: [{ name: "Legendary Resistance (3/Day, or 4/Day in Lair)", description: "…" }] } });

  it("met l'identité en puces et les chiffres en ligne", () => {
    expect(v.puces.map((p) => p.texte)).toEqual(["Dragon", "Très grand", "Chaotique mauvais", "FP 17 · 18\u202f000 PX"]);
    expect(v.vitesse).toBe("12 m, escalade 12 m, vol 24 m");
    expect(v.caracteristiques.map((l) => l.libelle)).toEqual(["Valeur", "Mod.", "Sauv."]);
    expect(v.caracteristiques[2]!.valeurs[1]).toBe("+6");
    expect(v.pucesSecondaires).toContain("Vue aveugle 18 m, vision dans le noir 36 m");
  });

  it("dans un jeu sans classes, le danger remplace le FP : face au personnage, puis en nombres (V5-43)", () => {
    const puces = (danger: StatBlockBlockData["danger"]) => vueCreature({ statBlock: { ...stat, danger } }).puces.map((p) => p.texte).slice(3);
    expect(puces({ attack: 14, damage_per_round: 55, face: { danger: "deadly", against: "Aldric", falls_in: 24, fells_in: 1 } })).toEqual(["Pour Aldric : danger mortel", "Tombe en 24 rounds, l'emporte en 1 round", "55 dégâts par round, +14 pour toucher"]);
    expect(puces({ attack: 0, damage_per_round: 0, face: { danger: "harmless", against: null, falls_in: null, fells_in: null } })).toEqual(["Pour le groupe : sans danger", "0 dégâts par round, +0 pour toucher"]);
  });

  it("une carte par action, groupée par moment, avec ses chiffres et son usage", () => {
    expect(v.groupes.map((g) => g.cle)).toEqual(["action", "reaction"]);
    const [multi, saignee, souffle] = v.groupes[0]!.cartes;
    expect(multi!.chiffres[0]).toEqual({ libelle: "Enchaîne", valeur: "3 × Rend" });
    expect(saignee!.etiquette).toBe("action · corps à corps 3 m");
    expect(saignee!.chiffres).toEqual([{ libelle: "Touche", valeur: "+14" }, { valeur: "1d10 + 8", suite: "tranchants" }, { valeur: "2d4", suite: "de feu" }]);
    expect(saignee!.jets.map((j) => j.formule)).toEqual(["1d20+14", "1d10 + 8", "2d4"]);
    expect(souffle).toMatchObject({ nom: "Fire Breath", usage: "recharge 5-6", etiquette: "action · cône de 18 m", jouee: true });
    expect(v.groupes[1]!.cartes[0]).toMatchObject({ nom: "Parry", jouee: false });
    expect(v.traits[0]).toMatchObject({ nom: "Legendary Resistance", usage: "3 par jour (4 dans l'antre)" });
  });

  it("dit l'usage en mots", () => {
    expect(usageEnMots({ kind: "recharge", min: 6, max: 6 })).toBe("recharge 6");
    expect(usageEnMots({ kind: "per_day", times: 2 })).toBe("2 par jour");
  });

  it("met les actions légendaires en tableau, avec leur coût", () => {
    const l = vueCreature({
      statBlock: stat,
      actions,
      legendaryActions: { uses: { count: 3, lair_count: 4 }, actions: [{ name: "Wing Attack (Costs 2 Actions)", description: "The dragon beats its wings. It flies." }] },
    }).legendaires;
    expect(l).toEqual({ utilisations: "3 par round (4 dans l'antre)", lignes: [{ nom: "Wing Attack", cout: "2", effet: "The dragon beats its wings." }] });
  });
});
