import { describe, expect, it, vi } from "vitest";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

/** V4-161 — l'abri du plan entre deux lignes de combat, et le terrain peint au pas. */

vi.mock("server-only", () => ({}));
let brut: unknown = [];
vi.mock("@/src/server/repos/combats", () => ({
  getCombatObstacles: async () => brut,
  getCombatById: async () => null,
  setCombatObstacles: async () => undefined,
}));
const { abriDuPlan, lireObstacles, terrainDifficilePeint } = await import("./obstaclesDuCombat");

const centre = (c: number) => ({ pos_x: (c + 0.5) * 1.5, pos_y: 0.75 });
const ligne = (id: string, p: Record<string, unknown> = {}): CombatParticipantRow =>
  ({ id, entity_id: null, label: id, is_ally: false, conditions: [], pos_x: null, pos_y: null, hp_current: 7, ac: 15, ...p }) as unknown as CombatParticipantRow;

describe("abriDuPlan (V4-161)", () => {
  const archer = ligne("archer", centre(0));
  const cible = ligne("cible", centre(4));

  it("une caisse sur la ligne : +2 ; un mur : abri total ; rien : 0 ; un jeton non posé : rien ne se mesure", () => {
    expect(abriDuPlan([{ c: 2, r: 0, k: "half" }], [archer, cible], archer, cible)).toEqual({ niveau: "half", bonus: 2 });
    expect(abriDuPlan([{ c: 2, r: 0, k: "wall" }], [archer, cible], archer, cible)).toEqual({ niveau: "total", bonus: null });
    expect(abriDuPlan([], [archer, cible], archer, cible)).toEqual({ niveau: "none", bonus: 0 });
    expect(abriDuPlan([], [archer, cible], ligne("loin"), cible)).toBeNull();
  });

  it("une autre créature debout sur la ligne donne l'abri partiel ; à terre ou à 0 PV, non", () => {
    expect(abriDuPlan([], [archer, cible, ligne("gob", centre(2))], archer, cible)?.bonus).toBe(2);
    expect(abriDuPlan([], [archer, cible, ligne("gob", { ...centre(2), conditions: ["prone"] })], archer, cible)?.bonus).toBe(0);
    expect(abriDuPlan([], [archer, cible, ligne("gob", { ...centre(2), hp_current: 0 })], archer, cible)?.bonus).toBe(0);
  });

  it("des obstacles abîmés se lisent vides, et le terrain peint ne sert que s'il existe", async () => {
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    brut = [{ c: 0, r: 0, k: "lava" }];
    expect(await lireObstacles({} as never, "c")).toEqual([]);
    expect(erreur).toHaveBeenCalled();
    erreur.mockRestore();
    brut = [{ c: 1, r: 0, k: "difficult" }];
    const lus = await lireObstacles({} as never, "c");
    expect(terrainDifficilePeint(lus)?.({ x: 2, y: 0.5 })).toBe(true);
    expect(terrainDifficilePeint([{ c: 1, r: 0, k: "half" }])).toBeUndefined();
  });
});
