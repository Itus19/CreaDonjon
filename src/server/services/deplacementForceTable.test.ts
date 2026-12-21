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
const { lirePlacement, lireTeleport } = await import("./jetonsDeDeplacement");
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

describe("jouerDeplacementsForces, direction libre (V4-197, Poussée télékinétique)", () => {
  const cle = { id: "k", secret: Buffer.alloc(32, 7) };
  const orcId = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
  const poussee = { who: `participant:${orcId}`, forced: { metres: 3, direction: "away" as const, from: "moine", free_direction: true as const } };
  const avecGobelin = [...lignes, ligne("l-gob", "gob-ent", "le gobelin", 12.25, 14.25)];
  const salle = { width: 20, depth: 20, exits: [], furniture: [], unplaced: [] };

  it("table : la place par défaut reste à poser, et « Choisir sur le plan » pose l'orc n'importe où à 3 m", async () => {
    taille = null;
    // Le jeton de téléportation nomme des identifiants réels (uuid) : la moine en a un ici.
    const moineId = "0d5c2b1a-3f4e-4a6b-9c8d-7e6f5a4b3c2d";
    const lignesUuid = avecGobelin.map((l) => (l.entity_id === "moine" ? ({ ...l, entity_id: moineId } as unknown as CombatParticipantRow) : l));
    const { annonces } = await jouerDeplacementsForces(supabase, { ...base, acteurEntityId: moineId, lignes: lignesUuid, solo: false, effets: [{ ...poussee, forced: { ...poussee.forced, from: moineId } }], callerIsGm: true });
    expect(annonces[0]!.placement).toBeDefined();
    expect(annonces[0]!.pose).toMatchObject({ participantId: orcId, porteeM: 3 });
    expect(annonces[0]!.note).toBe("ou ailleurs, dans la direction choisie");
    const lu = lireTeleport(annonces[0]!.pose!.jeton, cle);
    expect(lu).toMatchObject({ participant: orcId, entity: moineId, range_m: 3, described: true });
  });

  it("solo : la phrase nomme le but (« sur le gobelin »), l'orc va près de lui, à 3 m au plus", async () => {
    ecrits.length = 0;
    taille = null;
    const { phrases } = await jouerDeplacementsForces(supabase, { ...base, lignes: avecGobelin, planDeLaPiece: salle, solo: true, effets: [poussee], callerIsGm: true, phrase: "je projette l'orc sur le gobelin" });
    expect(ecrits).toHaveLength(1);
    const vers = ecrits[0]!.vers;
    expect(Math.hypot(vers.x - 12.25, vers.y - 10.75)).toBeLessThanOrEqual(3.01);
    expect(Math.hypot(vers.x - 12.25, vers.y - 14.25)).toBeLessThan(3.5);
    expect(phrases[0]).toMatch(/^Sœur Aube déplace Orc de .+ m, dans la direction choisie, sans attaque d'opportunité\.$/);
  });

  it("solo sans but nommé : la poussée par défaut, loin de la source", async () => {
    ecrits.length = 0;
    taille = null;
    await jouerDeplacementsForces(supabase, { ...base, lignes: avecGobelin, planDeLaPiece: salle, solo: true, effets: [poussee], callerIsGm: true, phrase: "je le repousse" });
    expect(ecrits[0]!.vers.x).toBeGreaterThan(14);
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
