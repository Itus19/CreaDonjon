import { describe, expect, it } from "vitest";
import { isFacetKey } from "../rules/facets";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import type { PriceListOffer } from "../schemas/blocks/priceList";
import { priceCp } from "../rules/priceList";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import { FAMILLES_DE_DENREES, nomDeLaFamille, NIVEAUX_D_ABONDANCE } from "./familles";
import { avecLaLoiDesDrogues, editsConnus, facetteDEdit, OCTROI, peageDeLaPorte, phraseDeLEdit, POLITIQUES, PRIX_FIXE, SURCOTE, zPolitiquesDuLieu, type PolitiqueDuLieu } from "./politiques";
import { appliquerLeMarche, commerceDuMonde, commerceSousPolitiques, facteurPourQuiVend, horsDesEtals, marcheSousPolitiquesSeules, sousLaPolitique, type DenreeAuMarche } from "./prix";

const denree = (d: Partial<DenreeAuMarche>): DenreeAuMarche => ({ niveau: "ordinaire", facteur: 1, raison: null, ...d });

describe("les prix sous une politique (V4-87)", () => {
  const commerce = commerceDuMonde(MONDE_ESSAI, undefined);

  it("sous un prix fixé, aucun prix ne dépasse le prix officiel, et ce qui manque n'est pas en vente libre", () => {
    let manques = 0;
    for (const s of MONDE_ESSAI.sites) {
      const libre = commerce.marche(s.id)!;
      const fixe = commerce.marche(s.id, FAMILLES_DE_DENREES.map((family) => ({ policy: "price_cap", family })))!;
      for (const f of FAMILLES_DE_DENREES) {
        expect(fixe[f].facteur, `${s.id} ${f}`).toBeLessThanOrEqual(PRIX_FIXE);
        expect(horsDesEtals(fixe[f])).toBe(libre[f].niveau === "penurie");
        if (libre[f].niveau === "penurie") manques += 1;
      }
    }
    expect(manques).toBeGreaterThan(0);
  });

  it("même avec une mauvaise monnaie, le prix officiel tient", () => {
    expect(sousLaPolitique(denree({ niveau: "rare", facteur: 3, monnaie: 2 }), "price_cap")).toEqual({ niveau: "rare", facteur: 1, politique: "price_cap", raison: "prix_fixe" });
  });

  it("un monopole, une taxe, un permis et une régie montent le prix, et qui vend n'en touche rien", () => {
    for (const p of ["monopoly", "tax", "licensed", "state_run"] as const) {
      const d = sousLaPolitique(denree({}), p);
      expect(d.facteur).toBe(SURCOTE[p]);
      expect(d.facteur).toBeGreaterThan(1);
      expect(facteurPourQuiVend(d)).toBeCloseTo(p === "tax" ? 1 - OCTROI : 1);
    }
  });

  it("une réquisition vide les étals, un interdit retire tout de la vente libre", () => {
    const libre = denree({ niveau: "rare", facteur: 2, raison: "manque" });
    expect(horsDesEtals(sousLaPolitique(libre, "requisition"))).toBe(true);
    const interdite = sousLaPolitique(denree({ niveau: NIVEAUX_D_ABONDANCE[NIVEAUX_D_ABONDANCE.length - 1]! }), "ban");
    expect(horsDesEtals(interdite)).toBe(true);
    expect(facteurPourQuiVend(interdite)).toBe(0);
  });

  it("ce que le MJ pose sur une ville remplace l'édit de l'État, dans cette ville seulement", () => {
    const [a, b] = MONDE_ESSAI.sites;
    const history = { __v: 1, startYear: 0, presentYear: MONDE_ESSAI.presentYear, climate: { globalAnomalyC: 0, centuryTrendC: 0 }, towns: [a!, b!].map((s) => [s.id, 0, [[0, "x"]], 1_000, 0, null, null, [], []]), states: [], ruins: [], grudges: [], present: { towns: [], states: [], regions: [], edicts: [["x", POLITIQUES.indexOf("tax"), FAMILLES_DE_DENREES.indexOf("drink"), 290]] } } as unknown as HistorySummary;
    const monde = commerceDuMonde(MONDE_ESSAI, history);
    expect(monde.marche(a!.id)!.drink.politique).toBe("tax");
    const libre = commerceSousPolitiques(monde, a!.id, []);
    expect(libre.marche(a!.id)!.drink.politique).toBeUndefined();
    expect(libre.marche(b!.id)!.drink.politique).toBe("tax");
  });

  it("une ville hors de la carte suit ce que le MJ y règle, au prix de base pour le reste", () => {
    const offres: PriceListOffer[] = [
      { id: "a", label: "Vin", group: "drinks", price: { amount: 2, coin: "sp" }, family: "drink" },
      { id: "b", label: "Truite", group: "mains", price: { amount: 4, coin: "sp" }, family: "fish" },
      { id: "c", label: "Pain", group: "mains", price: { amount: 1, coin: "sp" }, family: "grain" },
    ];
    expect(marcheSousPolitiquesSeules([])).toBeNull();
    const { offers, ecarts } = appliquerLeMarche(offres, marcheSousPolitiquesSeules([{ policy: "ban", family: "drink" }, { policy: "monopoly", family: "fish" }]));
    expect(offers.map((o) => [o.id, priceCp(o.price)])).toEqual([["b", 60], ["c", 10]]);
    expect(ecarts.map((e) => [e.famille, e.raison, e.absente])).toEqual([["drink", "interdit", true], ["fish", "monopole", false]]);
  });

  it("l'État commande aussi à la pêche et à la chasse du pays", () => {
    const truite: PriceListOffer = { id: "b", label: "Truite", group: "mains", price: { amount: 4, coin: "sp" }, family: "fish" };
    const maigre = new Map([["b", { famille: "fish", niveau: "rare" }]]) as unknown as Parameters<typeof appliquerLeMarche>[2];
    const sous = (policy: PolitiqueDuLieu["policy"]) => appliquerLeMarche([truite], marcheSousPolitiquesSeules([{ policy, family: "fish" }]), maigre).offers;
    expect(sous("ban")).toEqual([]);
    expect(priceCp(sous("price_cap")[0]!.price)).toBeLessThanOrEqual(40);
  });
});

