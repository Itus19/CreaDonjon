import { describe, expect, it } from "vitest";
import { ORACLE_FACT_PREFIX, ORACLE_INSTRUCTION, ORACLE_LIKELIHOODS, consultOracle, oracleAnswer, oracleFact } from "./oracle";

describe("V3.2-101 — l'oracle : un d20 contre un seuil fixé par la probabilité", () => {
  it("le seuil du oui baisse quand la chose est probable", () => {
    // improbable : oui à partir de 15 ; incertain : 11 ; probable : 7.
    expect(oracleAnswer("improbable", 14)).not.toMatch(/^oui/);
    expect(oracleAnswer("improbable", 15)).toMatch(/^oui/);
    expect(oracleAnswer("incertain", 10)).not.toMatch(/^oui/);
    expect(oracleAnswer("incertain", 11)).toMatch(/^oui/);
    expect(oracleAnswer("probable", 6)).not.toMatch(/^oui/);
    expect(oracleAnswer("probable", 7)).toMatch(/^oui/);
  });

  it("de justesse au-dessus du seuil : oui, mais ; de justesse en dessous : non, mais", () => {
    expect(oracleAnswer("incertain", 11)).toBe("oui_mais");
    expect(oracleAnswer("incertain", 12)).toBe("oui_mais");
    expect(oracleAnswer("incertain", 13)).toBe("oui");
    expect(oracleAnswer("incertain", 10)).toBe("non_mais");
    expect(oracleAnswer("incertain", 9)).toBe("non_mais");
    expect(oracleAnswer("incertain", 8)).toBe("non");
  });

  it("20 naturel : oui, et ; 1 naturel : non, et — quelle que soit la probabilité", () => {
    for (const p of ORACLE_LIKELIHOODS) {
      expect(oracleAnswer(p, 20)).toBe("oui_et");
      expect(oracleAnswer(p, 1)).toBe("non_et");
    }
  });

  it("sur 20 faces, probable dit oui plus souvent qu'incertain, qui dit oui plus souvent qu'improbable", () => {
    const ouis = (p: (typeof ORACLE_LIKELIHOODS)[number]) => Array.from({ length: 20 }, (_, i) => oracleAnswer(p, i + 1)).filter((a) => a.startsWith("oui")).length;
    expect(ouis("probable")).toBe(14);
    expect(ouis("incertain")).toBe(10);
    expect(ouis("improbable")).toBe(6);
  });

  it("le dé vient de la source d'entropie fournie, jamais d'ailleurs", () => {
    const tirage = consultOracle("incertain", { nextInt: () => 19 });
    expect(tirage).toEqual({ likelihood: "incertain", d20: 20, answer: "oui_et" });
  });

  it("le fait dit la réponse, la probabilité et le dé ; la consigne dit que le wiki l'emporte", () => {
    const fait = oracleFact({ likelihood: "probable", d20: 8, answer: "oui_mais" });
    expect(fait.startsWith(ORACLE_FACT_PREFIX)).toBe(true);
    expect(fait).toContain("OUI, MAIS");
    expect(fait).toContain("probable");
    expect(fait).toContain("d20 : 8");
    expect(ORACLE_INSTRUCTION).toContain("wiki");
  });
});
