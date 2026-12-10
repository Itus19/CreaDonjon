import { describe, expect, it } from "vitest";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { ligneAvecLeRecu, recuDeLaLigne } from "./objetRecu";

const magie = { "spell-scroll": { receives: "spell" as const }, "weapon-1": { receives: "weapon" as const }, "staff-of-fire": {} };
const ligne = (extra: Partial<InventoryItem>, key: string): InventoryItem => ({ id: "l1", qty: 1, ref: { kind: "rule", key }, ...extra }) as InventoryItem;

describe("recuDeLaLigne — V4-59", () => {
  it("un parchemin sans sort attend un sort, une arme +1 seule attend une arme", () => {
    expect(recuDeLaLigne(ligne({}, "spell-scroll"), magie)).toBe("spell");
    expect(recuDeLaLigne(ligne({}, "weapon-1"), magie)).toBe("weapon");
  });
  it("une ligne complétée ou un objet qui ne reçoit rien n'attend rien", () => {
    expect(recuDeLaLigne(ligne({ spell: { kind: "rule", key: "fireball" } }, "spell-scroll"), magie)).toBeNull();
    expect(recuDeLaLigne(ligne({ magic: { kind: "rule", key: "weapon-1" } }, "longsword"), magie)).toBeNull();
    expect(recuDeLaLigne(ligne({}, "staff-of-fire"), magie)).toBeNull();
    expect(recuDeLaLigne(ligne({}, "spell-scroll"), undefined)).toBeNull();
  });
});

describe("ligneAvecLeRecu — V4-59", () => {
  it("le sort s'inscrit ; l'arme devient la base et la fiche magique passe en magic", () => {
    expect(ligneAvecLeRecu("spell", { kind: "rule", key: "spell-scroll" }, "fireball")).toEqual({ spell: { kind: "rule", key: "fireball" } });
    expect(ligneAvecLeRecu("weapon", { kind: "rule", key: "weapon-1" }, "longsword")).toEqual({ ref: { kind: "rule", key: "longsword" }, magic: { kind: "rule", key: "weapon-1" } });
  });
});
