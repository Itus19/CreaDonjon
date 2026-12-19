import { describe, expect, it } from "vitest";
import { CACHETTE, illusionDeCachette, illusionDeFuite } from "./illusionsDePnj";
import { incantationDuPnj } from "./npcSpells";
import { examinerIllusion, phraseDIllusionPourLeJoueur, toucherIllusion, trompe } from "./illusion";

const DRAGON = "The dragon casts one of the following spells, requiring no Material components and using Charisma as the spellcasting ability (spell save DC 16): At Will: Detect Magic, Minor Illusion 1/Day Each: Major Image";
const base = { lanceurId: "dragon", lanceurNom: "Le dragon", locationId: "grotte", piece: null, maintenant: 1000, id: "i1", peutSeConcentrer: true };

describe("V4-198 — un PNJ couvre sa fuite d'une illusion", () => {
  it("prend son meilleur sort d'illusion qui lui reste, au DD de sa fiche ; le personnage y croit jusqu'à la percer", () => {
    const incantation = incantationDuPnj([{ name: "Spellcasting", text: DRAGON }])!;
    const r = illusionDeFuite({ ...base, incantation, utilises: {} })!;
    expect(r.sort.key).toBe("major-image");
    expect(r.illusion).toMatchObject({ lanceurId: "dragon", sortCle: "major-image", dd: 16, sens: "image_sound", jusquA: 1010, concentration: true, locationId: "grotte" });
    expect(r.fait).toContain("Le dragon lance Image majeure");
    expect(trompe(r.illusion, "pj")).toBe(true);
    expect(phraseDIllusionPourLeJoueur(r.illusion, "pj")).not.toContain("illusion");
    expect(examinerIllusion(r.illusion, "pj", 15).percee).toBe(false);
    expect(examinerIllusion(r.illusion, "pj", 16).percee).toBe(true);
    expect(toucherIllusion(r.illusion, "pj").percee).toBe(true);
  });

  it("à court d'Image majeure, il prend Illusion mineure (un son) ; sans sort d'illusion ni DD, rien", () => {
    const incantation = incantationDuPnj([{ name: "Spellcasting", text: DRAGON }])!;
    const mineure = illusionDeFuite({ ...base, incantation, utilises: { "spell:major-image": 1 } })!;
    expect(mineure.illusion).toMatchObject({ sortCle: "minor-illusion", sens: "sound", jusquA: 1001 });
    expect(illusionDeFuite({ ...base, incantation: { ...incantation, dd: null }, utilises: {} })).toBeNull();
    expect(illusionDeFuite({ ...base, incantation: { ...incantation, sorts: incantation.sorts.filter((s) => s.key === "detect-magic") }, utilises: {} })).toBeNull();
  });

  it("déjà concentré, il ne prend qu'Illusion mineure ; pour se cacher, il lui faut une image", () => {
    const incantation = incantationDuPnj([{ name: "Spellcasting", text: DRAGON }])!;
    expect(illusionDeFuite({ ...base, incantation, utilises: {}, peutSeConcentrer: false })!.illusion.sortCle).toBe("minor-illusion");
    const cache = illusionDeCachette({ ...base, incantation, utilises: {} })!;
    expect(cache.illusion).toMatchObject({ sortCle: "major-image", apparence: CACHETTE, concentration: true });
    expect(illusionDeCachette({ ...base, incantation, utilises: {}, peutSeConcentrer: false })).toBeNull();
    expect(illusionDeCachette({ ...base, incantation, utilises: { "spell:major-image": 1 } })).toBeNull();
  });
});
