import { describe, expect, it } from "vitest";
import { armeSacreeDansLaPhrase } from "./armeSacree";

describe("V4-146 — l'Arme sacrée dans la phrase du solo", () => {
  it("« j'imprègne mon épée », « avec l'arme sacrée » : oui ; une attaque simple : non", () => {
    expect(armeSacreeDansLaPhrase("J'imprègne mon épée et je frappe le gobelin")).toBe(true);
    expect(armeSacreeDansLaPhrase("j'invoque mon Arme sacrée et j'attaque")).toBe(true);
    expect(armeSacreeDansLaPhrase("je frappe le gobelin à l'épée")).toBe(false);
  });
});
