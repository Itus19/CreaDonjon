import { describe, expect, it } from "vitest";
import { zRollOption, zRollOptionsBlockData, type RollOption } from "@/src/core/schemas/rule-blocks/rollOptions";
import { GESTES, avecDemande, avecJet, avecNiveaux, erreursDesOptions, jetsPermis, optionNeuve, reponsesDeLaFiche, utilisationsDeLaFiche } from "./optionsAuJetEditeur";

const utilisations = [{ id: "frappe-de-braise" }];
const nommee = (o: RollOption): RollOption => ({ ...o, label: { fr: "Frappe de braise" } });

describe("V4-211 : saisir une option au jet", () => {
  it("une option neuve joue l'utilisation de la fiche, et sera valide dès qu'elle a un nom", () => {
    const o = optionNeuve([], utilisations);
    expect(o.asks).toEqual({ kind: "activation", activation: "frappe-de-braise" });
    expect(erreursDesOptions([o], utilisations)).toEqual(["sansNom"]);
    expect(erreursDesOptions([nommee(o)], utilisations)).toEqual([]);
    expect(zRollOptionsBlockData.safeParse({ options: [nommee(o), nommee(optionNeuve([o], []))] }).success).toBe(true);
  });
  it("changer de geste donne toujours une option valide, quel que soit le geste", () => {
    const depart = avecNiveaux(avecJet(avecJet(nommee(optionNeuve([], utilisations)), "weapon_attack"), "spell_save"), { max_level: 5 });
    expect(depart.spell).toEqual({ max_level: 5 });
    for (const gesture of GESTES) {
      const o = avecDemande({ ...depart, after: "brutal_strike" }, { kind: "gesture", gesture });
      expect(o.rolls.every((r) => jetsPermis(o.asks).includes(r))).toBe(true);
      expect(zRollOption.safeParse(o).success, gesture).toBe(true);
    }
  });
  it("retirer la dernière borne de niveau enlève le filtre, une école se garde", () => {
    const o: RollOption = { ...nommee(optionNeuve([], [])), rolls: ["spell_save"], asks: { kind: "gesture", gesture: "sculpt_spell" }, spell: { min_level: 1 } };
    expect(avecNiveaux(o, { min_level: undefined }).spell).toBeUndefined();
    expect(avecNiveaux({ ...o, spell: { min_level: 1, schools: ["Evocation"] } }, { min_level: undefined }).spell).toEqual({ schools: ["Evocation"] });
  });
  it("signale une utilisation retirée de la fiche et une option sans jet", () => {
    const o = nommee(optionNeuve([], utilisations));
    expect(erreursDesOptions([o], [])).toEqual(["utilisationInconnue"]);
    expect(erreursDesOptions([avecJet(o, "weapon_attack")], utilisations)).toEqual(["sansJet"]);
  });
  it("lit les utilisations et les réponses de la fiche en cours de saisie", () => {
    const blocs = [
      { block_type: "activation", data: { activations: [{ id: "a", label: { fr: "Souffle" } }] } },
      { block_type: "choices", data: { grants: [{ id: "voie", label: { fr: "Voie" }, from: { kind: "option", options: [{ id: "feu", label: { fr: "Feu" } }] } }, { id: "s", label: {}, from: { kind: "spell" } }] } },
    ];
    expect(utilisationsDeLaFiche(blocs)).toEqual([{ id: "a", label: "Souffle" }]);
    expect(reponsesDeLaFiche(blocs)).toEqual([{ id: "feu", label: "Feu" }]);
    expect(utilisationsDeLaFiche([])).toEqual([]);
  });
});
