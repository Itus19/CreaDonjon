import { describe, expect, it } from "vitest";
import { FAMILLES_DE_DENREES } from "../economie/familles";
import { FORMES_DE_SERVITUDE, ADMISE, INTERDITE } from "./servitude";
import { VALEURS, type Valeur } from "./valeurs";
import {
  changementDuTravail,
  constructsAuTravail,
  facteurDuPrixDuTravail,
  lienDominant,
  maitresALongueVie,
  mortsAuTravail,
  visageDuGrief,
  METIERS_IMPURS,
  SECTEURS,
  SECTEUR_DE_LA_FAMILLE,
  metiersImpurs,
  partDesPossedants,
  poidsDesSecteurs,
  portesDuSecours,
  regimeDeTravail,
  regimesDeTravail,
  secoursDe,
  zLabourEcrit,
  type VilleDuTravail,
} from "./travail";

/** Une ville ordinaire : chaque valeur à zéro, aucune institution, aucune loi. */
function ville(p: Partial<VilleDuTravail> & { val?: Partial<Record<Valeur, number>> } = {}): VilleDuTravail {
  const { val = {}, ...reste } = p;
  return {
    forme: "orders",
    valeurs: VALEURS.map((v) => val[v] ?? 0),
    population: 5_000,
    emprise: 0,
    institutions: [],
    politiques: [],
    servitude: null,
    asservis: 0,
    poids: { land: 1, wilds: 0, mines: 0, workshops: 0, trade: 0 },
    ...reste,
  };
}
const loi = (admises: readonly (typeof FORMES_DE_SERVITUDE)[number][]) => FORMES_DE_SERVITUDE.map((f) => (admises.includes(f) ? ADMISE : INTERDITE));

describe("les secteurs", () => {
  it("range chaque famille de denrées dans un seul secteur", () => {
    for (const f of FAMILLES_DE_DENREES) expect(SECTEURS).toContain(SECTEUR_DE_LA_FAMILLE[f]);
    expect(Object.keys(SECTEUR_DE_LA_FAMILLE).sort()).toEqual([...FAMILLES_DE_DENREES].sort());
  });

  it("pèse chaque secteur d'après ce que la ville produit, et donne du négoce à une vraie ville", () => {
    const prod = Object.fromEntries(FAMILLES_DE_DENREES.map((f) => [f, 0])) as Record<(typeof FAMILLES_DE_DENREES)[number], number>;
    prod.grain = 3;
    prod.salt = 2;
    expect(poidsDesSecteurs(prod, 500)).toEqual({ land: 3, wilds: 0, mines: 2, workshops: 0, trade: 0 });
    expect(poidsDesSecteurs(prod, 5_000).trade).toBe(1);
  });
});

