import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { MORES_AXES } from "../worldgen/moeurs";
import { NOUVELLES_VALEURS } from "../worldgen/valeurs";
import type { RegleDHeritage } from "../family/heritage";
import { phraseDuGeste } from "../../i18n/biensFr";
import { aSaVille, prixDUneMaison, type Logis } from "../economie/logement";
import { compteDeSaison, graineDeSaison } from "./comptes";
import { zFonctionTenue, type Fonction, type FonctionTenue } from "./fonction";
import { accorderLeLogis, accorderLeRegistre, bienASaisir, bienDontIlParle, biensEnVente, biensHerites, causeDeLImpaye, louer, gestesDuBien, maisonsOuRentrer, marcher, paroleDeBien, pourLouer, perteDeLaSaison, prixDeRevente, prixDuBien, reglerLeBien, reprendre, vivreUnBien } from "./posseder";
import { fonctionsDUnPnj } from "./registre";
import { villeDesFonctions } from "./ville";

const page = (h: object = {}): SettlementBlockData =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 8_000, zone: "ville", wealth: "modeste", biome: "grassland",
    history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 }, ...h },
  });
const BRUMEVAL = page();
const ville = { ...villeDesFonctions(BRUMEVAL), landlord: "houses" as const };
const QUARTIERS = ["market", "craftsmen", "slum", "farm"] as const;
const vente = biensEnVente(ville, "cite", QUARTIERS);
const de = (objet: string) => vente.find((b) => b.objet === objet)!;
const tenir = (f: Fonction, plus: Partial<FonctionTenue> = {}): FonctionTenue => ({ fonction: f, depuis: 10, aCompter: 11, duCp: 0, coffreCp: 0, ...plus });
const ODILE = { nom: "Odile", seed: 12 };
const maison = tenir({ ...de("house").fonction, quartier: "market", id: "owner:maison" });
const vivre = (t: FonctionTenue, saison: number, plus: object = {}) => vivreUnBien(t, { saison, bourseCp: 100_000, ville, page: BRUMEVAL, graine: 7, talent: "fair", desNotres: true, ...plus });

describe("ce qui se vend, et à quel prix (V4-294, specs/societes.md §12.3)", () => {
  it("une maison vaut quinze ans de son loyer, comme au logis ; une terre, quinze ans de sa rente", () => {
    const m = vente.find((b) => b.objet === "house" && b.quartier === "market")!;
    expect(m.prixCp).toBe(Math.round(prixDUneMaison({ ville: ville.services, landlord: "houses", quartier: "market" })! / 100) * 100);
    expect(de("land").prixCp).toBe(prixDuBien(de("land").fonction, ville));
    expect(de("land").prixCp).toBeGreaterThan(0);
  });
  it("là où les murs sont au trône, ni maison ni échoppe ; un navire dans un port ; des parts là où une compagnie tient le négoce ; rien au réglage simple", () => {
    const objets = (v: typeof ville | object) => new Set(biensEnVente({ ...ville, ...v }, "cite", QUARTIERS).map((b) => b.objet));
    expect(objets({ landlord: "crown" })).toEqual(new Set(["land"]));
    expect(objets({ port: true }).has("ship")).toBe(true);
    expect(objets({ secteurs: { trade: { retient: 0.4, entry: "open", owner: "company" } } }).has("shares")).toBe(true);
    expect(biensEnVente({ ...ville, services: null }, "cite", QUARTIERS)).toEqual([]);
  });
  it("on revend un dixième de moins, dettes déduites ; de force, la moitié", () => {
    const prix = prixDuBien(maison.fonction, ville);
    expect(prixDeRevente(maison, ville)).toBe(Math.round((prix * 0.9) / 100) * 100);
    expect(prixDeRevente({ ...maison, duCp: 500 }, ville)).toBe(prixDeRevente(maison, ville) - 500);
    expect(bienASaisir([maison, tenir(de("land").fonction)], ville, "cite", 1)!.cp).toBeLessThan(prixDeRevente(maison, ville));
    expect(bienASaisir([maison], ville, "ailleurs", 1)).toBeNull();
    expect(bienASaisir([maison], ville, "cite", 0)).toBeNull();
  });
});

