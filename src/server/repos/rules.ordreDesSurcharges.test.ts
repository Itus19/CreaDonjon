import { describe, expect, it } from "vitest";
import { sortOverrideRows } from "./rules";

/** Trouvé en jouant (V5-38) : une partie qui naît copie son jeu de règles en une transaction, et une fiche lue après ses blocs les perdait. */
const ligne = (action: string, block_type: string | null, created_at: string, display_order = 0) => ({ action, block_type, created_at, payload: { display_order }, patch: null });
const lues = (rows: ReturnType<typeof ligne>[]) => sortOverrideRows(rows).map((r) => r.block_type ?? r.action);

describe("sortOverrideRows", () => {
  it("à la même date, la fiche passe avant ses blocs, quel que soit l'ordre de la base", () => {
    const t = "2027-01-01T00:00:00Z";
    const rows = [ligne("add_block", "description", t, 20), ligne("add_block", "skill", t, 10), ligne("add_entry", null, t)];
    expect(lues(rows)).toEqual(["add_entry", "skill", "description"]);
    expect(lues([...rows].reverse())).toEqual(["add_entry", "skill", "description"]);
  });
  it("une fiche refaite plus tard que ses blocs ne les perd pas", () => {
    expect(lues([ligne("add_block", "skill", "2026-01-01"), ligne("add_entry", null, "2026-06-01")])).toEqual(["add_entry", "skill"]);
  });
  it("à des dates différentes, une version maison garde sa place", () => {
    expect(lues([ligne("replace_entry", null, "2026-06-01"), ligne("patch_block", "skill", "2026-01-01")])).toEqual(["skill", "replace_entry"]);
  });
});
