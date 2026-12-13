import { describe, expect, it } from "vitest";
import { npcSaveActionFromAction, npcSaveActionFromText } from "./actionsDeSauvegarde";

/**
 * V4-176 — les actions à sauvegarde qui effraient avec une sauvegarde répétée
 * (Effroi du quasit, Visage troublant du doppelganger), lues seulement quand
 * l'appelant sait tenir l'état par un effet qui dure (le tour solo des PNJ).
 */

const EFFROI =
  "Wisdom Saving Throw: DC 10, one creature within 20 feet. Failure: The target has the Frightened condition. At the end of each of its turns, the target repeats the save, ending the effect on itself on a success. After 1 minute, it succeeds automatically.";
const VISAGE =
  "Wisdom Saving Throw: DC 12, each creature in a 15-foot Emanation originating from the doppelganger that can see the doppelganger. Failure: The target has the Frightened condition and repeats the save at the end of each of its turns, ending the effect on itself on a success. After 1 minute, it succeeds automatically.";
const GEMISSEMENT =
  "Wisdom Saving Throw: DC 13, each creature in a 60-foot Emanation originating from the cloaker. Failure: The target has the Frightened condition until the end of the cloaker's next turn. Success: The target is immune to this cloaker's Moan for the next 24 hours.";
const BASILIC =
  "Constitution Saving Throw: DC 12, each creature in a 30-foot Cone. If the basilisk sees its reflection in the Cone, the basilisk must make this save. First Failure: The target has the Restrained condition and repeats the save at the end of its next turn if it is still Restrained, ending the effect on itself on a success. Second Failure: The target has the Petrified condition instead of the Restrained condition.";

describe("V4-176 — la sauvegarde répétée, sur demande", () => {
  it("sans l'option, rien ne change : l'état qui dure n'est pas lu", () => {
    expect(npcSaveActionFromText({ name: "Scare (1/Day)", text: EFFROI })).toBeNull();
    expect(npcSaveActionFromAction({ name: "Scare (1/Day)", text: EFFROI })).toBeNull();
  });
  it("avec l'option, l'état et sa sauvegarde répétée", () => {
    expect(npcSaveActionFromText({ name: "Scare (1/Day)", text: EFFROI }, { repetee: true })).toMatchObject({ ability: "wis", dc: 10, zone: null, failCondition: "frightened", repetee: true });
    expect(npcSaveActionFromAction({ name: "Unsettling Visage (Recharge 6)", text: VISAGE }, { repetee: true })).toMatchObject({
      ability: "wis",
      dc: 12,
      zone: { shape: "emanation", origin: "self" },
      failCondition: "frightened",
      repetee: true,
    });
  });
  it("une durée en tours ou un échec en deux temps restent refusés", () => {
    expect(npcSaveActionFromText({ name: "Moan", text: GEMISSEMENT }, { repetee: true })).toBeNull();
    expect(npcSaveActionFromText({ name: "Petrifying Gaze", text: BASILIC }, { repetee: true })).toBeNull();
  });
});
