import { describe, expect, it } from "vitest";
import { ceQuOnDitDesSiens } from "@/src/i18n/naissancesFr";
import { SeededRng } from "../dice/rng";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { Aisance } from "../worldgen/condition";
import { parenteDeLaVille, partDesFoyersAPlusieurs, partSansConjoint } from "../worldgen/parente";
import { HAUTS_PRES, SARRANQUE, ville } from "../worldgen/parenteEssai";
import { creerCalculFamilial, type ContexteFamilial, type Foyer, type Proche } from "./family";
import { parenteDuFoyer } from "./heritage";
import { agesSelonLEspece, facteurDeRichesse, partDesMortsJeunes, semaineDeSaison, VOIES, voiesOuvertes, type NaissancesDeLaVille } from "./naissances";
import { naissancesDeLaVille } from "./naissancesEnVille";

const GRAINE = 424242;
const ESSAI = ville({ valeurs: {} });
const ORDINAIRE: NaissancesDeLaVille = { instruite: false, part: 0.3, rites: "none", temple: true, unions: "one", enfants: "lesser", accueil: "tolerated", lignage: 0, commerce: 0, servitude: false };

const calcul = (v: Partial<NaissancesDeLaVille>, aisance: Aisance, ctx: Partial<ContexteFamilial> = {}, essai = ESSAI) => {
  const parente = parenteDeLaVille(essai);
  return creerCalculFamilial(GRAINE, {
    population: 3_000,
    parente: { parente, plusieurs: partDesFoyersAPlusieurs(essai, parente), seuls: partSansConjoint(essai, parente), lignage: false, enfants: v.enfants ?? "lesser" },
    naissances: { ville: { ...ORDINAIRE, ...v }, aisance: () => aisance },
    ...ctx,
  });
};
const enfants = (f: Foyer): Proche[] => f.proches.filter((p) => p.lien === "child");
const foyers = (c: ReturnType<typeof calcul>, n = 4_000) => Array.from({ length: n }, (_, i) => c.familleDe(`p-${i}`));
const moyenne = (l: readonly number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const vivants = (v: Partial<NaissancesDeLaVille>, a: Aisance) => moyenne(foyers(calcul(v, a)).map((f) => enfants(f).length));

describe("combien d'enfants (V4-387, specs/societes.md §4.6 bis)", () => {
  it("dans une ville ordinaire, les foyers aisés ont plus d'enfants vivants que les pauvres", () => {
    const [pauvre, moyen, aise] = [vivants({}, "poor"), vivants({}, "enough"), vivants({}, "wealthy")];
    expect(pauvre).toBeLessThan(moyen);
    expect(moyen).toBeLessThan(aise);
    expect(aise / pauvre).toBeGreaterThan(1.15);
  });

  it("là où l'on s'instruit et où l'on soigne, ils en ont moins", () => {
    expect(vivants({ instruite: true }, "wealthy")).toBeLessThan(vivants({ instruite: true }, "poor"));
    expect(facteurDeRichesse(true, "wealthy")).toBe(0.85);
  });

  it("les pauvres en perdent plus, et le soin comme la magie en gardent", () => {
    const perdus = (part: number, a: Aisance) => moyenne(foyers(calcul({ part }, a)).map((f) => f.perdus ?? 0));
    expect(perdus(0.3, "poor")).toBeGreaterThan(perdus(0.3, "wealthy"));
    expect(perdus(0.1, "enough")).toBeLessThan(perdus(0.4, "enough"));
    const v = { misere: false, epidemie: false, soin: false, magie: false };
    expect(partDesMortsJeunes(v)).toBe(0.3);
    expect(partDesMortsJeunes({ ...v, misere: true, epidemie: true })).toBe(0.5);
    expect(partDesMortsJeunes({ ...v, soin: true, magie: true })).toBe(0.1);
  });

  it("le même foyer se redit pareil, et le conjoint a perdu les mêmes enfants", () => {
    const a = calcul({}, "enough");
    const b = calcul({}, "enough");
    let vus = 0;
    for (const f of foyers(a, 400)) {
      expect(b.familleDe(f.personneId)).toEqual(f);
      const conjoint = f.proches.find((p) => p.lien === "spouse");
      if (!conjoint || !f.perdus) continue;
      vus++;
      expect(a.familleDe(conjoint.id).perdus).toBe(f.perdus);
    }
    expect(vus).toBeGreaterThan(20);
  });
});

describe("les cinq voies (V4-387)", () => {
  const MEMES: Partial<ContexteFamilial> = { situation: () => "married", memeGenre: () => true };

  it("un couple de même genre a des enfants là où la ville reconnaît ces unions, et chacun dit sa voie", () => {
    const f = foyers(calcul({ accueil: "ordinary" }, "comfortable", MEMES), 1_500);
    const avec = f.filter((x) => enfants(x).length > 0);
    expect(avec.length / f.length).toBeGreaterThan(0.25);
    for (const x of avec) for (const e of enfants(x)) {
      expect(VOIES).toContain(e.voie);
      expect(e.horsUnion).toBeUndefined();
      expect(e.adopte === true).toBe(e.voie === "adoption");
    }
    const rares = foyers(calcul({ accueil: "repressed" }, "comfortable", MEMES), 1_500).filter((x) => enfants(x).length > 0);
    expect(rares.length).toBeLessThan(avec.length / 4);
  });

  it("là où l'union n'est pas admise, l'enfant qui n'est pas adopté a le rang d'un enfant né hors union", () => {
    for (const x of foyers(calcul({ accueil: "tolerated" }, "comfortable", MEMES), 1_500)) for (const e of enfants(x)) expect(e.horsUnion === true).toBe(e.voie !== "adoption");
  });

  it("la plupart des couples n'ont besoin de personne", () => {
    const f = foyers(calcul({}, "enough", { situation: () => "married", memeGenre: () => false })).filter((x) => enfants(x).length > 0);
    const autrement = f.filter((x) => enfants(x).some((e) => e.voie)).length / f.length;
    expect(autrement).toBeGreaterThan(0.02);
    expect(autrement).toBeLessThan(0.09);
  });

  it("porter pour d'autres suit la ville : don de la parenté, contrat du commerce, contrainte de la servitude", () => {
    const poids = (v: Partial<NaissancesDeLaVille>, maniere: string, aisance: Aisance = "wealthy") => voiesOuvertes({ qui: "men", aisance }, { ...ORDINAIRE, ...v }).find((x) => x.voie === "carried" && x.maniere === maniere)?.poids ?? 0;
    expect(poids({ lignage: 0.5 }, "gift")).toBeGreaterThan(poids({}, "gift"));
    expect(poids({ commerce: 0.5 }, "contract")).toBeGreaterThan(poids({}, "contract"));
    expect(poids({ commerce: 0.5 }, "contract", "poor")).toBe(0);
    expect(poids({}, "bondage")).toBe(0);
    expect(poids({ servitude: true }, "bondage")).toBeGreaterThan(0);
  });

  it("aucun rite tant que le réglage dit « aucun » ; rare, il faut un temple et des moyens", () => {
    const rite = (v: Partial<NaissancesDeLaVille>, aisance: Aisance) => voiesOuvertes({ qui: "women", aisance }, { ...ORDINAIRE, ...v }).some((x) => x.voie === "rite");
    expect(rite({}, "wealthy")).toBe(false);
    expect(rite({ rites: "rare" }, "wealthy")).toBe(true);
    expect(rite({ rites: "rare" }, "poor")).toBe(false);
    expect(rite({ rites: "rare", temple: false }, "wealthy")).toBe(false);
    expect(rite({ rites: "common", temple: false }, "poor")).toBe(true);
  });
});

describe("la façon d'une espèce (V4-387)", () => {
  const l = Array.from({ length: 6 }, (_, i) => ({ age: 20 - 3 * i }));
  it("des portées, des jumeaux, ou rien ; jamais un enfant de plus", () => {
    expect(agesSelonLEspece(l, undefined, new SeededRng(1))).toEqual(l);
    expect(agesSelonLEspece(l, "litter", new SeededRng(1)).map((e) => e.age)).toEqual([20, 20, 20, 11, 11, 11]);
    const jumeaux = Array.from({ length: 200 }, (_, g) => agesSelonLEspece(l, "twins", new SeededRng(g)));
    expect(jumeaux.every((x) => x.length === 6)).toBe(true);
    expect(jumeaux.some((x) => new Set(x.map((e) => e.age)).size < 6)).toBe(true);
    // Des jumeaux, jamais des triplés.
    expect(jumeaux.every((x) => x.every((e) => x.filter((y) => y.age === e.age).length <= 2))).toBe(true);
  });
  it("une saison des naissances tient en treize semaines", () => {
    const s = Array.from({ length: 52 }, (_, i) => semaineDeSaison(i));
    expect([Math.min(...s), Math.max(...s)]).toEqual([10, 22]);
  });
});

describe("ce que la page en dit (V4-387)", () => {
  const page = (p: Partial<SettlementBlockData["history_present"]> = {}, reste: Partial<SettlementBlockData> = {}): SettlementBlockData =>
    ({
      __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland", climate: { mean_temp_c: 12 }, trades: [], peoples: [{ key: "k", share: 100 }], ...reste,
      history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, mores: [0, 0, 0, 0, 0, 0], intimates: [0, 0, 0, 0], values: Array(18).fill(0), ancestry: { peoples: [{ key: "k", share: 100, climate: null }] }, kinship: {}, ...p },
    }) as unknown as SettlementBlockData;
  const lue = (v: SettlementBlockData) => naissancesDeLaVille(v, parenteDuFoyer(v)!);

  it("le réglage du rite, la misère, la servitude et l'espèce viennent de la page", () => {
    expect(lue(page()).rites).toBe("none");
    expect(lue(page({ kinship: { rites: "common" } })).rites).toBe("common");
    expect(lue(page({}, { wealth: "modeste" })).part).toBeGreaterThan(lue(page()).part);
    expect(lue(page({ kinship: { hungry: true } })).part).toBeGreaterThan(lue(page()).part);
    const espece = { people: "k", name: "Kobold", lifespan: 100, adult: 6, births: "litter" as const };
    expect(lue(page({ species: [espece], ancestry: { peoples: [{ key: "k", share: 80, climate: null }] } } as never)).facon).toBe("litter");
  });

  it("dans un monde où la parenté est restée simple, il n'y a rien à lire", () => {
    expect(parenteDuFoyer(page({ kinship: undefined }))).toBeNull();
  });
});

