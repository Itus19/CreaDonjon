import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { lirePlacement, lireTeleport, signerPlacement, signerTeleport } = await import("./jetonsDeDeplacement");

const CLE = { id: "k1", secret: Buffer.alloc(32, 7) };
const AUTRE = { id: "k2", secret: Buffer.alloc(32, 9) };
const COMBAT = "39335772-0a92-4ce8-befd-4a0e7eb42bb0";
const LIGNE = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const ENTITE = "3b241101-e2bb-4255-8caf-4136c566a962";
const T0 = new Date("2026-12-11T12:00:00.000Z");

describe("V4-147 — les jetons signés de la fenêtre « la cible bouge »", () => {
  it("une place signée se relit telle quelle", () => {
    const j = signerPlacement({ combatId: COMBAT, participantId: LIGNE, point: { x: 3.5, y: -1 }, now: T0 }, CLE);
    expect(lirePlacement(j, CLE, T0)).toMatchObject({ combat: COMBAT, participant: LIGNE, x: 3.5, y: -1 });
  });

  it("une autre clé, un corps retouché ou un jeton périmé : refusé", () => {
    const j = signerPlacement({ combatId: COMBAT, participantId: LIGNE, point: { x: 3, y: 0 }, now: T0 }, CLE);
    expect(lirePlacement(j, AUTRE, T0)).toBeNull();
    const [corps, sig] = j.split(".");
    const triche = Buffer.from(Buffer.from(corps!, "base64url").toString("utf8").replace('"x":3', '"x":30'), "utf8").toString("base64url");
    expect(lirePlacement(`${triche}.${sig}`, CLE, T0)).toBeNull();
    expect(lirePlacement(j, CLE, new Date(T0.getTime() + 11 * 60 * 1000))).toBeNull();
  });

  it("un jeton de téléportation n'est pas une place, et inversement", () => {
    const tp = signerTeleport({ combatId: COMBAT, participantId: LIGNE, entityId: ENTITE, porteeM: 9, decrit: false, now: T0 }, CLE);
    expect(lireTeleport(tp, CLE, T0)).toMatchObject({ range_m: 9, described: false, entity: ENTITE });
    expect(lirePlacement(tp, CLE, T0)).toBeNull();
    const pl = signerPlacement({ combatId: COMBAT, participantId: LIGNE, point: { x: 0, y: 0 }, now: T0 }, CLE);
    expect(lireTeleport(pl, CLE, T0)).toBeNull();
  });
});
