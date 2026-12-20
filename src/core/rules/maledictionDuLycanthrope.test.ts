import { describe, expect, it } from "vitest";
import { cleDeMalediction, effetDeMalediction, estDejaMaudit, demandeDeMalediction, lycanthropeDevenu, maledictionALaTouche } from "./maledictionDuLycanthrope";

const MORSURE =
  "Melee Attack Roll: +7, reach 5 ft. Hit: 17 (2d12 + 4) Piercing damage. If the target is a Humanoid, it is subjected to the following effect. Constitution Saving Throw: DC 14. Failure: The target is cursed. If the cursed target drops to 0 Hit Points, it instead becomes a Werebear under the GM's control and has 10 Hit Points. Success: The target is immune to this werebear's curse for 24 hours.";

describe("V4-184 — malédiction du lycanthrope", () => {
  it("lit la Morsure de l'ours-garou", () => {
    expect(maledictionALaTouche(MORSURE)).toEqual({ ability: "con", dc: 14, devient: "Werebear", pv: 10 });
  });

  it("ignore une morsure sans malédiction", () => {
    expect(maledictionALaTouche("Melee Attack Roll: +4, reach 5 ft. Hit: 6 (1d8 + 2) Piercing damage.")).toBeNull();
  });

  it("fabrique un effet sans fin, étiqueté curse, une seule fois par sorte", () => {
    const e = effetDeMalediction({ devient: "Werebear", nom: "Malédiction de l'ours-garou", porteur: "entity:pj", source: "participant:o1", round: 2 });
    expect(e).toMatchObject({ effectId: "lycanthropie:werebear", tags: ["curse"], untilRest: false, remainingRounds: null, bearer: "entity:pj" });
    expect(estDejaMaudit([e], "entity:pj", "Werebear")).toBe(true);
    expect(estDejaMaudit([e], "entity:pj", "Werewolf")).toBe(false);
    expect(cleDeMalediction("Werewolf")).toBe("lycanthropie:werewolf");
  });

  it("V4-224 : la clé de la fiche du lycanthrope que devient le maudit", () => {
    expect(lycanthropeDevenu("lycanthropie:werebear")).toBe("werebear");
  });
});

describe("V4-224 — la sauvegarde demandée à la table contre la malédiction", () => {
  const base = { texte: MORSURE, humanoide: true, effets: [], porteur: "pj", etats: [], mordeur: { id: "o1", label: "l'ours-garou" } };
  it("un Humanoïde : Constitution DD 14 ; ratée, la malédiction ; réussie, l'immunité contre ce lycanthrope", () => {
    expect(demandeDeMalediction(base)).toEqual({
      ability: "con",
      dc: 14,
      effect: {
        on_fail: { damage: 0, conditions: [] },
        on_success: { damage: 0, conditions: ["immunise:lycanthropie:werebear:o1"] },
        malediction: { devient: "Werebear", nom: "Malédiction du lycanthrope (l'ours-garou)", source: "participant:o1" },
      },
    });
  });
  it("rien pour une cible qui n'est pas humanoïde, déjà maudite ou immunisée", () => {
    expect(demandeDeMalediction({ ...base, humanoide: false })).toBeNull();
    expect(demandeDeMalediction({ ...base, effets: [{ effectId: "lycanthropie:werebear", bearer: "pj" }] })).toBeNull();
    expect(demandeDeMalediction({ ...base, etats: ["immunise:lycanthropie:werebear:o1"] })).toBeNull();
  });
});
