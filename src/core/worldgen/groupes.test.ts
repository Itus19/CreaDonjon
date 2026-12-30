import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { formeDeSociete, FORMES_DE_SOCIETE, GENRES_DE_GROUPE, groupesDe, POSSEDANTS_ORDINAIRES, villeDuPresent, type VilleDesGroupes } from "./groupes";
import { VALEURS, type Valeur } from "./valeurs";

const valeurs = (v: Partial<Record<Valeur, number>> = {}) => VALEURS.map((c) => v[c] ?? 0);
const VILLE: VilleDesGroupes = {
  population: 6_000,
  richesse: 0,
  emprise: 0,
  valeurs: valeurs(),
  classes: [0.09, 0.8, 0.03, 0.03, 0.05],
  institutions: [],
  metiers: [{ cle: "pecheur", part: 0.6 }, { cle: "tisserand", part: 0.4 }],
  fois: [{ cle: "a", part: 1, statut: "first" }],
  peuples: [{ cle: "nord", part: 0.7, regne: true }, { cle: "sud", part: 0.3, regne: false }],
  asservis: 0,
  servitudeAdmise: false,
  traces: new Set(),
  bandes: [],
  maisons: [],
};
const ville = (v: Partial<VilleDesGroupes>): VilleDesGroupes => ({ ...VILLE, ...v });
const trouver = (v: VilleDesGroupes, genre: string, cle: string) => groupesDe(v).find((g) => g.genre === genre && g.cle === cle);

describe("les groupes d'une ville (§2.2)", () => {
  it("une ville sans institution n'a que des groupes peu organisés", () => {
    const g = groupesDe(VILLE);
    expect(g.length).toBeGreaterThan(5);
    for (const x of g) expect(x.organisation, `${x.genre} ${x.cle}`).toBeLessThanOrEqual(0.1);
  });

  it("lit la bourse des classes sur la part des possédants du travail (V4-332)", () => {
    const classe = (possedants: number | undefined, cle: string) => groupesDe(VILLE, "orders", possedants).find((g) => g.genre === "class" && g.cle === cle)!.bourse;
    expect(classe(POSSEDANTS_ORDINAIRES, "owners")).toBe(classe(undefined, "owners"));
    expect(classe(0.55, "owners")).toBeGreaterThan(classe(undefined, "owners"));
    expect(classe(0.55, "workers")).toBeLessThan(classe(undefined, "workers"));
    expect(classe(0.12, "owners")).toBeLessThan(classe(undefined, "owners"));
  });

  it("une institution organise sa classe, une guilde ses métiers", () => {
    const v = ville({ institutions: [{ cle: "craft_guilds", force: 0.8 }] });
    expect(trouver(v, "institution", "craft_guilds")!.organisation).toBeGreaterThan(0.7);
    expect(trouver(v, "class", "workers")!.organisation).toBeGreaterThan(0.7);
    expect(trouver(v, "class", "clergy")!.organisation).toBeLessThanOrEqual(0.1);
    expect(trouver(v, "trade", "pecheur")!.organisation).toBeGreaterThan(0.7);
  });

  it("une compagnie de l'ombre se cache, et n'organise pas sa classe au grand jour", () => {
    const v = ville({ institutions: [{ cle: "smugglers", force: 1 }] });
    expect(trouver(v, "institution", "smugglers")!.secret).toBe(true);
    expect(trouver(v, "class", "outcasts")!.organisation).toBeLessThanOrEqual(0.1);
  });

  it("les fois ne sont des groupes que s'il y en a plusieurs ; une foi persécutée s'organise en secret", () => {
    expect(groupesDe(VILLE).some((g) => g.genre === "faith")).toBe(false);
    const v = ville({ fois: [{ cle: "a", part: 0.8, statut: "first" }, { cle: "b", part: 0.2, statut: "hidden" }] });
    expect(trouver(v, "faith", "b")).toMatchObject({ secret: true, organisation: 0.5 });
    expect(trouver(v, "faith", "a")!.rang).toBeGreaterThan(trouver(v, "faith", "b")!.rang);
  });

  it("le peuple qui règne n'est pas un groupe ; une minorité persécutée perd son rang", () => {
    expect(trouver(VILLE, "people", "nord")).toBeUndefined();
    expect(trouver(ville({ traces: new Set(["persecution"]) }), "people", "sud")!.rang).toBeLessThan(trouver(VILLE, "people", "sud")!.rang);
  });

  it("les gens asservis ne s'organisent que par une résistance cachée", () => {
    expect(trouver(ville({ asservis: 0.1 }), "bonded", "bonded")).toMatchObject({ secret: false, bourse: 0 });
    expect(trouver(ville({ asservis: 0.1, traces: new Set(["hidden_resistance"]) }), "bonded", "bonded")).toMatchObject({ secret: true, organisation: 0.5 });
  });

  it("l'égalité rapproche les rangs, la gloire les écarte", () => {
    const ecart = (rank: number) => {
      const v = ville({ valeurs: valeurs({ rank }) });
      return trouver(v, "class", "owners")!.rang - trouver(v, "class", "outcasts")!.rang;
    };
    expect(ecart(-1)).toBeCloseTo(0);
    expect(ecart(1)).toBeGreaterThan(ecart(0));
  });

  it("toutes les mesures restent entre 0 et 1, et les genres suivent l'ordre de la liste", () => {
    const v = ville({ richesse: 1, asservis: 0.4, bandes: [{ cle: "x", effectif: 90_000 }], maisons: [{ cle: "m", part: 0.01 }], institutions: [{ cle: "merchant_guild", force: 1 }] });
    const g = groupesDe(v);
    for (const x of g) for (const m of [x.part, x.bourse, x.rang, x.organisation]) expect(m >= 0 && m <= 1).toBe(true);
    const rangs = g.map((x) => GENRES_DE_GROUPE.indexOf(x.genre));
    expect(rangs).toEqual([...rangs].sort((a, b) => a - b));
  });
});

