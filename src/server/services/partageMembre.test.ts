import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  user: null as { id: string } | null,
  world: null as { id: string; slug: string } | null,
  joueuse: false,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}), getAuthUser: async () => etat.user }));
vi.mock("@/src/server/services/worlds", () => ({ getWorldBySlug: async () => etat.world }));
vi.mock("@/src/server/services/permissions", () => ({ isPlayerOnlyInWorld: async () => etat.joueuse }));

import { adresseDuWikiJoueuse } from "./partageMembre";

const demande = { worldId: "m1", worldSlug: "valdoria", entitySlug: "prologue" };

describe("adresseDuWikiJoueuse (V4-391)", () => {
  beforeEach(() => {
    etat.user = { id: "u1" };
    etat.world = { id: "m1", slug: "valdoria" };
    etat.joueuse = true;
  });

  it("envoie une joueuse connectée sur la même fiche du wiki des joueuses", async () => {
    expect(await adresseDuWikiJoueuse(demande)).toBe("/m/valdoria/joueur/wiki/prologue");
    expect(await adresseDuWikiJoueuse({ ...demande, entitySlug: null })).toBe("/m/valdoria/joueur/wiki");
  });

  it("laisse la vue publique à une visite anonyme, hors du monde, ou à qui le mène", async () => {
    etat.user = null;
    expect(await adresseDuWikiJoueuse(demande)).toBeNull();
    etat.user = { id: "u1" };
    etat.world = null;
    expect(await adresseDuWikiJoueuse(demande)).toBeNull();
    etat.world = { id: "autre", slug: "valdoria" };
    expect(await adresseDuWikiJoueuse(demande)).toBeNull();
    etat.world = { id: "m1", slug: "valdoria" };
    etat.joueuse = false;
    expect(await adresseDuWikiJoueuse(demande)).toBeNull();
  });
});
