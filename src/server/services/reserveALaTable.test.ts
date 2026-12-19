import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { lireReserve, retenirLaReserve, signerReserve } = await import("./reserveALaTable");
import type { CombatParticipantRow } from "@/src/server/repos/combats";

const CLE = { id: "k1", secret: Buffer.alloc(32, 7) };
const COMBAT = "39335772-0a92-4ce8-befd-4a0e7eb42bb0";
const ENTITE = "3b241101-e2bb-4255-8caf-4136c566a962";
const A = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const B = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";
const T0 = new Date("2026-12-19T21:00:00.000Z");
const ligne = (id: string, label: string) => ({ id, label, entity_id: null }) as unknown as CombatParticipantRow;

describe("V4-118 (H4, esquisse table A) — la réserve de dégâts retenue au jet", () => {
  it("un jeton signé se relit ; retouché, il est refusé", () => {
    const j = signerReserve({ combat: COMBAT, entity: ENTITE, label: "Gerbe d'éclats", total: 14, plafond: 10, cibles: [A, B], damage_type: "force", now: T0 }, CLE);
    expect(lireReserve(j, CLE, T0)).toMatchObject({ total: 14, plafond: 10, cibles: [A, B] });
    const [corps, sig] = j.split(".");
    const triche = Buffer.from(Buffer.from(corps!, "base64url").toString("utf8").replace('"total":14', '"total":40'), "utf8").toString("base64url");
    expect(lireReserve(`${triche}.${sig}`, CLE, T0)).toBeNull();
  });

  it("à la table, en combat, sur deux cibles : les dégâts de la réserve attendent, le reste se joue", () => {
    vi.stubEnv("ENGINE_SIGNING_KEY_ID", "k1");
    vi.stubEnv("ENGINE_SIGNING_KEY", "07".repeat(32));
    const effects = [
      { action: "deal_damage" as const, who: `participant:${A}`, amount: 7, damage_type: "force", pool: true as const },
      { action: "deal_damage" as const, who: `participant:${B}`, amount: 7, damage_type: "force", pool: true as const },
      { action: "apply_condition" as const, who: `participant:${A}`, key: "prone" },
    ];
    const base = { reserve: { total: 14, plafond: null, parts: { [`participant:${A}`]: 7, [`participant:${B}`]: 7 }, damage_type: "force" }, effects, combatId: COMBAT, entityId: ENTITE, label: "Gerbe", participants: [ligne(A, "Gobelin 1"), ligne(B, "Gobelin 2")] };
    const r = retenirLaReserve({ ...base, solo: false });
    expect(r.effects).toEqual([effects[2]]);
    expect(r.aRepartir).toMatchObject({ total: 14, plafond: null, cibles: [{ participantId: A, label: "Gobelin 1", part: 7 }, { participantId: B, label: "Gobelin 2", part: 7 }] });
    // En solo, ou hors combat, rien n'attend : la répartition par défaut s'applique.
    expect(retenirLaReserve({ ...base, solo: true }).aRepartir).toBeNull();
    expect(retenirLaReserve({ ...base, solo: false, combatId: null }).effects).toHaveLength(3);
    vi.unstubAllEnvs();
  });
});
