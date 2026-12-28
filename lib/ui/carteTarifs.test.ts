import { describe, expect, it } from "vitest";
import { corrigerOffre, idNouvelleOffre, libelleRichesse, mesureDeLOffre, phraseDeLaCarte, rubriquesDeLaCarte } from "./carteTarifs";
import type { PriceListOffer } from "@/src/core/schemas/blocks/priceList";

const OFFRES: PriceListOffer[] = [
  { id: "drinks-1", label: "Bière", group: "drinks", price: { amount: 4, coin: "cp" } },
  { id: "lodging-1", label: "Une nuit", group: "lodging", price: { amount: 5, coin: "sp" } },
  { id: "mains-1", label: "Ragoût", group: "mains", price: { amount: 1, coin: "sp" } },
];

describe("rubriquesDeLaCarte", () => {
  it("range les offres dans l'ordre des rubriques et saute les vides", () => {
    expect(rubriquesDeLaCarte(OFFRES).map((r) => [r.libelle, r.offres.map((o) => o.label)])).toEqual([
      ["Hébergement", ["Une nuit"]],
      ["Plats", ["Ragoût"]],
      ["Boissons", ["Bière"]],
    ]);
  });
});

describe("idNouvelleOffre", () => {
  it("prend le rang suivant de la rubrique", () => {
    expect(idNouvelleOffre(OFFRES, "drinks")).toBe("drinks-2");
    expect(idNouvelleOffre(OFFRES, "other")).toBe("other-1");
  });

  it("saute un identifiant déjà pris après une suppression", () => {
    const offres: PriceListOffer[] = [{ id: "drinks-2", label: "Vin", group: "drinks", price: { amount: 2, coin: "sp" } }];
    expect(idNouvelleOffre(offres, "drinks")).toBe("drinks-3");
  });
});

describe("libelleRichesse", () => {
  it("lit le libellé de l'axe du générateur Taverne", () => {
    expect(libelleRichesse("reputee")).toBe("Réputée");
    expect(libelleRichesse("inconnue")).toBe("inconnue");
    expect(libelleRichesse(null)).toBeNull();
  });
});

describe("corrigerOffre", () => {
  const truite: PriceListOffer = { id: "mains-2", label: "Truite", group: "mains", price: { amount: 2, coin: "sp" }, family: "fish" };

  it("un prix réécrit à la main ne suit plus sa denrée", () => {
    expect(corrigerOffre(truite, { ...truite, price: { amount: 3, coin: "sp" } })).toEqual({ id: "mains-2", label: "Truite", group: "mains", price: { amount: 3, coin: "sp" } });
  });

  it("un plat renommé ou changé de rubrique suit sa nouvelle denrée", () => {
    expect(corrigerOffre(truite, { ...truite, label: "Gigot d'agneau" }).family).toBe("meat");
    expect(corrigerOffre(truite, { ...truite, group: "drinks" }).family).toBe("drink");
    expect(corrigerOffre(truite, { ...truite, group: "other" }).family).toBeUndefined();
  });

  it("une offre au prix écrit à la main le reste", () => {
    expect(corrigerOffre(OFFRES[2], { ...OFFRES[2], label: "Truite" }).family).toBeUndefined();
  });
});

describe("la carte qui suit le pays (V4-80)", () => {
  const mangue: PriceListOffer = { id: "goods-mangue", label: "Mangues", group: "goods", price: { amount: 2, coin: "cp" }, local: true, wild: { family: "fruits", species: "mangifera_indica", edible: true } };

  it("ne le dit que si le pays y a mis quelque chose", () => {
    expect(phraseDeLaCarte({ offers: OFFRES })).toBeNull();
    expect(phraseDeLaCarte({ offers: [...OFFRES, { ...mangue, wild: undefined }] })).toBe("La carte change avec la semaine, la saison et le pays.");
    expect(phraseDeLaCarte({ shop: "market", offers: [mangue] })).toBe("L'étal change avec la semaine, la saison et le pays.");
  });

  it("donne la mesure d'une denrée, d'une herbe, et marque un plat du pays", () => {
    expect(mesureDeLOffre(mangue)).toBe("250 g");
    expect(mesureDeLOffre({ wild: { family: "herbs", species: "x", edible: false } })).toBe("une poignée");
    expect(mesureDeLOffre({ wild: { family: "wood", species: "x", edible: false } })).toBe("2 kg");
    expect(mesureDeLOffre({ local: true })).toBe("du pays");
    expect(mesureDeLOffre(OFFRES[0]!)).toBeNull();
  });
});