describe("la forme de société (§2.3)", () => {
  const CAS: Record<(typeof FORMES_DE_SOCIETE)[number], Partial<VilleDesGroupes>> = {
    bands: { population: 300, valeurs: valeurs({ rank: -0.5, freedom: 0.5 }) },
    lineages: { classes: [0.05, 0.85, 0.03, 0.02, 0.05], valeurs: valeurs({ kinship: 0.6 }) },
    castes: { valeurs: valeurs({ purity: 0.6, kinship: 0.6, rank: 0.6 }) },
    slave: { asservis: 0.3, servitudeAdmise: true },
    temple: { classes: [0.08, 0.78, 0.07, 0.02, 0.05], valeurs: valeurs({ piety: 0.6 }), institutions: [{ cle: "temple_order", force: 0.8 }] },
    merchant: { richesse: 0.6, valeurs: valeurs({ commerce: 0.6 }), institutions: [{ cle: "merchant_guild", force: 0.8 }] },
    scribal: { emprise: 0.4, valeurs: valeurs({ law: 0.6, knowledge: 0.6 }), institutions: [{ cle: "school", force: 0.4 }] },
    orders: {},
  };
  it.each(FORMES_DE_SOCIETE)("%s se lit sur ce que la ville porte", (f) => expect(formeDeSociete(ville(CAS[f]))).toBe(f));

  it("une ville sans valeurs nouvelles est toujours à ordres", () => {
    for (const f of FORMES_DE_SOCIETE) {
      const v = ville(CAS[f]);
      expect(formeDeSociete({ ...v, valeurs: v.valeurs.map((x, k) => (k < 10 ? x : null)) })).toBe("orders");
    }
  });

  it("dans une société de maisons, ce sont les maisons et les âges qui parlent, jamais les classes", () => {
    for (const f of ["bands", "lineages"] as const) {
      const genres = new Set(groupesDe(ville(CAS[f])).map((g) => g.genre));
      expect(genres.has("class"), f).toBe(false);
      expect(genres.has("house") && genres.has("age_set"), f).toBe(true);
    }
  });

  it("là où l'on naît dans son métier, le métier tient ses gens sans guilde", () => {
    expect(trouver(ville(CAS.castes), "trade", "pecheur")!.organisation).toBeGreaterThan(0.5);
  });
});

describe("la page d'une ville", () => {
  const PAGE = { __v: 1, seed: 1, population: 3_000, zone: "bourg", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [{ key: "sud", share: 1 }, { key: "nord", share: 3 }], trades: [{ key: "pecheur", share: 1 }] };

  it("écrite à la main, elle se lit sans erreur : à ordres, sans classes", () => {
    const v = villeDuPresent(zSettlementBlockData.parse(PAGE));
    expect(formeDeSociete(v)).toBe("orders");
    expect(groupesDe(v).map((g) => `${g.genre}:${g.cle}`)).toEqual(["trade:pecheur", "people:sud"]);
  });

  it("née de l'histoire, elle porte ses classes, ses institutions et ses fois", () => {
    const v = villeDuPresent(
      zSettlementBlockData.parse({
        ...PAGE,
        history_present: {
          stability: 0.6, famine: null, epidemic: null, refugees: 0, war: null,
          society: { classes: [9, 80, 3, 3, 5], institutions: [{ key: "school", since: 812, force: 5, origin: "wealth" }] },
          bondage: { law: [2, 0, 0, 0, 0, 0, 0, 0], share: 12, origin: null, market: "open" },
        },
      }),
      30,
    );
    expect(v).toMatchObject({ emprise: 0.3, asservis: 0.12, servitudeAdmise: true, institutions: [{ cle: "school", force: 0.5 }] });
    expect(new Set(groupesDe(v).map((g) => g.genre))).toEqual(new Set(["class", "institution", "trade", "people", "bonded"]));
  });
});