describe("les saisons d'un bien", () => {
  it("un PNJ propriétaire suit les mêmes comptes", () => {
    const [f] = fonctionsDUnPnj({ id: "mira", cityId: "cite", quartier: "market", toit: "own" });
    const r = vivre(tenir({ ...maison.fonction, id: f!.id, decisions: { use: "live" } }), 13);
    expect(r.comptes).toEqual([0, 1].map((k) => compteDeSaison(f!, { talent: "fair", absence: k }, ville, graineDeSaison(7, f!, 11 + k))));
  });

  it("louée, elle rapporte ; une saison sans loyer laisse une dette et une cause, une bonne saison la rembourse", () => {
    const louee = louer(maison, ODILE);
    expect(louee.fonction.decisions.use).toBe("let");
    let t = louee;
    let vuImpaye = false;
    let vuRendu = false;
    for (let s = 12; s < 90; s++) {
      const avant = t.locataire!.duCp;
      const r = vivre(t, s);
      if (!r.tenue) break;
      expect(zFonctionTenue.safeParse(r.tenue).success).toBe(true);
      if (r.impaye) {
        vuImpaye = true;
        expect(r.tenue.locataire!.duCp).toBe(avant + r.impaye.cp);
        expect(r.tenue.locataire!.cause).toBe(r.impaye.cause);
      } else if (avant > 0) {
        vuRendu = true;
        expect(r.renduCp).toBe(avant);
        expect(r.tenue.locataire).toEqual({ ...ODILE, duCp: 0 });
      }
      t = r.tenue;
    }
    expect([vuImpaye, vuRendu]).toEqual([true, true]);
  });

  it("la cause se lit : la disette avant tout, puis un loyer trop haut, puis sa vie à elle", () => {
    expect(causeDeLImpaye(maison.fonction, 1, { ...ville, famine: true }, BRUMEVAL)).toBe("famine");
    expect(causeDeLImpaye({ ...maison.fonction, decisions: { rent: "high" } }, 1, ville, BRUMEVAL)).toBe("rent_too_high");
    const siennes = new Set(Array.from({ length: 200 }, (_, seed) => causeDeLImpaye(maison.fonction, seed, ville, BRUMEVAL)));
    expect(siennes.has("poverty") && siennes.has("bad_year")).toBe(true);
  });

  it("les marches : remettre, saisir la moitié, mettre dehors ; rien à remettre à qui ne doit rien", () => {
    const doit = { ...louer(maison, ODILE), locataire: { ...ODILE, duCp: 900, cause: "no_work" as const } };
    expect(marcher(doit, "forgive")).toEqual({ tenue: { ...doit, locataire: { ...ODILE, duCp: 0 } }, recuCp: 0 });
    expect(marcher(doit, "seize")!.recuCp).toBe(450);
    expect(marcher(doit, "evict")!.tenue).toMatchObject({ fonction: { decisions: { use: "empty" } } });
    expect(marcher(doit, "evict")!.tenue.locataire).toBeUndefined();
    expect(marcher(louer(maison, ODILE), "forgive")).toBeNull();
    expect(marcher(maison, "evict")).toBeNull();
  });

  it("un an sans rien payer, et l'on saisit ; deux ans vide, et l'on s'y installe", () => {
    const vide = { ...reprendre(maison, "empty"), fonction: { ...maison.fonction, decisions: { use: "empty", upkeep: "good" } } };
    let t: FonctionTenue | null = vide;
    let s = 12;
    for (; t && s < 30; s++) t = vivre(t, s, { bourseCp: 0 }).tenue;
    expect(s - 1).toBe(16);
    expect(vivre(vide, 16, { bourseCp: 0 }).tenue!.occupee).toBeUndefined();
    expect(vivre(vide, 11 + 9).tenue?.occupee).toBe(true);
    expect(vivre(louer(maison, ODILE), 11 + 9).tenue?.occupee).toBeUndefined();
  });

  it("le feu, la garnison, l'enclosure : chacun à sa part de chance, et nul autre bien", () => {
    const part = (f: Fonction, v: object, desNotres = true, incidents: "fire"[] = []) => Array.from({ length: 2_000 }, (_, graine) => perteDeLaSaison(f, { incidents }, { ...ville, ...v }, { graine, desNotres })).filter(Boolean).length / 2_000;
    const terre = de("land").fonction;
    expect(part(maison.fonction, {})).toBe(0);
    expect(part(maison.fonction, {}, true, ["fire"])).toBeCloseTo(0.25, 1);
    expect(part({ ...maison.fonction, decisions: { upkeep: "none" } }, {}, true, ["fire"])).toBe(1);
    expect(part(maison.fonction, { occupee: true })).toBe(0);
    expect(part(maison.fonction, { occupee: true }, false)).toBeCloseTo(0.1, 1);
    expect(part(maison.fonction, { landlord: "commons" })).toBeCloseTo(0.1, 1);
    expect(part(terre, { enclot: true })).toBeCloseTo(0.05, 1);
    expect(part({ ...terre, gens: 10 }, { enclot: true })).toBe(0);
  });
});

