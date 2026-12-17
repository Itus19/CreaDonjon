import { describe, expect, it } from "vitest";
import { piegeSrd } from "@/src/core/rules/piegesSrd";
import { palierDuPiege } from "@/src/core/rules/pieges";
import { texteDeDetection, texteDeNeutralisation, texteDEffet } from "./piegesTexte";

describe("V4-96 — les mots d'un piège pour le MJ", () => {
  it("l'aiguille empoisonnée dit sa sauvegarde, ses dégâts et son état", () => {
    const aiguille = piegeSrd("poisoned-needle")!;
    expect(texteDEffet(palierDuPiege(aiguille, 1)!)).toMatch(/^Sauvegarde de Constitution DD \d+ ; échec : .*poison.*Empoisonné/i);
  });

  it("la fosse cachée se remarque à l'Investigation DD 15", () => {
    const fosse = piegeSrd("hidden-pit")!;
    expect(fosse.detection.map(texteDeDetection)[0]).toMatch(/^Investigation DD 15/);
    expect(fosse.neutralisation.map(texteDeNeutralisation).length).toBeGreaterThan(0);
  });
});
