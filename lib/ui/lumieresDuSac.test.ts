import { describe, expect, it } from "vitest";
import { allumer, baisserLeCapuchon, lumiereDeLObjet } from "@/src/core/rules/lumieres";
import { lumieresAllumees } from "./lumieresDuSac";

describe("V4-187 (esquisse A) — la pastille de flamme du Sac", () => {
  it("rend, par ligne du sac, les minutes qui restent et le capuchon", () => {
    const torche = { ...allumer(lumiereDeLObjet("torch")!, { ligneId: "t1", porteur: "ilse", round: null }), remainingRounds: 535 };
    const lanterne = baisserLeCapuchon(allumer(lumiereDeLObjet("lantern-hooded")!, { ligneId: "l1", porteur: "ilse", round: null }), true);
    expect(lumieresAllumees([torche, lanterne])).toEqual({ t1: { minutes: 54, capuchonBaisse: false }, l1: { minutes: 360, capuchonBaisse: true } });
    expect(lumieresAllumees([])).toEqual({});
  });
});
