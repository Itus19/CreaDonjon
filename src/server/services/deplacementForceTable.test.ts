import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";

/**
 * V4-113 (brique C11) — les déplacements forcés d'une activation sur le plan
 * du combat. La base est simulée : on vérifie qui écrit (le MJ, jamais une
 * joueuse pour le jeton d'un autre), la taille, et les phrases du journal.
 */

const ecrits: { id: string; vers: { x: number; y: number }; verbe?: string }[] = [];
let taille: string | null = null;
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => (taille ? [{ data: { size: taille } }] : []) }));
vi.mock("@/src/core/schemas/blocks/statblock", () => ({ zStatblockBlockData: { safeParse: (d: { size: string }) => ({ success: true, data: d }) } }));
vi.mock("@/src/server/services/combatPositions", () => ({
  teleporterSurLePlan: async (_s: unknown, p: { ligne: { id: string }; vers: { x: number; y: number }; verbe?: string }) => {
    ecrits.push({ id: p.ligne.id, vers: p.vers, ...(p.verbe ? { verbe: p.verbe } : {}) });
    return true;
  },
}));
vi.mock("@/src/server/services/deplacementForceSolo", () => ({ metresFr: (m: number) => `${String(m).replace(".", ",")} m` }));

const { jouerDeplacementsForces } = await import("./deplacementForceTable");
const supabase = {} as SupabaseClient<Database>;
const combat = { id: "c1", status: "running" } as unknown as CombatRow;
const ligne = (id: string, entity: string | null, label: string, x: number, y: number) => ({ id, entity_id: entity, label, pos_x: x, pos_y: y, hp_current: 10 }) as unknown as CombatParticipantRow;
const lignes = [ligne("l-moine", "moine", "Sœur Aube", 10.75, 10.75), ligne("l-orc", "orc-ent", "Orc", 12.25, 10.75)];
const paume = { who: "participant:l-orc", forced: { metres: 4.5, direction: "away" as const, from: "moine", max_size: "large" as const } };
const base = { campaignId: "camp", combat, lignes, acteurEntityId: "moine", planDeLaPiece: null, userId: "u", locale: "fr" as const };

describe("jouerDeplacementsForces (table)", () => {
  it("le MJ : Technique de la Paume pousse l'orc de 4,5 m et écrit sa place, sans attaque d'opportunité", async () => {
    ecrits.length = 0;
    taille = "medium";
    const phrases = await jouerDeplacementsForces(supabase, { ...base, effets: [paume], callerIsGm: true });
    expect(ecrits).toHaveLength(1);
    expect(ecrits[0]!.id).toBe("l-orc");
    expect(ecrits[0]!.vers.x).toBeCloseTo(16.75, 1);
    expect(phrases).toEqual(["Orc recule de 4,5 m, sans attaque d'opportunité."]);
  });

  it("une joueuse : la place est calculée, le MJ pose le jeton", async () => {
    ecrits.length = 0;
    taille = "medium";
    const [phrase] = await jouerDeplacementsForces(supabase, { ...base, effets: [paume], callerIsGm: false });
    expect(ecrits).toHaveLength(0);
    expect(phrase).toContain("le MJ pose le jeton");
  });

  it("trop grande (Très grande, « Large or smaller ») : elle ne bouge pas", async () => {
    ecrits.length = 0;
    taille = "huge";
    expect(await jouerDeplacementsForces(supabase, { ...base, effets: [paume], callerIsGm: true })).toEqual(["Orc : trop grande taille pour bouger."]);
    expect(ecrits).toHaveLength(0);
  });
});
