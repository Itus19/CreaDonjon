import { describe, expect, it } from "vitest";
import { corpsASigner, zDemandeDeSignature } from "./demandeDeSignature";

const CAMPAGNE = "39335772-0a92-4ce8-befd-4a0e7eb42bb0";
const COMBAT = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const POSE = { key_id: "k1", nonce: "3b241101-e2bb-4255-8caf-4136c566a962", issued_at: "2026-12-27T12:00:00.000Z" };

describe("la demande de signature (V4-4)", () => {
  it("complète le corps avec la clé, le nonce et l'heure de qui signe", () => {
    expect(corpsASigner({ genre: "lecture", corps: { campaign_id: CAMPAGNE, combat_id: COMBAT } }, POSE)).toEqual({ campaign_id: CAMPAGNE, combat_id: COMBAT, ...POSE });
  });

  it("l'heure et la clé glissées dans le corps ne comptent pas ; le nonce d'un jeton, si", () => {
    const corps = corpsASigner({ genre: "lecture", nonce: COMBAT, corps: { campaign_id: CAMPAGNE, combat_id: COMBAT, key_id: "autre", issued_at: "2030-01-01T00:00:00.000Z" } }, POSE);
    expect(corps).toMatchObject({ key_id: "k1", issued_at: POSE.issued_at, nonce: COMBAT });
  });

  it("refuse un champ hors liste, un autre genre, ou un corps d'un autre genre", () => {
    expect(() => corpsASigner({ genre: "lecture", corps: { campaign_id: CAMPAGNE, combat_id: COMBAT, changes: [] } }, POSE)).toThrow();
    expect(() => corpsASigner({ genre: "fenetre_reprendre", corps: { campaign_id: CAMPAGNE, combat_id: COMBAT } }, POSE)).toThrow();
    expect(zDemandeDeSignature.safeParse({ genre: "autre", corps: { campaign_id: CAMPAGNE } }).success).toBe(false);
    expect(zDemandeDeSignature.safeParse({ genre: "lecture", corps: {} }).success).toBe(false);
  });
});
