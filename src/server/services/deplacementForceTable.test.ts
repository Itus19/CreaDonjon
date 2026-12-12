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
vi.mock("@/src/server/services/engineSigning", () => ({ engineSigningKeyFromEnv: () => ({ id: "k", secret: Buffer.alloc(32, 7) }) }));

const { jouerDeplacementsForces } = await import("./deplacementForceTable");
const { annonceDePoussee } = await import("./annonceDePoussee");
const { lirePlacement } = await import("./jetonsDeDeplacement");
const supabase = {} as SupabaseClient<Database>;
const combat = { id: "39335772-0a92-4ce8-befd-4a0e7eb42bb0", status: "running" } as unknown as CombatRow;
const ligne = (id: string, entity: string | null, label: string, x: number, y: number) => ({ id, entity_id: entity, label, pos_x: x, pos_y: y, hp_current: 10 }) as unknown as CombatParticipantRow;
const lignes = [ligne("l-moine", "moine", "Sœur Aube", 10.75, 10.75), ligne("7c9e6679-7425-40de-944b-e07fc1f90ae7", "orc-ent", "Orc", 12.25, 10.75)];
const paume = { who: "participant:7c9e6679-7425-40de-944b-e07fc1f90ae7", forced: { metres: 4.5, direction: "away" as const, from: "moine", max_size: "large" as const } };
const base = { campaignId: "camp", combat, lignes, acteurEntityId: "moine", planDeLaPiece: null, userId: "u", locale: "fr" as const, cause: "Technique de la Paume" };

describe("jouerDeplacementsForces", () => {
  it("V4-147, table : rien ne s'écrit ; l'annonce dit qui recule, et la place calculée est signée", async () => {
    ecrits.length = 0;
    taille = "medium";
    const { phrases, annonces } = await jouerDeplacementsForces(supabase, { ...base, solo: false, effets: [paume], callerIsGm: true });
    expect(ecrits).toHaveLength(0);
    expect(phrases).toEqual(["Orc recule de 4,5 m, sans attaque d'opportunité."]);
    expect(annonces).toHaveLength(1);
    expect(annonces[0]).toMatchObject({ cause: "Technique de la Paume", cible: "Orc", metres: 4.5, sens: "eloigner", source: "Sœur Aube" });
    const place = lirePlacement(annonces[0]!.placement!, { id: "k", secret: Buffer.alloc(32, 7) });
    expect(place?.participant).toBe("7c9e6679-7425-40de-944b-e07fc1f90ae7");
    expect(place?.x).toBeCloseTo(16.75, 1);
  });

  it("V4-147, table sans jetons sur le plan : l'annonce seule, sans place à poser", async () => {
    taille = "medium";
    const sansPlan = lignes.map((l) => ({ ...l, pos_x: null, pos_y: null }) as unknown as CombatParticipantRow);
    const { annonces } = await jouerDeplacementsForces(supabase, { ...base, lignes: sansPlan, solo: false, effets: [paume], callerIsGm: false });
    expect(annonces).toHaveLength(1);
    expect(annonces[0]!.placement).toBeUndefined();
  });

  it("solo, le MJ moteur : la place s'écrit, sans attaque d'opportunité", async () => {
    ecrits.length = 0;
    taille = "medium";
    const { phrases } = await jouerDeplacementsForces(supabase, { ...base, solo: true, effets: [paume], callerIsGm: true });
    expect(ecrits).toHaveLength(1);
    expect(ecrits[0]!.vers.x).toBeCloseTo(16.75, 1);
    expect(phrases).toEqual(["Orc recule de 4,5 m, sans attaque d'opportunité."]);
  });

  it("trop grande (Très grande, « Large or smaller ») : elle ne bouge pas", async () => {
    ecrits.length = 0;
    taille = "huge";
    expect((await jouerDeplacementsForces(supabase, { ...base, solo: false, effets: [paume], callerIsGm: true })).phrases).toEqual(["Orc : trop grande taille pour bouger."]);
    expect(ecrits).toHaveLength(0);
  });
});

describe("annonceDePoussee (V4-147)", () => {
  it("Vague tonnante ratée : l'orc recule de 3 m, loin de la lanceuse, place signée", () => {
    const a = annonceDePoussee({ combatId: combat.id, lignes, cibleId: "7c9e6679-7425-40de-944b-e07fc1f90ae7", sourceId: "l-moine", metres: 3, direction: "away", cause: "Vague tonnante" });
    expect(a).toMatchObject({ cause: "Vague tonnante", cible: "Orc", metres: 3, sens: "eloigner", source: "Sœur Aube" });
    expect(lirePlacement(a!.placement!, { id: "k", secret: Buffer.alloc(32, 7) })?.x).toBeCloseTo(15.25, 1);
  });
  it("sans la ligne de la source : l'annonce avec son nom, sans place", () => {
    const a = annonceDePoussee({ combatId: combat.id, lignes, cibleId: "7c9e6679-7425-40de-944b-e07fc1f90ae7", sourceId: null, sourceLabel: "Aria", metres: 3, direction: "away", cause: "Vague tonnante" });
    expect(a).toMatchObject({ source: "Aria", metres: 3 });
    expect(a!.placement).toBeUndefined();
  });
});
