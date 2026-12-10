import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { BlocDeRegle } from "./initiative";
import { objetsALaTable, sortsDesObjetsDuSac } from "./objetsALaTable";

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
