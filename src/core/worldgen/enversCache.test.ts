import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { blocSansLEnvers } from "./enversCache";

/** Une ville dont chaque secret porte un mot reconnaissable. */
export const VILLE_SECRETE = {
  __v: 1, seed: 7, population: 5_000, zone: "bourg", wealth: "correcte", biome: "temperate_deciduous_forest",
  history_present: {
    stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0,
    shadow: { graft: 6, raided: ["vice:gambling"] },
    vice: { users: 0.11, weight: 0.07, laws: [4, 4, 4, 2] },
    faiths: [{ id: "a", name: "La Flamme", family: null, share: 8, status: "first", ways: [] }, { id: "secrete-339", name: "FOI_SECRETE_339", family: null, share: 2, status: "hidden", ways: [] }],
    traces: [{ key: "hidden_resistance", since: 900, crisis: "revolt", borrowed: false }, { key: "inquisition", since: 900, crisis: "revolt", borrowed: false }],
    society: { classes: [8, 80, 5, 4, 3], institutions: [{ key: "temple_order", force: 8, since: 700, origin: "crisis" }, { key: "smugglers", force: 5, since: 800, origin: "crisis" }], guild_hidden: true },
  },
};

describe("la page d'une ville pour qui n'est pas MJ — V4-339, règle 5", () => {
  it("garde la loi, et rien de l'envers", () => {
    zSettlementBlockData.parse(VILLE_SECRETE);
    const envoye = blocSansLEnvers("settlement", VILLE_SECRETE) as typeof VILLE_SECRETE;
    const texte = JSON.stringify(envoye);
    for (const secret of ["FOI_SECRETE_339", "secrete-339", "hidden_resistance", "smugglers", "guild_hidden", "graft", "raided", "vice:gambling", "0.11", "0.07"]) expect(texte, secret).not.toContain(secret);
    // Ce qui est puni reste dit : la loi est publique.
    expect(envoye.history_present.vice.laws).toEqual([4, 4, 4, 2]);
    expect(envoye.history_present.faiths.map((f) => f.name)).toEqual(["La Flamme"]);
    expect(envoye.history_present.traces.map((t) => t.key)).toEqual(["inquisition"]);
    expect(zSettlementBlockData.safeParse(envoye).success).toBe(true);
  });

  it("une ville illisible part sans son histoire ; les autres blocs ne bougent pas", () => {
    expect(blocSansLEnvers("settlement", { population: "beaucoup", history_present: VILLE_SECRETE.history_present })).toEqual({ population: "beaucoup" });
    const texte = { __v: 1, segments: [] };
    expect(blocSansLEnvers("text", texte)).toBe(texte);
  });
});