describe("les quatre villes du §5.12", () => {
  it("Port-Cendre, ville à esclaves : la terre, les mines et les ateliers aux maisons, en servitude ; le négoce à chacun", () => {
    const v = ville({
      forme: "slave",
      servitude: loi(["chattel", "war_captives"]),
      asservis: 0.3,
      care: "kin",
      poids: { land: 4, wilds: 0, mines: 2, workshops: 2, trade: 1 },
    });
    expect(regimeDeTravail(v, "land")).toEqual({ owner: "house", bond: "bonded", wage_setter: "custom", entry: "open" });
    expect(regimeDeTravail(v, "mines")).toEqual({ owner: "house", bond: "bonded", wage_setter: "custom", entry: "open" });
    expect(regimeDeTravail(v, "workshops")).toMatchObject({ owner: "house", bond: "bonded" });
    expect(regimeDeTravail(v, "trade")).toMatchObject({ owner: "self", bond: "own_account" });
    expect(partDesPossedants(v)).toBeCloseTo(0.55, 5);
    expect(portesDuSecours(v)).toEqual(["kin", "alms"]);
    // Vingt ans de paix : la part asservie fond, et la terre glisse vers la part de fruits.
    expect(regimeDeTravail({ ...v, asservis: 0.1 }, "land")).toMatchObject({ owner: "house", bond: "tenancy" });
  });

  it("Brumeval, ville de guildes : les ateliers fermés à la guilde, le négoce à la guilde, la terre à chacun", () => {
    const v = ville({
      forme: "merchant",
      val: { craft: 0.5, commerce: 0.5, piety: 0.1 },
      institutions: [
        { cle: "craft_guilds", force: 0.8 },
        { cle: "merchant_guild", force: 0.7 },
        { cle: "temple_order", force: 0.3 },
      ],
      care: "guild",
      poids: { land: 2, wilds: 0, mines: 0, workshops: 3, trade: 2 },
    });
    expect(regimeDeTravail(v, "workshops")).toEqual({ owner: "guild", bond: "apprenticeship", wage_setter: "guild", entry: "guild_closed" });
    expect(regimeDeTravail(v, "trade")).toMatchObject({ owner: "guild", bond: "apprenticeship" });
    expect(regimeDeTravail(v, "land")).toMatchObject({ owner: "self" });
    expect(portesDuSecours(v)).toEqual(["guild_chest", "temple_share", "alms"]);
  });

  it("les Aulnes, commune qui partage : la terre et le bois à tous, en service dû ; les ateliers en famille", () => {
    const v = ville({
      forme: "lineages",
      population: 1_200,
      val: { mutual_aid: 0.6, rank: -0.4, kinship: 0.5 },
      care: "kin",
      poids: { land: 2, wilds: 1, mines: 0, workshops: 2, trade: 0 },
    });
    expect(regimeDeTravail(v, "land")).toEqual({ owner: "commons", bond: "service_due", wage_setter: "custom", entry: "open" });
    expect(regimeDeTravail(v, "wilds")).toMatchObject({ owner: "commons", bond: "service_due", wage_setter: "custom" });
    expect(regimeDeTravail(v, "workshops")).toMatchObject({ owner: "self", bond: "household", wage_setter: "custom" });
    expect(partDesPossedants(v)).toBeCloseTo(0.12, 5);
    expect(portesDuSecours(v)).toEqual(["common_share", "kin"]);
  });

  it("Kharsel, ville de régie : la terre, le sel et son négoce à la couronne, à gages fixés par l'usage ; le grain distribué", () => {
    const v = ville({
      forme: "scribal",
      emprise: 0.8,
      val: { novelty: -0.5, mutual_aid: -0.4, kinship: -0.3 },
      politiques: [
        { policy: "state_run", family: "salt" },
        { policy: "state_run", family: "grain" },
      ],
      servitude: loi([]),
      care: "nobody",
      voice: "initiates",
      renteParTete: 2,
      poids: { land: 2, wilds: 0, mines: 3, workshops: 1, trade: 1 },
    });
    expect(regimeDeTravail(v, "land")).toEqual({ owner: "crown", bond: "wage", wage_setter: "custom", entry: "open" });
    expect(regimeDeTravail(v, "mines")).toMatchObject({ owner: "crown", bond: "wage", wage_setter: "custom" });
    expect(regimeDeTravail(v, "trade")).toMatchObject({ owner: "crown" });
    expect(portesDuSecours(v)).toEqual(["dole"]);
    // Le jour où la rente tombe, la caisse ne paie plus.
    expect(portesDuSecours({ ...v, renteParTete: 0.2 })).toEqual([]);
    // La corvée admise, la couronne fait travailler en service.
    expect(regimeDeTravail({ ...v, servitude: loi(["corvee"]) }, "mines")).toMatchObject({ owner: "crown", bond: "bonded" });
  });
});