describe("ce qu'on en dit (V4-387)", () => {
  const e = (p: Partial<Proche> = {}): Proche => ({ id: "e", lien: "child", age: 4, vivant: true, calcule: true, ...p });
  it("les vivants à tout le monde, les morts à qui l'on se confie, un donneur secret à personne", () => {
    expect(ceQuOnDitDesSiens({ proches: [e(), e()], perdus: 2 })).toEqual({ enfants: "J'ai deux enfants.", perdus: "Deux de mes enfants sont morts en bas âge.", cache: null });
    expect(ceQuOnDitDesSiens({ proches: [e({ voie: "adoption", adopte: true })] }).enfants).toBe("J'ai un enfant. Il est venu par adoption.");
    const secret = ceQuOnDitDesSiens({ proches: [e({ voie: "donor", maniere: "secret" })] });
    expect(secret.enfants).toBe("J'ai un enfant.");
    expect(secret.cache).toContain("je le tais");
    const force = { proches: [e({ voie: "carried", maniere: "bondage" })] };
    expect(ceQuOnDitDesSiens(force).cache).toBeNull();
    expect(ceQuOnDitDesSiens(force, true).cache).toContain("pas libre");
    const tu = ceQuOnDitDesSiens({ proches: [e({ voie: "carried", maniere: "gift", horsUnion: true })] });
    expect(tu.enfants).toBe("J'ai un enfant.");
    expect(tu.cache).toContain("par amitié");
  });
});

