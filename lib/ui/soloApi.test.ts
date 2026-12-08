import { afterEach, describe, expect, it, vi } from "vitest";
import { raconterTour } from "./soloApi";

/**
 * V3.2-278 — à l'essai V4-8, le récit d'un jet répondait 404 trois fois sur
 * trois, sans qu'on sache si c'était la route (son refus porte une phrase en
 * JSON) ou Next lui-même (une page HTML). L'écran garde maintenant de quoi
 * trancher : la phrase de la route, sinon le statut.
 */
const corps = { entityId: "e", campaignId: "c", worldSlug: "monde" };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("raconterTour, un refus", () => {
  it("garde la phrase de la route quand elle répond en JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "tour introuvable ou pas un roll/player_action" }), { status: 404 })));
    const r = await raconterTour("ev", corps);
    expect(r).toMatchObject({ narration: null, sansNarration: "echec", sansNarrationDetail: "tour introuvable ou pas un roll/player_action" });
  });

  it("garde le statut quand le corps n'est pas du JSON (une page 404 de Next)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<!DOCTYPE html><html></html>", { status: 404, headers: { "content-type": "text/html" } })));
    const r = await raconterTour("ev", corps);
    expect(r).toMatchObject({ narration: null, sansNarration: "echec", sansNarrationDetail: "Le serveur a répondu 404." });
  });
});
