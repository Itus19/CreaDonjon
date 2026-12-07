import { describe, expect, it } from "vitest";
import { humeurDeLaVille, jugerSurnomPropose, laVilleDit, nettoyerSurnom } from "./rue";
import type { RumeurDuPorteur } from "./rumeur";

const rumeur = (r: Partial<RumeurDuPorteur> = {}): RumeurDuPorteur => ({
  deedId: "d1",
  deedKind: "meurtre",
  portee: 0.8,
  sauts: 0,
  isTrue: true,
  kind: "fidele",
  version: "Ash a tué Bram.",
  gravityRacontee: "marquant",
  relieAuPersonnage: true,
  ...r,
});

describe("laVilleDit — V3.2-170", () => {
  it("une ville qui ne sait rien du personnage : ni réaction, ni surnom", () => {
    expect(laVilleDit([], null)).toBeNull();
    expect(laVilleDit([rumeur({ portee: 0.05 })], null)).toBeNull();
    expect(laVilleDit([rumeur({ relieAuPersonnage: false })], null)).toBeNull();
  });

  it("un tueur connu de toute la ville : on s'écarte, et elle peut lui donner un surnom", () => {
    expect(laVilleDit([rumeur()], null)).toMatchObject({ humeur: "craint", phrase: "on s'écarte sur ton passage", peutSurnommer: true });
  });

  it("un sauveteur dont on parle un peu : on le salue, pas encore de surnom", () => {
    expect(laVilleDit([rumeur({ deedKind: "sauvetage", portee: 0.2 })], null)).toMatchObject({ humeur: "admire", bande: "on_en_parle", peutSurnommer: false });
  });

  it("le surnom retenu entre dans la ligne de la rue", () => {
    expect(laVilleDit([rumeur()], "le Boucher du Gué")?.phrase).toBe("on s'écarte sur ton passage ; on t'appelle « le Boucher du Gué »");
  });

  it("un voleur : on le méprise sans le craindre", () => {
    expect(humeurDeLaVille([rumeur({ deedKind: "vol" })])).toBe("meprise");
  });
});

describe("jugerSurnomPropose — V3.2-170 (règle 9)", () => {
  it("un surnom justifié par un meurtre que toute la ville raconte : retenu, avec son haut fait", () => {
    expect(jugerSurnomPropose({ title: "« le Boucher du Gué »", deedKind: "meurtre" }, [rumeur()], false)).toEqual({ ok: true, title: "le Boucher du Gué", deedId: "d1" });
  });

  it("un surnom sans haut fait connu qui le justifie est refusé", () => {
    expect(jugerSurnomPropose({ title: "le Sauveur", deedKind: "sauvetage" }, [rumeur()], false)).toEqual({ ok: false, raison: "sans_haut_fait" });
    expect(jugerSurnomPropose({ title: "l'Étranger", deedKind: "meurtre" }, [rumeur({ relieAuPersonnage: false }), rumeur({ deedId: "d2", deedKind: "sauvetage" })], false)).toEqual({ ok: false, raison: "sans_haut_fait" });
  });

  it("une ville qui en parle trop peu, ou qui l'a déjà surnommé : refusé", () => {
    expect(jugerSurnomPropose({ title: "le Boucher", deedKind: "meurtre" }, [rumeur({ portee: 0.15 })], false)).toEqual({ ok: false, raison: "renommee_trop_faible" });
    expect(jugerSurnomPropose({ title: "le Boucher", deedKind: "meurtre" }, [rumeur()], true)).toEqual({ ok: false, raison: "deja" });
  });

  it("une forme fausse est refusée", () => {
    expect(nettoyerSurnom("X")).toBeNull();
    expect(nettoyerSurnom("le Boucher n°3")).toBeNull();
    expect(nettoyerSurnom("  le   Boucher ")).toBe("le Boucher");
  });
});
