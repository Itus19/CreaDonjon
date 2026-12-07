import { describe, expect, it } from "vitest";
import { recapitulerSautes, variablesManquantes, type TestSaute } from "./recapitulatif";

describe("variablesManquantes", () => {
  const source = `
    const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const hasCreds = Boolean(SUPABASE_URL && process.env.ENGINE_SIGNING_KEY);
    const encore = process.env.ENGINE_SIGNING_KEY;
  `;

  it("rend les variables lues par le fichier et absentes, sans doublon, triées", () => {
    expect(variablesManquantes(source, {})).toEqual(["ENGINE_SIGNING_KEY", "NEXT_PUBLIC_SUPABASE_URL"]);
  });

  it("une variable posée n'est pas manquante ; posée mais vide, si", () => {
    expect(variablesManquantes(source, { NEXT_PUBLIC_SUPABASE_URL: "http://x", ENGINE_SIGNING_KEY: "" })).toEqual(["ENGINE_SIGNING_KEY"]);
  });

  it("un fichier qui ne lit aucune variable n'en manque aucune", () => {
    expect(variablesManquantes("it.skip('x', () => {})", {})).toEqual([]);
  });
});

describe("recapitulerSautes", () => {
  const aucune = () => [];

  it("rien de sauté : aucune ligne", () => {
    expect(recapitulerSautes([], aucune)).toEqual([]);
  });

  it("distingue « configuré mais injoignable » de « rien de configuré »", () => {
    const sautes: TestSaute[] = [
      { fichier: "src/server/ai/soloNarration.integration.test.ts", mode: "skip", note: "fournisseur d'IA injoignable" },
      { fichier: "src/server/ai/soloNarration.integration.test.ts", mode: "skip", note: "fournisseur d'IA injoignable" },
      { fichier: "src/server/services/srdReactions.integration.test.ts", mode: "skip" },
    ];
    const manquantes = (f: string) => (f.includes("srdReactions") ? ["ENGINE_SIGNING_KEY"] : []);
    expect(recapitulerSautes(sautes, manquantes)).toEqual([
      "3 tests sautés : rien de cela n'a été vérifié.",
      "  Configuré, mais la condition manquait au moment du test :",
      "    fournisseur d'IA injoignable : 2 tests (soloNarration)",
      "  Rien de configuré, variable absente :",
      "    ENGINE_SIGNING_KEY : 1 test dans 1 fichier (srdReactions)",
    ]);
  });

  it("un saut sans note ni variable absente est nommé à part, avec son chemin", () => {
    const lignes = recapitulerSautes([{ fichier: "src/core/x.test.ts", mode: "skip" }], aucune);
    expect(lignes).toContain("  Sauté sans raison connue, un « .skip » oublié ? :");
    expect(lignes).toContain("    src/core/x.test.ts : 1 test");
  });

  it("les todo sont comptés à part, sans annoncer de test sauté", () => {
    expect(recapitulerSautes([{ fichier: "src/core/y.test.ts", mode: "todo" }], aucune)).toEqual(["1 test encore à écrire (todo) : y."]);
  });

  it("au-delà de six fichiers, la liste se résume", () => {
    const sautes: TestSaute[] = ["a", "b", "c", "d", "e", "f", "g", "h"].map((n) => ({ fichier: `src/${n}.integration.test.ts`, mode: "skip" }));
    const lignes = recapitulerSautes(sautes, () => ["NEXT_PUBLIC_SUPABASE_URL"]);
    expect(lignes[2]).toBe("    NEXT_PUBLIC_SUPABASE_URL : 8 tests dans 8 fichiers (a, b, c, d, e, f et 2 autres)");
  });

  it("un test non lancé parce que le montage a échoué n'est ni un saut ni un « .skip » oublié", () => {
    const lignes = recapitulerSautes([{ fichier: "src/server/services/aiProposals.integration.test.ts", mode: "skip", montageEchoue: true }], aucune);
    expect(lignes).toEqual(["1 test non lancé, le montage du bloc a échoué (voir FAIL plus haut) : aiProposals."]);
  });
});