describe("le registre et le logis disent la même chose", () => {
  const logis = (plus: Partial<Logis> = {}): Logis => ({ cityId: "cite", toit: "own", quartier: "market", parMoisCp: 0, prochaine: 1, impayes: 0, arriereCp: 0, ...plus });
  const nom = () => "Sa maison";
  it("une maison d'avant le registre y entre, habitée ou vide ; rien ne s'y met deux fois", () => {
    const t = accorderLeRegistre([], logis({ biens: [{ cityId: "loin", quartier: "slum" }] }), 10, nom);
    expect(t.map((x) => [x.fonction.cityId, x.fonction.decisions.use])).toEqual([["cite", "live"], ["loin", "empty"]]);
    expect(accorderLeRegistre(t, logis({ biens: [{ cityId: "loin", quartier: "slum" }] }), 12, nom)).toEqual(t);
  });
  it("un logis gardé au site de la carte retrouve sa ville (parties d'avant)", () => {
    expect(aSaVille(logis({ cityId: "port" }), { cityId: "cite", siteId: "port" })!.cityId).toBe("cite");
    const bon = logis();
    expect(aSaVille(bon, { cityId: "cite", siteId: "port" })).toBe(bon);
    expect(aSaVille(logis({ cityId: "port" }), { cityId: null })!.cityId).toBe("port");
  });
  it("quand il loge ailleurs, elle est vide et il peut y rentrer ; louée, elle le reste, et ne le loge plus", () => {
    const t = accorderLeRegistre([], logis(), 10, nom);
    const parti = logis({ toit: "inn" });
    expect(accorderLeRegistre(t, parti, 11, nom)[0]!.fonction.decisions.use).toBe("empty");
    expect(maisonsOuRentrer(t, parti)).toEqual([{ cityId: "cite", quartier: "market" }]);
    const louee = [louer(t[0]!, ODILE)];
    expect(accorderLeRegistre(louee, parti, 11, nom)).toEqual(louee);
    expect(maisonsOuRentrer(t, logis())).toEqual([]);
    expect(maisonsOuRentrer(louee, parti)).toEqual([]);
    expect(accorderLeLogis(logis(), louee)!.toit).toBe("street");
    expect(accorderLeLogis(logis(), [], t)!.toit).toBe("street");
    expect(accorderLeLogis(logis(), t)).toEqual(logis());
    expect(accorderLeLogis(logis({ toit: "inn", biens: [{ cityId: "cite", quartier: "market" }] }), [], t)!.biens).toBeUndefined();
  });
});

describe("ce que la coutume laisse à qui prend la relève", () => {
  const regle = (inheritance: RegleDHeritage["inheritance"]): RegleDHeritage => ({ lignage: false, enfants: "equal" as RegleDHeritage["enfants"], authority: "shared" as RegleDHeritage["authority"], inheritance });
  const enfants = [{ id: "ainee", age: 30, genre: "f" as const }, { id: "cadet", age: 20, genre: "m" as const }];
  const part = (inheritance: RegleDHeritage["inheritance"] | null, heritierId: string, lien: "enfant" | "fratrie" | "apprenti" = "enfant", qui = enfants) => biensHerites(3, { regle: inheritance && regle(inheritance), lien, heritierId, enfants: qui });
  it("l'aînée prend tout, le partage arrondit pour qui joue, l'indivis garde tout, une terre commune ne donne rien", () => {
    expect([part("eldest", "ainee"), part("eldest", "cadet"), part("youngest", "cadet"), part("partition", "cadet"), part("undivided", "cadet"), part("none", "ainee"), part(null, "cadet")]).toEqual([3, 0, 3, 2, 3, 0, 3]);
  });
  it("la fratrie à défaut d'enfant ; l'apprentissage ne donne pas les murs", () => {
    expect([part("eldest", "soeur", "fratrie"), part("eldest", "soeur", "fratrie", []), part("eldest", "app", "apprenti", []), part(null, "app", "apprenti")]).toEqual([0, 3, 0, 3]);
  });
});

