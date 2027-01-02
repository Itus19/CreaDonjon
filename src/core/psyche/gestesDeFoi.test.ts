import { describe, expect, it } from "vitest";
import { domainesNommes } from "@/src/i18n/doctrineFr";
import { ACTES_DECLARES } from "@/src/core/rules/foi";
import { GESTES_DE_FOI_FR, PHRASE_DE_FOI_FR } from "@/src/i18n/foiFr";
import { gestesDeFoiDansLaPhrase } from "./gestesDeFoi";

describe("les gestes de foi dans la phrase (V5-34)", () => {
  it("chaque acte déclaré a ses mots", () => {
    expect(Object.keys(GESTES_DE_FOI_FR).sort()).toEqual(["rite", ...ACTES_DECLARES].sort());
  });
  it.each([
    ["Je prie.", ["rite"]],
    ["Je prie les dieux de m'aider", ["rite"]],
    ["Je vais prier au temple", ["rite"]],
    ["Je me recueille un instant", ["rite"]],
    ["Je jeûne aujourd'hui, puis je médite.", ["fast", "vigil"]],
    ["Je fais la fête avec les marins", ["revel"]],
    ["J'honore mes ancêtres", ["honour_dead"]],
  ])("%s", (phrase, attendu) => expect(gestesDeFoiDansLaPhrase(phrase)).toEqual(attendu));
  it.each(["Je prie le garde de me laisser passer", "Je la prie de s'asseoir", "Je vous prie de m'excuser", "Le prêtre prie", "Est-ce que je prie ?", "Je dis « je prie chaque matin »", "Je ne prie pas"])("rien : %s", (phrase) => expect(gestesDeFoiDansLaPhrase(phrase)).toEqual([]));

  it("ce que l'écran propose d'écrire se relit comme ce geste", () => {
    for (const [geste, phrase] of Object.entries(PHRASE_DE_FOI_FR)) expect(gestesDeFoiDansLaPhrase(phrase), phrase).toEqual([geste]);
  });

  it("les domaines qu'un texte nomme", () => {
    expect(domainesNommes("Tempus, dieu de la guerre et de l'orage")).toEqual(["storm", "war"]);
    expect(domainesNommes("La Dame des bois, guérison")).toEqual(["wild", "healing"]);
    expect(domainesNommes("Ordre du Lys")).toEqual([]);
  });
});
