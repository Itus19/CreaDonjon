import { describe, expect, it } from "vitest";
import { DEED_KINDS, NATURES, phraseDuHautFait } from "./natures";
import { hautsFaitsDesCoups } from "./hautsFaits";

const bram = "11111111-1111-4111-8111-111111111111";
const pj = "99999999-9999-4999-8999-999999999999";

describe("natures — V3.2-166 (specs/reputation.md §2.1)", () => {
  it("chaque nature a sa gravité, jamais légendaire d'office, et une phrase", () => {
    for (const kind of DEED_KINDS) {
      const n = NATURES[kind];
      expect(n.gravite).not.toBe("legendaire");
      expect(phraseDuHautFait(kind, "Bram")).toMatch(/\S/);
      expect(Object.keys(n.valeurs).length + Object.keys(n.axes).length).toBeGreaterThan(0);
    }
  });

  it("la phrase dit la victime quand elle est connue, une tournure neutre sinon", () => {
    expect(phraseDuHautFait("meurtre", "Bram")).toBe("a tué Bram");
    expect(phraseDuHautFait("meurtre", null)).toBe("a tué quelqu'un");
  });
});

describe("hautsFaitsDesCoups — un coup du personnage met quelqu'un à terre", () => {
  const lignes = new Map([
    ["participant:a", { entityId: bram, label: "Bram", fiche: true }],
    ["participant:b", { entityId: null, label: "Loup", fiche: false }],
    ["participant:pj", { entityId: pj, label: "Toi", fiche: true }],
  ]);
  const coup = (who: string, de: number, a: number) => ({ who, from: de, to: a });

  it("une personne à fiche abattue par l'agresseur qu'il est : un meurtre", () => {
    expect(hautsFaitsDesCoups([coup("participant:a", 5, 0)], { lignes, pcEntityId: pj, agresseurId: pj })).toEqual([{ kind: "meurtre", gravity: "marquant", victimId: bram, victimLabel: "Bram" }]);
  });

  it("abattre qui l'attaquait : une victoire, pas un meurtre", () => {
    expect(hautsFaitsDesCoups([coup("participant:a", 5, 0)], { lignes, pcEntityId: pj, agresseurId: bram })).toMatchObject([{ kind: "victoire", victimId: bram }]);
  });

  it("une créature sans fiche : un monstre vaincu", () => {
    expect(hautsFaitsDesCoups([coup("participant:b", 3, 0)], { lignes, pcEntityId: pj, agresseurId: pj })).toMatchObject([{ kind: "monstre_vaincu", victimId: null, victimLabel: "Loup" }]);
  });

  it("une blessure qui ne met pas à terre, un coup sur quelqu'un déjà à terre, ou sur soi : rien", () => {
    expect(hautsFaitsDesCoups([coup("participant:a", 5, 2), coup("participant:b", 0, 0), coup("participant:pj", 4, 0)], { lignes, pcEntityId: pj, agresseurId: pj })).toEqual([]);
  });
});
