import { describe, expect, it } from "vitest";
import { subclassSlotWrite } from "./homebrewSubclass";
import { applyOverrides } from "./resolve";

describe("subclassSlotWrite", () => {
  const thief = { kind: "rule" as const, key: "thief" };

  it("sans surcharge a ce niveau : un patch qui porte TOUT le tableau", () => {
    const write = subclassSlotWrite(null, [thief], "arcane-trickster");
    expect(write).toEqual({ action: "patch_block", payload: null, patch: { options: [thief, { kind: "rule", key: "arcane-trickster" }] } });
  });

  it("une classe sans option connue recoit un tableau d'une seule option", () => {
    expect(subclassSlotWrite(null, undefined, "arcane-trickster").patch).toEqual({ options: [{ kind: "rule", key: "arcane-trickster" }] });
  });

  it("n'ajoute pas deux fois la meme option", () => {
    expect(subclassSlotWrite(null, [thief], "thief").patch).toEqual({ options: [thief] });
  });

  it("garde les autres champs d'un patch deja pose a ce niveau (l'upsert le remplace)", () => {
    const existing = { action: "patch_block" as const, payload: null, patch: { label: "Archétype", options: [thief] } };
    expect(subclassSlotWrite(existing, [thief], "arcane-trickster").patch).toEqual({
      label: "Archétype",
      options: [thief, { kind: "rule", key: "arcane-trickster" }],
    });
  });

  it("reecrit un bloc ajoute a ce niveau plutot que de le transformer en patch", () => {
    const payload = { block_type: "subclass_slot", display: {}, data: { label: "Voie", chosen_at_level: 3, options: [thief] }, display_order: 300 };
    const write = subclassSlotWrite({ action: "add_block", payload, patch: null }, [thief], "arcane-trickster");
    expect(write.action).toBe("add_block");
    expect(write.patch).toBeNull();
    expect(write.payload).toEqual({ ...payload, data: { ...payload.data, options: [thief, { kind: "rule", key: "arcane-trickster" }] } });
  });

  it("appliquee par le vrai resolveur, la nouvelle option s'ajoute a celles de la base", () => {
    const base = {
      entry_key: "rogue",
      entry_type: "class",
      blocks: [{ block_type: "subclass_slot", display: {}, data: { label: "Archétype", chosen_at_level: 3, options: [thief] }, display_order: 1 }],
    };
    const write = subclassSlotWrite(null, [thief], "arcane-trickster");
    const resolved = applyOverrides(base, [{ block_type: "subclass_slot", action: write.action, payload: write.payload, patch: write.patch }]);
    expect(resolved?.blocks[0].data).toEqual({ label: "Archétype", chosen_at_level: 3, options: [thief, { kind: "rule", key: "arcane-trickster" }] });
  });
});
