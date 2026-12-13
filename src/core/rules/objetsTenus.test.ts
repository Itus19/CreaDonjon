import { describe, expect, it } from "vitest";
import { objetsTenus } from "./composantes";

/** V4-180 — « Lâche » (Injonction) : ce que le personnage tient en main, que l'ordre lui fait lâcher. */
describe("objetsTenus", () => {
  const armes = new Set(["longsword", "dagger"]);
  it("une arme équipée, un objet porté à la main ; ni le bouclier, ni l'armure, ni le sac", () => {
    const items = [
      { id: "a", qty: 1, equipped: true, ref: { kind: "rule" as const, key: "longsword" } },
      { id: "b", qty: 1, equipped: true, ref: { kind: "rule" as const, key: "shield" } },
      { id: "c", qty: 1, equipped: true, ref: { kind: "rule" as const, key: "chain-mail" } },
      { id: "d", qty: 1, equipped: true, slot: "off_hand", label: "Torche" },
      { id: "e", qty: 1, equipped: false, ref: { kind: "rule" as const, key: "dagger" } },
      { id: "f", qty: 0, equipped: true, ref: { kind: "rule" as const, key: "dagger" } },
    ];
    expect(objetsTenus(items, armes).map((i) => i.id)).toEqual(["a", "d"]);
  });
});
