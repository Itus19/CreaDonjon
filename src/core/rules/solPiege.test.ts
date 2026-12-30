import { describe, expect, it } from "vitest";
import { COMPETENCES_DE_CHERCHER, marqueDeReconnaissance, objetCacheA, reconnaissancesALaPose, reconnuPar, zonesReconnues } from "./solPiege";

const camo = { dc: 14, skills: ["perception", "survival"] as const };

describe("le sol piégé — qui le reconnaît", () => {
  it("Chercher se joue avec les cinq compétences de Sagesse du SRD", () => {
    expect(COMPETENCES_DE_CHERCHER).toEqual(["insight", "medicine", "perception", "survival", "animal_handling"]);
  });
  it("à la pose, qui voit la zone le sait ; une créature aveuglée ou inconsciente, non", () => {
    const lignes = [
      { id: "a", conditions: [] },
      { id: "b", conditions: ["blinded"] },
      { id: "c", conditions: ["unconscious"] },
      { id: "d", conditions: ["prone"] },
    ];
    expect(reconnaissancesALaPose(lignes)).toEqual([marqueDeReconnaissance("a"), marqueDeReconnaissance("d")]);
  });
  it("la marque dit qui l'a reconnue", () => {
    expect(reconnuPar([marqueDeReconnaissance("a")], "a")).toBe(true);
    expect(reconnuPar([marqueDeReconnaissance("a")], "b")).toBe(false);
  });
  it("Chercher reconnaît la zone avec une compétence qu'elle admet et un total qui atteint son DD", () => {
    const zones = [{ id: "z1", camouflaged: camo, reconnue: false }, { id: "z2", camouflaged: camo, reconnue: true }, { id: "z3", camouflaged: { dc: 20, skills: ["perception"] as const }, reconnue: false }];
    expect(zonesReconnues(zones, "perception", 15)).toEqual(["z1"]);
    expect(zonesReconnues(zones, "insight", 25)).toEqual([]);
    expect(zonesReconnues(zones, "perception", 20)).toEqual(["z1", "z3"]);
    expect(zonesReconnues(zones, "survival", 13)).toEqual([]);
  });
});

describe("objetCacheA — l'objet du sol piégé sur l'écran d'une personne qui joue", () => {
  it("caché tant que son personnage ne l'a pas reconnu ; un objet sans marque n'est jamais caché", () => {
    const conds = [marqueDeReconnaissance("lanceur")];
    expect(objetCacheA(conds, ["pj"])).toBe(true);
    expect(objetCacheA([...conds, marqueDeReconnaissance("pj")], ["pj"])).toBe(false);
    expect(objetCacheA(["couvert"], ["pj"])).toBe(false);
    expect(objetCacheA(conds, [])).toBe(true);
  });
});
