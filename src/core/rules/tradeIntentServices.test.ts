import { describe, expect, it } from "vitest";
import { interpretTrade, type TradeCatalog } from "./tradeIntent";
import type { IntentTarget } from "./intent";
import { TRADE_VERBS_FR } from "../../i18n/fr";

/** V4-97 — à Hornver : Brann (portefaix) à engager, Aude déjà à gages, Mère Ilse qui vend Soins et Lever une malédiction. */
const CATALOG: TradeCatalog = {
  verbs: TRADE_VERBS_FR,
  offers: [{ id: "drinks-1", label: "Bière", terms: ["bière"], priceCp: 4, ruleKey: null }],
  items: [],
  purseCp: 10_000,
  hasPriceList: true,
  tabCp: 0,
  tabTerms: ["ardoise"],
  hires: [{ id: "brann", label: "Brann", terms: ["brann"], targetId: "entity:brann", tache: "porter les bagages", parJourCp: 20 }],
  engages: [{ id: "aude", label: "Aude", terms: ["aude"], targetId: "entity:aude", tache: "monter la garde", parJourCp: 200 }],
  spellServices: [
    { id: "ilse|cure-wounds", label: "Soins", terms: ["soins"], casterTargetId: "entity:ilse", casterLabel: "Mère Ilse", niveau: 1, priceCp: 5000, ailleurs: null },
    { id: "ilse|remove-curse", label: "Lever une malédiction", terms: ["lever une malédiction", "malédiction"], casterTargetId: "entity:ilse", casterLabel: "Mère Ilse", niveau: 3, priceCp: null, ailleurs: "une bourgade" },
  ],
};

const TARGETS: IntentTarget[] = [
  { id: "entity:brann", label: "Brann", terms: ["brann"] },
  { id: "entity:aude", label: "Aude", terms: ["aude"] },
  { id: "entity:ilse", label: "Mère Ilse", terms: ["mère ilse", "ilse"] },
];

describe("interpretTrade — gages et sorts payants (V4-97)", () => {
  it("« j'engage Brann » propose de l'engager à son tarif", () => {
    const r = interpretTrade("j'engage Brann pour porter mes affaires", CATALOG, TARGETS);
    expect(r).toMatchObject({ kind: "trade", direction: "hire", entryId: "brann", priceCp: 20, target: { id: "entity:brann" }, detail: "porter les bagages" });
  });

  it("« je loue les services de Brann » est un engagement, pas une location", () => {
    expect(interpretTrade("je loue les services de Brann", CATALOG, TARGETS)).toMatchObject({ direction: "hire", entryId: "brann" });
  });

  it("« je congédie Aude » la congédie ; engager quelqu'un sans métier qui convient n'est rien", () => {
    expect(interpretTrade("je congédie Aude", CATALOG, TARGETS)).toMatchObject({ direction: "dismiss", entryId: "aude", priceCp: null });
    expect(interpretTrade("j'engage Mère Ilse", CATALOG, TARGETS)).toBeNull();
  });

  it("« je paie Mère Ilse pour qu'elle lance Soins » est un sort payant, au prix de la table", () => {
    const r = interpretTrade("je paie Mère Ilse pour qu'elle me lance soins", CATALOG, TARGETS);
    expect(r).toMatchObject({ direction: "spell_service", entryId: "ilse|cure-wounds", priceCp: 5000, target: { id: "entity:ilse" } });
  });

  it("un sort trop haut pour le lieu se lit, sans prix, et dit pourquoi", () => {
    const r = interpretTrade("je demande à Ilse de lever une malédiction contre paiement", CATALOG, TARGETS);
    expect(r).toMatchObject({ direction: "spell_service", entryId: "ilse|remove-curse", priceCp: null, detail: "il faut une bourgade pour un sort de ce niveau" });
  });

  it("une offre de la carte l'emporte sur un sort au même « je paie »", () => {
    expect(interpretTrade("je paie une bière", CATALOG, TARGETS)).toMatchObject({ direction: "buy", entryId: "drinks-1" });
  });
});
