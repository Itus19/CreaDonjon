import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { conditionDe, DANS_LE_BESOIN, graineDeLaCondition, pression } from "../worldgen/condition";
import { castIntrigue } from "./casting";
import { personStatesOf } from "./catchUp";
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

  it("V4-216 : une bande ne tente que des gens que le manque presse, jamais contre une ligne rouge, ni là où il n'y en a pas", () => {
    const misere = { stability: null, epidemic: null, refugees: 0, war: null, famine: { since: 998, end: null, force: 0.6, source: "f" } };
    const sans = zSettlementBlockData.parse({ ...ville, wealth: "modeste", history_present: misere });
    const avec = zSettlementBlockData.parse({ ...ville, wealth: "modeste", history_present: { ...misere, bands: [{ id: "b", genre: "brigands", cause: "famine", effectif: 40, chefs: ["Aude"], ville: "Gué", vers: ["Ostral"] }] } });
    const beaucoup = Array.from({ length: 300 }, (_, i) => ({ ...VIVIER_DES_GABARITS.people[21]!, id: `p${i}`, archetype: "journalier", poles: {} }));
    const tentes = (gens: Parameters<typeof avecLeManque>[0], v: typeof ville) => avecLeManque(gens, v, VIVIER_DES_GABARITS.siteId, new Map()).filter((p) => p.tenteeParUneBande);
    const pris = tentes(beaucoup, avec);
    expect(pris.length).toBeGreaterThan(0);
    expect(pris.length).toBeLessThan(300);
    expect(pris.every((p) => p.pression! >= DANS_LE_BESOIN)).toBe(true);
    expect(tentes(beaucoup, sans)).toEqual([]);
    expect(tentes(beaucoup.map((p) => ({ ...p, lignes: ["Ne prendra jamais la route avec une bande."] })), avec)).toEqual([]);
    expect(tentes(beaucoup.map((p) => ({ ...p, age: 11 })), avec)).toEqual([]);
  });

  it("qui est parti avec la bande a quitté la ville, et reste dans le besoin", () => {
    const { t, state } = nee("l_appel_de_la_bande");
    const fin = advanceIntrigue(state, t, { personStates: {} }, 200).state;
    expect(personStatesOf([fin])[fin.roles.tente!]).toBe("fled");
    expect(manqueDesIntrigues([fin]).get(fin.roles.tente!)).toEqual({ demunie: true });
  });
});

describe("l'amour caché (V4-49)", () => {
  const stricte = zSettlementBlockData.parse({ ...ville, history_present: { stability: null, famine: null, epidemic: null, refugees: 0, war: null, mores: [0, 0, 0, 0, 0, 0], intimates: [-8, -8, -8, -8] } });
  const beaucoup = (age?: number) => Array.from({ length: 200 }, (_, i) => ({ ...VIVIER_DES_GABARITS.people[21]!, id: `p${i}`, amourCache: undefined, ...(age === undefined ? {} : { age }) }));
  const caches = (v: typeof ville, age?: number) => avecLeManque(beaucoup(age), v, VIVIER_DES_GABARITS.siteId, new Map()).filter((p) => p.amourCache).length;

  it("n'existe que là où les usages refusent, et jamais sans un âge adulte connu", () => {
    expect(caches(stricte, 35)).toBeGreaterThan(5);
    expect(caches(ville, 35)).toBe(0);
    expect(caches(stricte, 17)).toBe(0);
    expect(caches(stricte)).toBe(0);
  });

  it("qui a été pris pour ce secret le garde en devenant une page", () => {
    const { state } = nee("secret_d_amour");
    const manque = manqueDesIntrigues([{ ...state, roles: { ...state.roles, amour_cache: "une-page" } }]);
    expect(manque.get("une-page")).toEqual({ amourCache: true });
    expect(avecLeManque([{ ...beaucoup(35)[0]!, id: "une-page" }], stricte, VIVIER_DES_GABARITS.siteId, manque)[0]!.amourCache).toBe(true);
  });
});
