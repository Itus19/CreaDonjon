import { describe, expect, it } from "vitest";
import { npcAttackFromText } from "@/src/core/rules/npcRolls";
import { sauvegardeALaTouche } from "@/src/core/rules/sauvegardeALaTouche";

/** V4-138 — la sauvegarde qu'une attaque de créature impose à la touche, lue pour la table. Textes du SRD 5.2.1. */
describe("V4-138 — la sauvegarde à la touche d'une attaque de créature", () => {
  it("un état sur un échec, lu dans le texte de l'action", () => {
    const a = npcAttackFromText({ name: "Sting", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 4 (1d4 + 2) Piercing damage. Constitution Saving Throw: DC 12. Failure: The target has the Poisoned condition." });
    expect(sauvegardeALaTouche(a?.onHit)).toMatchObject({ ability: "con", dc: 12, echec: { etats: ["poisoned"], degats: [] } });
  });

  it("des dégâts sur un échec, avec leur type", () => {
    const s = sauvegardeALaTouche([
      { action: "saving_throw", who: "target", ability: "con", dc: { op: "num", value: 11 }, on_fail: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 2, faces: 8 }, damage_type: "poison" }] },
    ]);
    expect(s).toEqual({ ability: "con", dc: 11, echec: { degats: [{ formule: { op: "dice", count: 2, faces: 8 }, type: "poison" }], etats: [] }, reussite: { degats: [], etats: [] } });
  });

  it("rien sans sauvegarde, ou si le DD n'est pas un nombre", () => {
    expect(sauvegardeALaTouche(undefined)).toBeNull();
    expect(sauvegardeALaTouche([{ action: "apply_condition", who: "target", key: "prone" }])).toBeNull();
    expect(sauvegardeALaTouche([{ action: "saving_throw", who: "target", ability: "con", dc: { op: "dice", count: 1, faces: 20 }, on_fail: [] }])).toBeNull();
  });
});