describe("ce que dit le personnage", () => {
  it("chaque phrase de l'écran est comprise, pour chaque bien et chaque quartier", () => {
    const gestes = ["acheter", "vendre", "louer", "reprendre", "monter", "baisser", "usuel", "soigner", "negliger", "forgive", "seize", "evict"] as const;
    for (const geste of gestes)
      for (const objet of ["house", "shop", "land", "ship", "shares"] as const)
        for (const quartier of ["slum", "gate", "craftsmen", "market", "merchant", "patriciate"] as const) {
          const phrase = phraseDuGeste(geste, { objet, quartier });
          expect([phrase, paroleDeBien(phrase)]).toEqual([phrase, { geste, objet, quartier: objet === "house" || objet === "shop" ? quartier : null }]);
        }
    expect(paroleDeBien(phraseDuGeste("evict", maison.fonction, true))?.geste).toBe("evict");
    expect([pourLouer(phraseDuGeste("acheter", maison.fonction)), pourLouer("J'achète une échoppe.")]).toEqual([true, false]);
  });
  it("ce qu'on propose suit l'état du bien ; monter et baisser vont d'un cran", () => {
    const louee = louer(maison, ODILE);
    expect(gestesDuBien(maison)).toEqual(["louer", "vendre"]);
    expect(gestesDuBien(louee)).toEqual(["monter", "baisser", "reprendre", "vendre"]);
    expect(gestesDuBien({ ...louee, locataire: { ...ODILE, duCp: 5 } })).toEqual(["forgive", "seize", "evict", "baisser"]);
    expect(gestesDuBien({ ...maison, occupee: true })).toEqual(["evict", "vendre"]);
    const haut = reglerLeBien(louee, "monter")!;
    expect(haut.fonction.decisions.rent).toBe("high");
    expect(reglerLeBien(haut, "monter")).toBeNull();
    expect(reglerLeBien(haut, "baisser")!.fonction.decisions.rent).toBe("usual");
  });
  const dit = (t: string) => paroleDeBien(t);
  it.each([
    ["J'achète une échoppe, quartier des artisans.", { geste: "acheter", objet: "shop", quartier: "craftsmen" }],
    ["J'achète une terre près de la ville.", { geste: "acheter", objet: "land", quartier: null }],
    ["J'achète une maison pour la louer, quartier du marché.", { geste: "acheter", objet: "house", quartier: "market" }],
    ["Je vends ma maison du quartier du marché.", { geste: "vendre", objet: "house", quartier: "market" }],
    ["Je loue ma maison à Odile.", { geste: "louer", objet: "house", quartier: null }],
    ["Je mets mon échoppe en location.", { geste: "louer", objet: "shop", quartier: null }],
    ["Je baisse le loyer de ma maison.", { geste: "baisser", objet: "house", quartier: null }],
    ["Je monte le loyer de mon échoppe.", { geste: "monter", objet: "shop", quartier: null }],
    ["J'efface la dette de qui loue ma maison.", { geste: "forgive", objet: "house", quartier: null }],
    ["Je saisis les meubles de qui loue ma maison.", { geste: "seize", objet: "house", quartier: null }],
    ["Je mets dehors qui loue ma maison.", { geste: "evict", objet: "house", quartier: null }],
    ["Je reprends ma maison.", { geste: "reprendre", objet: "house", quartier: null }],
    ["J'entretiens mieux ma maison.", { geste: "soigner", objet: "house", quartier: null }],
  ])("%s", (texte, attendu) => expect(dit(texte)).toEqual(attendu));
  it.each(["J'achète une maison.", "Je vends mon épée.", "J'achète des pommes de terre.", "Je sors de ma maison.", "Je mets ma maison en ordre.", "Le marchand vend sa maison.", "Je monte sur le navire.", "Je loue une chambre."])("rien : %s", (t) => expect(dit(t)).toBeNull());

  it("de quel bien il parle : le seul, celui qu'il nomme, celui qui l'appelle ; sinon on demande", () => {
    const echoppe = tenir(de("shop").fonction);
    const autre = { ...louer(tenir({ ...maison.fonction, id: "b", quartier: "slum" }), ODILE), locataire: { ...ODILE, duCp: 10 } };
    const p = (texte: string) => bienDontIlParle([maison, echoppe, autre], "cite", dit(texte)!);
    expect(p("Je vends mon échoppe.")).toBe(echoppe);
    expect(p("Je vends ma maison.")).toBe("lequel");
    expect(p("Je vends ma maison du quartier du marché.")).toBe(maison);
    expect(p("J'efface la dette de mon locataire.")).toBe(autre);
    expect(bienDontIlParle([maison], "loin", dit("Je vends ma maison.")!)).toBeNull();
  });
});
