import { describe, expect, it, vi } from "vitest";

const membres = vi.hoisted(() => ({ ids: ["joue"] as string[], lectures: 0 }));
vi.mock("@/src/server/repos/campaigns", () => ({
  isCampaignMember: async (_s: unknown, p: { userId: string }) => {
    membres.lectures += 1;
    return membres.ids.includes(p.userId);
  },
  listCampaignMembers: async () => membres.ids.map((user_id) => ({ campaign_id: "c", user_id, role: "player", joined_at: "" })),
}));

import { joueCeSolo, quiTientLaPartie } from "./quiJoue";

const solo = { id: "c", mode: "solo", gm_user_id: null };

describe("qui joue une partie solo", () => {
  it("une partie solo naît sans MJ : la personne qui l'a créée la joue, une autre non", async () => {
    expect(await joueCeSolo({} as never, solo, "joue")).toBe(true);
    expect(await joueCeSolo({} as never, solo, "autre")).toBe(false);
    expect(await quiTientLaPartie({} as never, solo)).toBe("joue");
  });

  it("une partie solo qui porte encore un MJ n'est qu'à lui, sans lecture de plus", async () => {
    membres.lectures = 0;
    expect(await joueCeSolo({} as never, { ...solo, gm_user_id: "mj" }, "mj")).toBe(true);
    expect(await joueCeSolo({} as never, { ...solo, gm_user_id: "mj" }, "joue")).toBe(false);
    expect(membres.lectures).toBe(0);
  });

  it("une partie de table n'est jamais un solo", async () => {
    expect(await joueCeSolo({} as never, { ...solo, mode: "campaign", gm_user_id: "mj" }, "mj")).toBe(false);
    expect(await quiTientLaPartie({} as never, { ...solo, mode: "campaign" })).toBeNull();
  });
});
