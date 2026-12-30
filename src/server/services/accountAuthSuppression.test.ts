import { beforeEach, describe, expect, it, vi } from "vitest";

const ecritures: { table: string; patch: Record<string, unknown> }[] = [];
let refus: { message: string } | null = null;

function requete(table: string) {
  let patch: Record<string, unknown> | null = null;
  const q = {
    select: () => q,
    update: (p: Record<string, unknown>) => ((patch = p), q),
    eq: () => q,
    then: (suite: (r: unknown) => unknown) => {
      if (patch) ecritures.push({ table, patch });
      const data = table === "campaign_characters" ? [{ campaign_id: "c", entity_id: "e" }] : [{ id: "i", revoked_at: null }];
      return Promise.resolve({ data, error: null }).then(suite);
    },
  };
  return q;
}

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/serviceAccountAuth", () => ({
  createAccountAuthServiceClient: () => ({
    from: requete,
    auth: { admin: { getUserById: async () => ({ data: { user: { id: "u" } } }), deleteUser: async () => ({ error: refus }) } },
  }),
}));

const { deleteAnyAccount } = await import("./accountAuth");

describe("deleteAnyAccount", () => {
  beforeEach(() => {
    ecritures.length = 0;
    refus = null;
  });

  it("supprime un compte sans contenu", async () => {
    expect(await deleteAnyAccount("u")).toEqual({ ok: true });
    expect(ecritures).toHaveLength(2);
  });

  it("dit le refus de la base et rend le personnage et l'invitation", async () => {
    refus = { message: "violates foreign key constraint" };
    expect(await deleteAnyAccount("u")).toEqual({ ok: false, reason: "has_content" });
    expect(ecritures.slice(2)).toEqual([
      { table: "campaign_characters", patch: { user_id: "u" } },
      { table: "campaign_invites", patch: { claimed_by_user_id: "u", revoked_at: null } },
    ]);
  });
});
