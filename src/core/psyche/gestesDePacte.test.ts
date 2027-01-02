import { describe, expect, it } from "vitest";
import { PHRASE_DE_PACTE_FR } from "@/src/i18n/pacteFr";
import { gesteDePacteDansLaPhrase, signeAvecElle } from "./gestesDePacte";

describe("les gestes de pacte dans la phrase (V5-35)", () => {
  it.each([
    [PHRASE_DE_PACTE_FR.sceller("Vorath"), "sceller"],
    [PHRASE_DE_PACTE_FR.puiser("Vorath"), "puiser"],
    [PHRASE_DE_PACTE_FR.rompre, "rompre"],
    ["Je vais sceller le pacte.", "sceller"],
    ["Je ne signe pas de pacte.", null],
    ["Je parle au garde du pacte de Vorath.", null],
  ] as const)("%s", (phrase, attendu) => expect(gesteDePacteDansLaPhrase(phrase)).toBe(attendu));

  it("on signe avec qui tient les terres, pas avec n'importe qui", () => {
    expect(signeAvecElle("Je signe un pacte avec Vorath.", "Vorath le Gris")).toBe(true);
    expect(signeAvecElle("Je signe un pacte avec le dragon.", "Vorath")).toBe(true);
    expect(signeAvecElle("Je signe le pacte.", "Vorath")).toBe(true);
    expect(signeAvecElle("Je signe un pacte avec les bandits.", "Vorath")).toBe(false);
  });
});