describe("dire et retenir une politique", () => {
  const politiques: PolitiqueDuLieu[] = [{ policy: "monopoly", family: "salt", since: 290 }, { policy: "tax", family: "drink" }];

  it("le personnage ne connaît que ce qu'il a appris, et seulement tant que c'est en vigueur", () => {
    expect(isFacetKey(facetteDEdit("salt"))).toBe(true);
    expect(editsConnus([facetteDEdit("salt"), facetteDEdit("grain"), "law:theft"], politiques)).toEqual([politiques[0]]);
  });

  it("une phrase par politique, avec l'année quand elle est connue", () => {
    expect(phraseDeLEdit(politiques[0]!)).toBe("Monopole du sel, depuis l'an 290 : une seule maison a le droit de vendre, et elle vend cher.");
    for (const policy of POLITIQUES) for (const family of FAMILLES_DE_DENREES) expect(phraseDeLEdit({ policy, family })).not.toMatch(/undefined|\bde le\b|\bde les\b/);
  });

  it("nomme chaque famille seule dans une liste", () => {
    expect(FAMILLES_DE_DENREES.map(nomDeLaFamille)).toEqual(expect.arrayContaining(["Sel", "Fruits et légumes", "Viande"]));
    for (const f of FAMILLES_DE_DENREES) expect(nomDeLaFamille(f)).toMatch(/^\p{Lu}/u);
    expect(new Set(FAMILLES_DE_DENREES.map(nomDeLaFamille)).size).toBe(FAMILLES_DE_DENREES.length);
  });

  it("une porte ne se paie que là où l'on taxe, plus cher avec des bêtes", () => {
    expect(peageDeLaPorte([politiques[0]!], true)).toBe(0);
    expect(peageDeLaPorte(politiques, false)).toBe(2);
    expect(peageDeLaPorte(politiques, true)).toBe(5);
  });

  it("refuse deux politiques pour une même denrée", () => {
    expect(zPolitiquesDuLieu.safeParse([{ policy: "tax", family: "salt" }, { policy: "ban", family: "salt" }]).success).toBe(false);
  });
});

describe("les drogues suivent la même règle — V4-217", () => {
  it("le statut légal d'un État vaut une politique, sauf si la ville en règle déjà une", () => {
    expect(avecLaLoiDesDrogues([], [4, 0, 0, 0])).toEqual([{ policy: "ban", family: "drugs" }]);
    expect(avecLaLoiDesDrogues([], [1, 0, 0, 0])).toEqual([{ policy: "tax", family: "drugs" }]);
    expect(avecLaLoiDesDrogues([], [0, 4, 4, 4])).toEqual([]);
    expect(avecLaLoiDesDrogues([], undefined)).toEqual([]);
    const posee = [{ policy: "licensed", family: "drugs" }] as const;
    expect(avecLaLoiDesDrogues(posee, [4, 0, 0, 0])).toBe(posee);
  });
});
