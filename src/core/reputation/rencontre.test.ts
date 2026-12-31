import { describe, expect, it } from "vitest";
import { aEntendu, bavardageDe, jugementDuHautFait, reputationQuiPrecede, souvenirDuOuiDire } from "./rencontre";
import type { RumeurDuPorteur } from "./rumeur";

const rumeur = (r: Partial<RumeurDuPorteur> = {}): RumeurDuPorteur => ({
  deedId: "d1",
  deedKind: "meurtre",
  portee: 0.7,
  sauts: 0,
  isTrue: true,
  kind: "fidele",
  version: "Ash a tué Bram.",
  gravityRacontee: "marquant",
  relieAuPersonnage: true,
  ...r,
});

describe("aEntendu — V3.2-168 (specs/reputation.md §4)", () => {
  it("le même PNJ a toujours entendu, ou non, la même rumeur", () => {
    expect(aEntendu("pnj-1", rumeur(), 1, 9)).toBe(aEntendu("pnj-1", rumeur(), 1, 9));
  });

  it("à peu près la portée de la ville, davantage pour un aubergiste ; jamais une rumeur à portée nulle", () => {
    const part = (bavardage: number) => Array.from({ length: 1000 }, (_, i) => aEntendu(`pnj-${i}`, rumeur({ portee: 0.4 }), bavardage, 3)).filter(Boolean).length / 1000;
    expect(part(1)).toBeGreaterThan(0.3);
    expect(part(1)).toBeLessThan(0.5);
    expect(part(bavardageDe("personnel_de_lieu"))).toBeGreaterThan(part(1));
    expect(aEntendu("pnj-1", rumeur({ portee: 0 }), 2, 3)).toBe(false);
  });
});

describe("jugementDuHautFait — chacun selon ses convictions", () => {
  it("un prêtre attaché à la paix et un mercenaire attaché à la force jugent le même meurtre en sens contraire", () => {
    const pretre = jugementDuHautFait("meurtre", { peace_force: -70, mercy_justice: -60 });
    const mercenaire = jugementDuHautFait("meurtre", { peace_force: 70 });
    expect(pretre).toBeLessThan(0);
    expect(mercenaire).toBeGreaterThan(0);
  });

  it("sans convictions connues : neutre", () => {
    expect(jugementDuHautFait("meurtre", {})).toBe(0);
  });
});

describe("souvenirDuOuiDire", () => {
  it("le mercenaire respecte celui qui a tué, le prêtre s'en méfie ; tous deux le craignent", () => {
    const pretre = souvenirDuOuiDire(rumeur(), -0.8);
    const mercenaire = souvenirDuOuiDire(rumeur(), 0.8);
    expect(pretre.deltas.trust_distrust!).toBeLessThan(mercenaire.deltas.trust_distrust ?? 0);
    expect(mercenaire.deltas.respect_contempt!).toBeGreaterThan(0);
    expect(pretre.deltas.fear_assurance!).toBeGreaterThan(0);
    expect(mercenaire.deltas.fear_assurance!).toBeGreaterThan(0);
    expect(pretre.summary).toBe("A entendu dire : Ash a tué Bram.");
  });

  it("jamais plus qu'un geste marquant vu (25), le bouleversement restant à la confirmation", () => {
    const fort = souvenirDuOuiDire(rumeur({ gravityRacontee: "legendaire" }), -1);
    expect(Math.max(...Object.values(fort.deltas).map((v) => Math.abs(v!)))).toBeLessThanOrEqual(25);
  });

  it("une rumeur qui ne le relie pas au personnage ne change rien envers lui", () => {
    expect(souvenirDuOuiDire(rumeur({ relieAuPersonnage: false }), -1).deltas).toEqual({});
  });
});

describe("reputationQuiPrecede — §4.1", () => {
  const rumeurs = Array.from({ length: 60 }, (_, i) => [rumeur({ deedId: `d${i}`, portee: 0.6 })]);

  it("parfois seulement : environ une arrivée sur trois quand une rumeur répandue est arrivée", () => {
    const n = rumeurs.filter((r, i) => reputationQuiPrecede(r, { cityId: `ville-${i}`, visite: 1, seed: 4 }) !== null).length;
    expect(n).toBeGreaterThan(10);
    expect(n).toBeLessThan(35);
  });

  it("jamais quand rien n'est arrivé, ni pour une rumeur trop faible ou qui ne le nomme pas", () => {
    expect(reputationQuiPrecede([], { cityId: "v", visite: 1, seed: 4 })).toBeNull();
    for (let i = 0; i < 50; i++) {
      expect(reputationQuiPrecede([rumeur({ deedId: `f${i}`, portee: 0.1 })], { cityId: "v", visite: i, seed: 4 })).toBeNull();
      expect(reputationQuiPrecede([rumeur({ deedId: `g${i}`, relieAuPersonnage: false })], { cityId: "v", visite: i, seed: 4 })).toBeNull();
    }
  });

  it("la même graine donne la même arrivée, et une seule rumeur au plus", () => {
    const plusieurs = [rumeur({ deedId: "a" }), rumeur({ deedId: "b" }), rumeur({ deedId: "c" })];
    const a = reputationQuiPrecede(plusieurs, { cityId: "v", visite: 3, seed: 8 });
    expect(reputationQuiPrecede(plusieurs, { cityId: "v", visite: 3, seed: 8 })).toEqual(a);
    if (a) expect(a.phrase).toContain("Ash a tué Bram");
  });
});
