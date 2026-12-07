import { describe, expect, it } from "vitest";
import { recollerFil } from "./recollerFil";
import type { FilItem } from "@/lib/solo/types";

const it_ = (id: string, seq: number): FilItem => ({ id, seq, createdAt: "2026-12-07T10:00:00Z", kind: "narration", text: id, npcReaction: null });
const ids = (l: FilItem[]) => l.map((i) => i.id);

describe("recollerFil", () => {
  it("garde les éléments d'avant `depuis` et remplace ceux de la plage relue", () => {
    const connus = [it_("a", 1), it_("b", 2), it_("c", 3)];
    const lus = [it_("b2", 2), it_("c", 3), it_("d", 4)];
    expect(ids(recollerFil(connus, lus, 2, true))).toEqual(["a", "b2", "c", "d"]);
  });

  it("sans `apres` (annuler un tour, retour de la mort), le fil lu remplace tout : rien d'annulé ne reste", () => {
    const connus = [it_("a", 1), it_("b", 2), it_("c", 3)];
    expect(ids(recollerFil(connus, [it_("a", 1)], 0, false))).toEqual(["a"]);
  });

  it("sans fil connu, la réponse est le fil", () => {
    expect(ids(recollerFil(null, [it_("a", 1)], 5, true))).toEqual(["a"]);
  });
});
