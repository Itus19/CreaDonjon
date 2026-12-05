import { describe, expect, it } from "vitest";
import { destinationApresQuestionnaire, lireSuite } from "./suite";

describe("suite du questionnaire", () => {
  it("lit les trois suites connues et replie le reste sur la fiche", () => {
    expect(lireSuite("ouverture")).toBe("ouverture");
    expect(lireSuite("joueur")).toBe("joueur");
    expect(lireSuite("fiche")).toBe("fiche");
    expect(lireSuite("https://ailleurs.example")).toBe("fiche");
    expect(lireSuite(undefined)).toBe("fiche");
  });

  it("mène à l'ouverture, à l'onglet joueur ou à la fiche", () => {
    expect(destinationApresQuestionnaire("monde", "ada", "ouverture")).toBe("/m/monde/joueur/ouverture");
    expect(destinationApresQuestionnaire("monde", "ada", "joueur")).toBe("/m/monde/joueur");
    expect(destinationApresQuestionnaire("monde", "ada", "fiche")).toBe("/m/monde/f/ada");
  });
});