describe("les tables", () => {
  it("met le prix du travail sous plafond quand la loi le dit, et au marché sinon", () => {
    const v = ville({ poids: { land: 0, wilds: 0, mines: 1, workshops: 0, trade: 0 } });
    expect(regimeDeTravail(v, "mines")).toMatchObject({ owner: "house", bond: "wage", wage_setter: "market" });
    expect(regimeDeTravail({ ...v, lois: { wage_cap: true } }, "mines").wage_setter).toBe("crown");
  });

  it("réserve les métiers d'une société de castes", () => {
    expect(regimeDeTravail(ville({ forme: "castes" }), "workshops").entry).toBe("reserved");
  });

  it("ne lit que les secteurs que la ville a", () => {
    expect(Object.keys(regimesDeTravail(ville()))).toEqual(["land"]);
  });

  it("laisse le MJ écrire un axe, et déduit les autres d'après lui", () => {
    const ecrit = zLabourEcrit.parse({ land: { owner: "temple" } });
    const v = ville({ ecrit, servitude: loi(["temple_servitude"]) });
    expect(regimeDeTravail(v, "land")).toMatchObject({ owner: "temple", bond: "bonded" });
    expect(regimeDeTravail({ ...v, ecrit: { land: { owner: "temple", bond: "wage" } } }, "land")).toMatchObject({ owner: "temple", bond: "wage", wage_setter: "market" });
  });
});

describe("le secours", () => {
  const aulnes = ville({ forme: "lineages", population: 1_200, val: { mutual_aid: 0.6, rank: -0.4, kinship: 0.5 }, care: "kin", poids: { land: 1, wilds: 0, mines: 0, workshops: 0, trade: 0 } });

  it("ouvre la première porte qui s'ouvre pour la personne", () => {
    expect(secoursDe({ desNotres: true }, aulnes)).toBe("common_share");
    expect(secoursDe({ desNotres: false, parente: true }, aulnes)).toBe("kin");
    expect(secoursDe({ desNotres: false }, aulnes)).toBeNull();
  });

  it("ne donne le grain qu'aux citoyens, et la caisse qu'aux membres", () => {
    const kharsel = ville({ forme: "scribal", voice: "initiates", renteParTete: 2, val: { mutual_aid: -0.4 }, care: "nobody" });
    expect(secoursDe({ desNotres: true, citoyen: true }, kharsel)).toBe("dole");
    expect(secoursDe({ desNotres: false }, kharsel)).toBeNull();
    const guilde = ville({ institutions: [{ cle: "craft_guilds", force: 0.5 }], val: { mutual_aid: 0 }, care: "nobody" });
    expect(secoursDe({ desNotres: true, membreDeGuilde: true }, guilde)).toBe("guild_chest");
    expect(secoursDe({ desNotres: true }, guilde)).toBe("alms");
  });
});

describe("les métiers impurs", () => {
  it("n'existent que là où le pur compte", () => {
    expect(metiersImpurs(ville())).toEqual([]);
    expect(metiersImpurs(ville({ val: { purity: 0.4 } }))).toEqual(METIERS_IMPURS);
    expect(METIERS_IMPURS).toHaveLength(5);
  });
});

