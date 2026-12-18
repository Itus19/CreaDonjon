import { describe, expect, it } from "vitest";
import { ceQuePercoit, examinerIllusion, gesteSurIllusion, illusionVisee, illusionsSansConcentration, phraseDIllusionPourLeJoueur, pnjQuiExaminent, poserIllusion, toucherIllusion, trompe, type Illusion } from "./illusion";

const mur = (o: Partial<Illusion> = {}): Illusion => ({
  id: "i1",
  lanceurId: "mage",
  sortCle: "silent-image",
  sortNom: "Image silencieuse",
  apparence: "un mur de pierre qui ferme le couloir",
  sens: "image",
  tailleM: 4.5,
  dd: 14,
  locationId: "donjon",
  piece: null,
  jusquA: 600,
  concentration: true,
  transparenteUneFoisPercee: true,
  percee: [],
  examinee: [],
  ...o,
});

describe("V4-116 (G2) — l'illusion à percer", () => {
  it("Image silencieuse trompe un PNJ jusqu'à ce qu'il réussisse son test", () => {
    let i = mur();
    expect(trompe(i, "garde")).toBe(true);
    const rate = examinerIllusion(i, "garde", 13);
    expect(rate.percee).toBe(false);
    i = rate.illusion;
    expect(trompe(i, "garde")).toBe(true);
    const reussi = examinerIllusion(i, "garde", 14);
    expect(reussi.percee).toBe(true);
    expect(trompe(reussi.illusion, "garde")).toBe(false);
    expect(ceQuePercoit(reussi.illusion, "garde")).toEqual({ apparence: i.apparence, illusion: true, voitAuTravers: true });
  });

  it("le joueur trompé ne la voit pas marquée comme illusion (règle 5)", () => {
    const i = mur({ lanceurId: "pnj-mage" });
    expect(ceQuePercoit(i, "pj").illusion).toBe(false);
    const phrase = phraseDIllusionPourLeJoueur(i, "pj");
    expect(phrase).not.toMatch(/illusion/i);
    expect(phrase).toContain("un mur de pierre");
    const percee = examinerIllusion(i, "pj", 20).illusion;
    expect(phraseDIllusionPourLeJoueur(percee, "pj")).toMatch(/illusion, percée ; on voit à travers/);
  });

  it("le lanceur n'est jamais trompé", () => {
    expect(trompe(mur(), "mage")).toBe(false);
    expect(phraseDIllusionPourLeJoueur(mur(), "mage")).toContain("DD 14");
  });

  it("toucher une image la perce ; un son ne se touche pas", () => {
    expect(toucherIllusion(mur(), "garde").percee).toBe(true);
    const son = mur({ sens: "sound", apparence: "des pas dans le couloir" });
    expect(toucherIllusion(son, "garde").percee).toBe(false);
  });

  it("Illusion mineure percée paraît amoindrie, sans transparence", () => {
    const i = examinerIllusion(mur({ transparenteUneFoisPercee: false }), "garde", 20).illusion;
    expect(ceQuePercoit(i, "garde").voitAuTravers).toBe(false);
  });

  it("relancer le même sort remplace l'illusion du lanceur ; la concentration perdue la retire", () => {
    const deux = poserIllusion(poserIllusion([], mur()), mur({ id: "i2" }));
    expect(deux.map((i) => i.id)).toEqual(["i2"]);
    expect(illusionsSansConcentration(deux, "mage", null)).toEqual([]);
    expect(illusionsSansConcentration(deux, "mage", "silent-image")).toHaveLength(1);
  });

  it("le moteur fait examiner les PNJ méfiants, une seule fois", () => {
    const i = mur();
    expect(pnjQuiExaminent(i, [{ id: "garde", mefiant: true }, { id: "aubergiste", mefiant: false }])).toEqual(["garde"]);
    const examinee = examinerIllusion(i, "garde", 3).illusion;
    expect(pnjQuiExaminent(examinee, [{ id: "garde", mefiant: true }])).toEqual([]);
  });

  it("lit le geste et l'illusion visée dans la phrase", () => {
    expect(gesteSurIllusion("J'examine le mur de près")).toBe("examiner");
    expect(gesteSurIllusion("je touche le mur")).toBe("toucher");
    expect(gesteSurIllusion("je pars")).toBeNull();
    expect(illusionVisee([mur()], "j'examine ce mur")?.id).toBe("i1");
    expect(illusionVisee([mur()], "j'examine la table")).toBeNull();
  });
});
