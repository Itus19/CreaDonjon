import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { BlocDeRegle } from "./initiative";
import { armesAEnduireALaTable, objetsALaTable, poisonsALaTable, objetsJetesALaTable, sortsDesObjetsDuSac } from "./objetsALaTable";

type Entree = { resources?: unknown[]; activation?: unknown };
const RAW = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2024.json"), "utf-8")) as Record<string, Entree>;
const blocsObjet = (cle: string): BlocDeRegle[] => {
  const e = RAW[cle]!;
  return [...(e.resources ? [{ blockType: "resources", data: { resources: e.resources } }] : []), ...(e.activation ? [{ blockType: "activation", data: e.activation }] : [])];
};
// Deux fiches de sort minimales : un niveau et un effet à sauvegarde.
const sortASauvegarde = (niveau: number): BlocDeRegle[] => [
  { blockType: "spell_casting", data: { level: niveau } },
  { blockType: "effects", data: { effects: [{ id: "e1", save: { ability: "dex" }, damage_type: "fire" }] } },
];

const ligne = (id: string, key: string, extra: Partial<InventoryItem> = {}): InventoryItem => ({ id, qty: 1, ref: { kind: "rule", key }, ...extra }) as InventoryItem;

describe("objetsALaTable — V4-59, esquisse B", () => {
  it("lit les sorts lancés pour charger leurs fiches, le sort inscrit compris", () => {
    const blocs = { "wand-of-fireballs": blocsObjet("wand-of-fireballs"), "spell-scroll": blocsObjet("spell-scroll") };
    const items = [ligne("a", "wand-of-fireballs"), ligne("b", "spell-scroll", { spell: { kind: "rule", key: "lightning-bolt" } }), ligne("c", "spell-scroll")];
    expect(sortsDesObjetsDuSac(items, blocs).sort()).toEqual(["fireball", "lightning-bolt"]);
  });

  it("une baguette à charges propose un choix par nombre de charges, au bon niveau", () => {
    const blocs = { "wand-of-fireballs": blocsObjet("wand-of-fireballs"), fireball: sortASauvegarde(3) };
    const [objet] = objetsALaTable([ligne("a", "wand-of-fireballs")], blocs);
    expect(objet?.chargesMax).toBe(7);
    expect(objet?.choix.map((c) => [c.niveau, c.cout])).toEqual([
      [3, "1 charge"],
      [4, "2 charges"],
      [5, "3 charges"],
    ]);
    expect(objet?.choix[0]).toMatchObject({ itemSpell: "objet:a:fireball", spellKey: "fireball", genre: "spell_save" });
  });

  it("un parchemin sans sort inscrit, ou un sort sans jet ciblé, ne donne pas de rangée", () => {
    const blocs = { "spell-scroll": blocsObjet("spell-scroll"), fireball: sortASauvegarde(3) };
    expect(objetsALaTable([ligne("c", "spell-scroll")], blocs)).toEqual([]);
    const avec = objetsALaTable([ligne("b", "spell-scroll", { spell: { kind: "rule", key: "fireball" } })], blocs);
    expect(avec[0]?.choix).toEqual([expect.objectContaining({ niveau: 3, cout: "usage unique", genre: "spell_save" })]);
    expect(avec[0]?.inscrit).toBe("fireball");
  });
});

describe("V4-132 — les objets jetés ou posés au groupe « Objets » (esquisse A)", () => {
  it("une rangée par objet du sac, avec son geste et son résumé", () => {
    const blocs = { acid: blocsObjet("acid"), caltrops: blocsObjet("caltrops"), "wand-of-fireballs": blocsObjet("wand-of-fireballs") };
    const items = [ligne("a", "acid", { qty: 2 }), ligne("b", "caltrops"), ligne("d", "wand-of-fireballs")];
    expect(objetsJetesALaTable(items, blocs)).toEqual([
      { inventoryId: "a", cle: "acid", ref: { kind: "rule", key: "acid" }, qty: 2, activationId: "throw", geste: "throw", resume: "JS Dex · 2d6 acide" },
      { inventoryId: "b", cle: "caltrops", ref: { kind: "rule", key: "caltrops" }, qty: 1, activationId: "spread", geste: "place", resume: "JS Dex DD 15" },
    ]);
  });

  it("le poison n'est plus une activation : il vient des afflictions (V4-94), une rangée « Enduire » par dose à blessure", () => {
    const items = [ligne("c", "poison-basic", { qty: 2 }), ligne("e", "assassins-blood"), ligne("a", "acid")];
    expect(poisonsALaTable(items)).toEqual([{ inventoryId: "c", cle: "poison-basic", ref: { kind: "rule", key: "poison-basic" }, qty: 2, activationId: "", geste: "coat", resume: "action Bonus" }]);
  });

  it("une fiche sans activation (objet ordinaire non relu) ne donne rien", () => {
    expect(objetsJetesALaTable([ligne("a", "acid")], {})).toEqual([]);
  });
});

describe("V4-132 — les armes qu'un poison peut enduire, à la table", () => {
  const arme = (type: string) => [{ blockType: "weapon", data: { category: "simple", is_ranged: false, damage: { dice: { op: "dice", count: 1, faces: 4 }, type }, properties: [] } }];
  it("garde les armes tenues perforantes ou tranchantes", () => {
    const objets = [
      { itemId: "a", ref: { kind: "rule" as const, key: "dagger" } },
      { itemId: "b", ref: { kind: "rule" as const, key: "mace" } },
      { itemId: "c", ref: { kind: "rule" as const, key: "handaxe" } },
    ];
    const blocs = { dagger: arme("piercing"), mace: arme("bludgeoning"), handaxe: arme("Slashing") };
    expect(armesAEnduireALaTable(objets, blocs).map((o) => o.itemId)).toEqual(["a", "c"]);
  });
});
