import { describe, expect, it } from "vitest";
import { SURNOMS_FR } from "@/src/i18n/surnomsFr";
import { DEED_KINDS } from "./natures";
import { humeurDeLaVille, laVilleDit, surnomDeLaVille } from "./rue";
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

describe("surnomDeLaVille — V4-23", () => {
  it("un meurtre que toute la ville raconte : un surnom de sa table, toujours le même", () => {
    const s = surnomDeLaVille([rumeur()], 7, "ville")!;
    expect(SURNOMS_FR.meurtre).toContain(s.title);
    expect(s.deedId).toBe("d1");
    expect(surnomDeLaVille([rumeur()], 7, "ville")).toEqual(s);
  });

  it("l'acte dont on parle le plus l'emporte", () => {
    expect(surnomDeLaVille([rumeur({ portee: 0.5 }), rumeur({ deedId: "d2", deedKind: "sauvetage", portee: 0.9 })], 7, "ville")!.deedId).toBe("d2");
  });

  it("une ville qui en parle trop peu, ou d'une personne qu'elle ne relie pas au personnage : aucun", () => {
    expect(surnomDeLaVille([rumeur({ portee: 0.15 })], 7, "ville")).toBeNull();
    expect(surnomDeLaVille([rumeur({ relieAuPersonnage: false })], 7, "ville")).toBeNull();
  });

  it("chaque nature a ses surnoms, courts et sans genre", () => {
    for (const kind of DEED_KINDS) {
      expect(SURNOMS_FR[kind].length).toBeGreaterThanOrEqual(3);
      for (const s of SURNOMS_FR[kind]) {
        expect(s.length).toBeLessThanOrEqual(60);
        expect(s).not.toMatch(/^(?:le|la) /i);
      }
    }
  });
});
