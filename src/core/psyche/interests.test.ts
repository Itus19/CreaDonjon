import { describe, expect, it } from "vitest";
import { zPersonalityBlockData, personalityForNonGm } from "../schemas/blocks/personality";
import { hiddenInterestsText, interestBandLabel, interestsAsShown, interestsText, INTEREST_KEYS, isAdultAge, sexualityAllowed, sortByStrength } from "./interests";

const ouvert = { romancesActive: true, intimateScenesAllowed: true, isAdult: true };

describe("centres d'intérêt", () => {
  it("la liste compte trente entrées sans doublon", () => {
    expect(INTEREST_KEYS.length).toBe(30);
    expect(new Set(INTEREST_KEYS).size).toBe(30);
  });

  it("nomme les bandes de Dégoût à Passion", () => {
    expect(interestBandLabel(-90)).toBe("Dégoût");
    expect(interestBandLabel(0)).toBe("Indifférence");
    expect(interestBandLabel(90)).toBe("Passion");
  });

  it("trie les plus marqués d'abord", () => {
    expect(sortByStrength([{ key: "music", value: 20 }, { key: "drink", value: -80 }, { key: "faith", value: 50 }]).map((e) => e.key)).toEqual(["drink", "faith", "music"]);
  });

  it("le modèle reçoit les trois intérêts les plus forts et le dégoût le plus fort", () => {
    const texte = interestsText(
      [
        { key: "music", value: 90 },
        { key: "gambling", value: 70 },
        { key: "sea", value: 40 },
        { key: "food", value: 30 },
        { key: "crime", value: -80 },
        { key: "faith", value: -40 },
      ],
      ouvert
    );
    expect(texte).toBe("aime : musique, jeu et paris, mer ; déteste : crime");
  });

  it("rien de marqué : rien à dire", () => {
    expect(interestsText([{ key: "music", value: 5 }], ouvert)).toBeNull();
  });

  it("la sexualité ne part qu'avec romances, scènes intimes et un personnage adulte", () => {
    const entries = [{ key: "sexuality" as const, value: 90 }];
    expect(interestsText(entries, ouvert)).toBe("aime : sexualité");
    expect(interestsText(entries, { ...ouvert, intimateScenesAllowed: false })).toBeNull();
    expect(interestsText(entries, { ...ouvert, isAdult: false })).toBeNull();
    expect(sexualityAllowed({ ...ouvert, romancesActive: false })).toBe(false);
  });

  it("un âge inconnu ne compte pas comme adulte", () => {
    expect(isAdultAge(null)).toBe(false);
    expect(isAdultAge(17)).toBe(false);
    expect(isAdultAge(18)).toBe(true);
  });

  it("la valeur montrée remplace la vécue, la posture disparaît", () => {
    expect(
      interestsAsShown([
        { key: "drink", value: 80, shown: -70, posture: "hide" },
        { key: "music", value: 40, posture: "assume" },
        { key: "faith", value: -60, shown: 0, posture: "hide" },
      ])
    ).toEqual([
      { key: "drink", value: -70 },
      { key: "music", value: 40 },
    ]);
  });

  it("les secrets du MJ disent ce qui est caché et la posture prise", () => {
    expect(hiddenInterestsText([{ key: "drink", value: 80, shown: -70, posture: "hide" }, { key: "faith", value: -80, posture: "militate" }, { key: "music", value: 50 }], ouvert)).toBe(
      "ressent Boisson (Passion) mais montre Dégoût ; Foi (Dégoût) : milite contre la norme"
    );
  });
});

describe("bloc personality : intérêts et intimité", () => {
  const base = { __v: 1, poles: [] };

  it("relit un bloc ancien sans intérêts ni intimité", () => {
    const parsed = zPersonalityBlockData.parse(base);
    expect(parsed.interests).toEqual([]);
    expect(parsed.intimacy).toBeNull();
  });

  it("refuse un intérêt à zéro ou en double", () => {
    expect(() => zPersonalityBlockData.parse({ ...base, interests: [{ key: "music", value: 0 }] })).toThrow();
    expect(() => zPersonalityBlockData.parse({ ...base, interests: [{ key: "music", value: 10 }, { key: "music", value: 20 }] })).toThrow();
  });

  it("hors MJ : les valeurs montrées, sans sexualité ni intimité", () => {
    const data = zPersonalityBlockData.parse({
      ...base,
      interests: [
        { key: "drink", value: 80, shown: -70, posture: "hide" },
        { key: "sexuality", value: 60 },
      ],
      intimacy: { situation: "married", modesty: 20, commitment: -40 },
    });
    expect(personalityForNonGm(data)).toEqual({ interests: [{ key: "drink", value: -70 }], intimacy: null });
  });
});
