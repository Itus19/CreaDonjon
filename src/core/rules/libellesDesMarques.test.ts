import { describe, expect, it } from "vitest";
import { conditionLabel } from "./weaponMastery";
import { MARQUE_DE_DISPARITION, MARQUE_DE_LENTEUR, MARQUE_D_AFFAIBLISSEMENT, MARQUE_D_ARBRE_ANIME, MARQUE_ENTRAVE_PAR_PRISE, MARQUE_ETHEREE } from "./declencheursDeMonstre";
import { MARQUE_SPECTRE_LEVE } from "./creationDeSpectre";
import { MARQUE_BRULE } from "./toileQuiBrule";
import { MARQUE_DE_COUCHE, MARQUE_DE_PAN, MARQUE_FORME_GAZEUSE } from "./zones";
import { marqueDeLumiere, sansFlammeNue } from "./lumieres";

// V4-166 : dans la liste d'initiative et « Zones et effets », une marque posée par le moteur se lit en français, jamais par sa clé.
describe("le nom d'une marque de combat", () => {
  it.each([
    MARQUE_DE_DISPARITION, MARQUE_DE_LENTEUR, MARQUE_D_AFFAIBLISSEMENT, `${MARQUE_D_ARBRE_ANIME}p1`, MARQUE_ENTRAVE_PAR_PRISE, MARQUE_ETHEREE,
    MARQUE_SPECTRE_LEVE, `${MARQUE_BRULE}1:2`, `${MARQUE_DE_COUCHE}rouge:12`, `${MARQUE_DE_PAN}1:7`, MARQUE_FORME_GAZEUSE, marqueDeLumiere("torch"),
  ])("%s ne montre pas sa clé", (marque) => {
    expect(conditionLabel(marque)).toMatch(/^[A-ZÉ]/);
    expect(conditionLabel(marque)).not.toContain(marque);
  });

  it("nomme la lumière portée, et la flamme soufflée", () => {
    expect(conditionLabel(marqueDeLumiere("torch"))).toBe("Torche allumée");
    expect(conditionLabel(sansFlammeNue([marqueDeLumiere("candle")])![0]!)).toBe("Flamme soufflée");
  });
});