describe("ce qui fait changer un régime (V4-333, §5.6)", () => {
  const maisons = ville({ val: { rank: 0.4 }, poids: { land: 3, wilds: 0, mines: 0, workshops: 1, trade: 0 } });

  it("paie la terre à gages quand les bras manquent, et à part de fruits quand ils abondent", () => {
    expect(regimeDeTravail(maisons, "land").bond).toBe("tenancy");
    expect(regimeDeTravail({ ...maisons, bras: "short" }, "land").bond).toBe("wage");
    const regie = ville({ politiques: [{ policy: "state_run", family: "grain" }] });
    expect(regimeDeTravail(regie, "land")).toMatchObject({ owner: "crown", bond: "wage" });
    expect(regimeDeTravail({ ...regie, bras: "plenty" }, "land").bond).toBe("tenancy");
  });

  it("borne le prix du travail à trois dixièmes, et l'usage ne bouge pas", () => {
    const marche = ville({ poids: { land: 0, wilds: 0, mines: 1, workshops: 0, trade: 0 } });
    expect(facteurDuPrixDuTravail(marche, "mines")).toBe(1);
    expect(facteurDuPrixDuTravail({ ...marche, bras: "short" }, "mines")).toBeCloseTo(1.3, 9);
    expect(facteurDuPrixDuTravail({ ...marche, bras: "plenty" }, "mines")).toBeCloseTo(0.7, 9);
    expect(facteurDuPrixDuTravail({ ...marche, bras: "short", lois: { wage_cap: true } }, "mines")).toBe(1);
    expect(facteurDuPrixDuTravail({ ...maisons, bras: "short" }, "workshops")).toBeGreaterThan(1);
    expect(facteurDuPrixDuTravail(ville({ val: { novelty: -0.5 }, poids: marche.poids, bras: "short" }), "mines")).toBe(1);
  });

  it("garde un commun à ses trois conditions, et l'enclosure le donne aux maisons", () => {
    const commune = ville({ forme: "lineages", val: { mutual_aid: 0.6, rank: -0.4 }, poids: { land: 1, wilds: 1, mines: 0, workshops: 0, trade: 0 } });
    expect(regimeDeTravail(commune, "wilds").owner).toBe("commons");
    expect(regimeDeTravail({ ...commune, lois: { enclosure: true } }, "wilds").owner).toBe("house");
    expect(regimeDeTravail({ ...commune, lois: { enclosure: true } }, "land").owner).toBe("house");
    // Une grande ville d'ordres ne sait plus qui use du bois : il passe aux maisons.
    expect(regimeDeTravail(ville({ population: 600, poids: commune.poids }), "wilds").owner).toBe("commons");
    expect(regimeDeTravail(ville({ population: 6_000, poids: commune.poids }), "wilds").owner).toBe("house");
  });

  it("nomme le premier secteur qui change, et le fait qui suffit à l'expliquer", () => {
    expect(changementDuTravail(maisons, maisons)).toBeNull();
    expect(changementDuTravail(maisons, { ...maisons, bras: "short" })).toMatchObject({ secteur: "land", de: { bond: "tenancy" }, a: { bond: "wage" }, cause: "hands_short" });
    expect(changementDuTravail({ ...maisons, bras: "short" }, maisons)?.cause).toBe("hands_plenty");
    const commune = ville({ forme: "lineages", val: { mutual_aid: 0.6, rank: -0.4 } });
    expect(changementDuTravail(commune, { ...commune, lois: { enclosure: true } })).toMatchObject({ secteur: "land", cause: "enclosure", a: { owner: "house" } });
    const esclaves = ville({ forme: "slave", asservis: 0.3 });
    expect(changementDuTravail(esclaves, { ...esclaves, asservis: 0.1 })?.cause).toBe("bonded_fade");
    expect(changementDuTravail(maisons, { ...maisons, valeurs: VALEURS.map(() => 0) })?.cause).toBe("values");
  });

  it("met les morts et les constructs à la place des gens", () => {
    expect(regimeDeTravail({ ...maisons, mortsAuTravail: true, asservis: 0.1 }, "land").bond).toBe("bonded");
    expect(mortsAuTravail("mal_vue", true)).toBe(true);
    expect(mortsAuTravail("interdite", true)).toBe(false);
    expect(constructsAuTravail(ville({ val: { craft: 0.5, knowledge: 0.5 } }), 0.4)).toBe(true);
  });

  it("donne au grief de qui travaille le visage de son lien", () => {
    expect(visageDuGrief("wage")).toBe("strike");
    expect(visageDuGrief("own_account")).toBeNull();
    expect(lienDominant(maisons)).toBe("tenancy");
  });

  it("voit les maîtres à longue vie d'une guilde", () => {
    const g = ville({ institutions: [{ cle: "craft_guilds", force: 0.6 }], poids: { land: 0, wilds: 0, mines: 0, workshops: 1, trade: 0 } });
    expect(maitresALongueVie(g, [{ part: 0.6, vie: 350, regne: true }, { part: 0.3, vie: 80, regne: false }])).toBe(true);
    expect(maitresALongueVie(g, [{ part: 0.6, vie: 80, regne: true }, { part: 0.3, vie: 350, regne: false }])).toBe(false);
  });
});
