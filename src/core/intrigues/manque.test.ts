import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { conditionDe, DANS_LE_BESOIN, graineDeLaCondition, pression } from "../worldgen/condition";
import { castIntrigue } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { avecLeManque, manqueDesIntrigues } from "./manque";
import { advanceIntrigue, startIntrigue } from "./progress";
import { VIVIER_DES_GABARITS } from "./vivierEssai";

const ville = zSettlementBlockData.parse({ __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland" });
const gabarit = (cle: string) => INTRIGUE_TEMPLATES.find((t) => t.key === cle)!;
const nee = (cle: string) => {
  const t = gabarit(cle);
  return { t, ...startIntrigue(castIntrigue(t, VIVIER_DES_GABARITS, 1, { playerMayTakeRoles: false })!, t, 10) };
};

describe("ce que les intrigues disent du manque (V4-221)", () => {
  it("une dette impayée qui aboutit ruine : la personne est dans le besoin partout où on la croise", () => {
    const { t, state } = nee("dette_impayee");
    const fin = advanceIntrigue(state, t, { personStates: {} }, 200).state;
    const debiteur = fin.roles.debiteur!;
    const manque = manqueDesIntrigues([fin]);
    expect(manque.get(debiteur)).toEqual({ ruinee: true });
    const c = conditionDe({ seed: graineDeLaCondition(ville, debiteur), archetype: "marchand_etabli", ...manque.get(debiteur) }, ville);
    expect(c.aisance).toBe("destitute");
    expect(c.dette?.poids).toBe("heavy");
  });

  it("qui a été pris parce qu'il n'avait plus rien le reste, quel que soit son identifiant", () => {
    const { state } = nee("besogne_du_manque");
    // La personne calculée est devenue une page : son identifiant change, sa condition non.
    const page = { ...state, roles: { ...state.roles, demuni: "une-page" } };
    const manque = manqueDesIntrigues([page]);
    expect(manque.get("une-page")).toEqual({ demunie: true });
    expect(pression(conditionDe({ seed: graineDeLaCondition(ville, "une-page"), archetype: "noble", ...manque.get("une-page") }, ville))).toBeGreaterThanOrEqual(DANS_LE_BESOIN);
  });
});

describe("avecLeManque", () => {
  const gens = avecLeManque(VIVIER_DES_GABARITS.people, ville, VIVIER_DES_GABARITS.siteId, new Map());

  it("donne une pression à chaque personne de la ville, jamais au personnage ni aux gens d'ailleurs", () => {
    expect(gens.filter((p) => p.siteId === VIVIER_DES_GABARITS.siteId).every((p) => p.pression !== undefined)).toBe(true);
    expect(gens.find((p) => p.id === "contact_ostral")!.pression).toBeUndefined();
    expect(avecLeManque([{ ...gens[0]!, isPlayer: true, pression: undefined }], ville, gens[0]!.siteId, new Map())[0]!.pression).toBeUndefined();
  });

  it("une ville qui a faim met plus de gens dans le besoin", () => {
    const affamee = zSettlementBlockData.parse({ ...ville, wealth: "modeste", history_present: { stability: null, epidemic: null, refugees: 0, war: null, famine: { since: 998, end: null, force: 0.6, source: "f" } } });
    const beaucoup = Array.from({ length: 300 }, (_, i) => ({ ...VIVIER_DES_GABARITS.people[21]!, id: `p${i}` }));
    const dans = (v: typeof ville) => avecLeManque(beaucoup, v, VIVIER_DES_GABARITS.siteId, new Map()).filter((p) => p.pression! >= DANS_LE_BESOIN).length;
    expect(dans(affamee)).toBeGreaterThan(dans(ville));
  });
});