it("les sociétés d'essai gardent leurs unions : les naissances ne touchent ni aux conjoints ni aux parents", () => {
  for (const s of [SARRANQUE, HAUTS_PRES]) {
    const [avec, sans] = [calcul({}, "poor", {}, s), calcul({}, "poor", { naissances: undefined }, s)];
    for (let i = 0; i < 300; i++) {
      const liens = (c: typeof avec) => c.familleDe(`p-${i}`).proches.filter((p) => p.lien === "spouse" || p.lien === "parent").map((p) => p.id);
      expect(liens(avec)).toEqual(liens(sans));
    }
  }
});

it("deux femmes que le wiki marie ont leurs enfants autrement, jamais nés hors union sans qu'on sache comment", () => {
  let vus = 0;
  for (let i = 0; i < 300; i++) {
    const foyer = calcul({ accueil: "ordinary" }, "enough", { relations: [{ from: `p-${i}`, type: "married_to", to: `q-${i}` }], genres: new Map([[`p-${i}`, "f"], [`q-${i}`, "f"]]) }).familleDe(`p-${i}`);
    const enfants = foyer.proches.filter((p) => p.lien === "child");
    for (const e of enfants) expect(e.voie).toBeDefined();
    vus += enfants.length;
  }
  expect(vus).toBeGreaterThan(50);
});
