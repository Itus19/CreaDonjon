import { describe, expect, it } from "vitest";
import { harmonisationDeLaPartie, ligneDeliee, ligneQuiSeLie, liensEnTrop, limiteDeLiens, nouerLesLiens, resteUnLien, zHarmonisation, type Harmonisation, type LigneALier } from "./harmonisation";

const H = (h: Partial<Harmonisation> = {}): Harmonisation => ({ limit: "fixed", count: 3, bond: "short_rest", ...h });
const un = () => 1;
const lies = (n: number): LigneALier[] => Array.from({ length: n }, (_, i) => ({ id: `l${i}`, attuned: true }));
const autre: LigneALier = { id: "autre" };

describe("combien d'objets se lient", () => {
  it("sans réglage : trois sous D&D 2024, la Volonté sans classes, un repos court", () => {
    expect(harmonisationDeLaPartie(null, false)).toEqual(H());
    expect(harmonisationDeLaPartie(null, true)).toEqual(H({ limit: "grows" }));
    expect(harmonisationDeLaPartie(H({ limit: "grows" }), false).limit).toBe("fixed");
  });
  it("à `grows`, le quatrième est refusé à Volonté 7, accepté à Volonté 8, le cinquième à 14", () => {
    const h = H({ limit: "grows" });
    expect(resteUnLien(lies(3), autre, limiteDeLiens(h, 7), un)).toBe(false);
    expect(resteUnLien(lies(3), autre, limiteDeLiens(h, 8), un)).toBe(true);
    expect([13, 14].map((v) => resteUnLien(lies(4), autre, limiteDeLiens(h, v), un))).toEqual([false, true]);
  });
  it("à `none`, aucune limite ; à `fixed` 2, le troisième est refusé", () => {
    expect(resteUnLien(lies(12), autre, limiteDeLiens(H({ limit: "none" }), 0), un)).toBe(true);
    expect(resteUnLien(lies(2), autre, limiteDeLiens(H({ count: 2 }), 20), un)).toBe(false);
    expect(resteUnLien(lies(1), autre, limiteDeLiens(H({ count: 2 }), 0), un)).toBe(true);
  });
  it("un lien qui se noue compte déjà ; un objet lourd à l'âme en compte deux", () => {
    expect(resteUnLien([...lies(2), { id: "x", bonding: true }], autre, 3, un)).toBe(false);
    expect(resteUnLien(lies(2), autre, 3, (l) => (l.id === "autre" ? 2 : 1))).toBe(false);
  });
  it("le réglage est borné", () => {
    expect(zHarmonisation.safeParse(H({ count: 7 })).success).toBe(false);
    expect(zHarmonisation.safeParse({ ...H(), autre: 1 }).success).toBe(false);
  });
});

describe("le temps pour se lier", () => {
  it("à `instant`, aussitôt ; sinon le lien attend un repos", () => {
    expect(ligneQuiSeLie(autre, "instant")).toEqual({ id: "autre", attuned: true });
    expect(ligneQuiSeLie(autre, "short_rest")).toEqual({ id: "autre", bonding: true });
  });
  it("à `long_rest`, un repos court ne lie pas l'objet ; un repos long vaut toujours un repos court", () => {
    const sac = [...lies(1), ligneQuiSeLie(autre, "long_rest")];
    expect(nouerLesLiens(sac, H({ bond: "long_rest" }), "short")).toBeNull();
    expect(nouerLesLiens(sac, H({ bond: "long_rest" }), "long")?.lignes).toEqual([...lies(1), { id: "autre", attuned: true }]);
    expect(nouerLesLiens(sac, H(), "long")?.noues.map((l) => l.id)).toEqual(["autre"]);
    expect(nouerLesLiens(lies(2), H(), "long")).toBeNull();
  });
});

describe("la limite baisse en cours de partie", () => {
  it("elle dit combien de liens rompre, n'en rompt aucun elle-même, et ne refait rien d'autre sur la ligne", () => {
    const sac = lies(4).map((l, i) => ({ ...l, qty: i + 1, equipped: true }));
    expect(liensEnTrop(sac, 2, un)).toBe(2);
    expect(liensEnTrop(sac, null, un)).toBe(0);
    const gardes = sac.map((l) => (l.id === "l1" || l.id === "l3" ? ligneDeliee(l) : l));
    expect(liensEnTrop(gardes, 2, un)).toBe(0);
    expect(gardes[1]).toEqual({ id: "l1", attuned: false, qty: 2, equipped: true });
  });
  it("rien de nouveau ne se lie tant qu'il y en a trop", () => {
    expect(resteUnLien(lies(4), autre, 3, un)).toBe(false);
  });
});
