import { describe, expect, it } from "vitest";
import { statBlockV1ToV2, vitesseDeDeplacement, vitessesDe, vitessesDeLaPhrase, vitessesDuTexte, vitessesEnPhrase, zCreatureSpeeds } from "./vitessesCreature";

describe("vitesses typées (V4-60)", () => {
  it("relit les textes du SRD en mètres, vol stationnaire compris", () => {
    expect(vitessesDuTexte({ walk: "40 ft.", climb: "40 ft.", fly: "80 ft." })).toEqual({
      walk: { value: 12, unit: "m" },
      climb: { value: 12, unit: "m" },
      fly: { value: 24, unit: "m" },
    });
    expect(vitessesDuTexte({ walk: "10 ft.", fly: "90 ft. (hover)" })).toEqual({ walk: { value: 3, unit: "m" }, fly: { value: 27, unit: "m" }, hover: true });
  });

  it("écarte le numéro de page collé par l'extraction, garde en note ce qui ne se lit pas", () => {
    expect(vitessesDuTexte({ climb: "30 ft.  313" })).toEqual({ climb: { value: 9, unit: "m" } });
    const loup = vitessesDuTexte({ walk: "30 ft., 40 ft. (wolf form only)" });
    expect(loup.walk).toEqual({ value: 9, unit: "m" });
    expect(loup.note).toContain("wolf form only");
    const choix = vitessesDuTexte({ walk: "20 ft.", climb: "or Fly 20 ft. (GM's choice)" });
    expect(choix.climb).toBeUndefined();
    expect(choix.note).toContain("GM's choice");
  });

  it("lit aussi une fiche saisie en mètres, et la forme 2 telle quelle", () => {
    expect(vitessesDuTexte({ walk: "9 m", vol: "18 m" })).toEqual({ walk: { value: 9, unit: "m" }, fly: { value: 18, unit: "m" } });
    const v2 = { walk: { value: 9, unit: "m" as const } };
    expect(vitessesDe(v2)).toEqual(v2);
    expect(zCreatureSpeeds.safeParse(vitessesDuTexte({ walk: "30 ft.", swim: "40 ft." })).success).toBe(true);
  });

  it("se dit en français et donne la vitesse de déplacement", () => {
    const dragon = vitessesDuTexte({ walk: "40 ft.", climb: "40 ft.", fly: "80 ft. (hover)" });
    expect(vitessesEnPhrase(dragon)).toBe("12 m, escalade 12 m, vol 24 m (stationnaire)");
    expect(vitessesEnPhrase({ walk: { value: 1.5, unit: "m" } })).toBe("1,5 m");
    expect(vitessesEnPhrase({})).toBe("—");
    expect(vitesseDeDeplacement({ fly: { value: 18, unit: "m" } })).toBe(18);
  });

  it("relit stat_block v1 → v2, vitesses des formes au choix comprises, et laisse la v2 intacte", () => {
    const v1 = { size: "Large", speed: { walk: "30 ft." }, profile_formulas: { base_level: 3, variants: [{ id: "air", label: "Air", speed: { fly: "40 ft. (hover)" } }] } };
    const v2 = statBlockV1ToV2(v1) as { speed: unknown; profile_formulas: { variants: { speed: unknown }[] } };
    expect(v2.speed).toEqual({ walk: { value: 9, unit: "m" } });
    expect(v2.profile_formulas.variants[0]!.speed).toEqual({ fly: { value: 12, unit: "m" }, hover: true });
    expect(statBlockV1ToV2(v2)).toEqual(v2);
  });
});

describe("V4-138 — une virgule décimale ne coupe pas la phrase", () => {
  it("« 1,5 m, vol 18 m » : marche 1,5 m, vol 18 m", () => {
    expect(vitessesDeLaPhrase("1,5 m, vol 18 m")).toMatchObject({ walk: { value: 1.5, unit: "m" }, fly: { value: 18, unit: "m" } });
  });
});
