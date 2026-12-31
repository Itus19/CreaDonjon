import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import SettlementBlockEditor from "@/components/blocks/SettlementBlockEditor";
import SettlementView from "@/components/blocks/SettlementView";
import messages from "@/messages/fr.json";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { NOUVELLES_VALEURS } from "@/src/core/worldgen/valeurs";

const ville = (vivantes: boolean) =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 5_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", climate: { mean_temp_c: 22 },
    ...(vivantes ? { customs: { crans: { duel: "unthinkable" }, portrait: "naturist", fetes: [{ nom: "la Nuit des Ponts", mois: 3, jour: 2, duree: 1, gestes: ["dance"] }] } } : {}),
    history_present: {
      stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, mores: [0, 0, 0, 0, 0, 0], intimates: [0, 0, 0, 0],
      values: NOUVELLES_VALEURS.map((v) => (v === "modesty" ? 9 : v === "oath" ? 4 : 0)), ...(vivantes ? { customs: 1 } : {}),
    },
  });
const rendre = (noeud: React.ReactElement) =>
  // eslint-disable-next-line react/no-children-prop
  renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages, children: noeud })).replace(/&#x27;/g, "'");

describe("le bloc « Ville » du MJ et les coutumes (V4-271)", () => {
  it("dit les valeurs, les coutumes, le portrait et les fêtes en mots", () => {
    const html = rendre(createElement(SettlementView, { data: ville(true) }));
    for (const mot of ["très à l'aise avec le corps", "fidèle à la parole donnée", "naturiste", "La Nuit des Ponts : on danse.", "impensable", "vider une querelle par les armes"]) expect(html).toContain(mot);
    const coutumes = html.slice(html.indexOf(">Coutumes<"), html.indexOf(">Peines<")).replace(/<[^>]*>/g, " ");
    expect(coutumes).not.toMatch(/\d/);
  });

  it("n'en montre rien quand elles sont discrètes", () => {
    const html = rendre(createElement(SettlementView, { data: ville(false) }));
    expect(html).not.toContain(">Coutumes<");
    expect(html).not.toContain(">Valeurs<");
    expect(rendre(createElement(SettlementBlockEditor, { data: ville(false), onChange: () => {} }))).not.toContain("Écrire une coutume");
  });

  it("laisse le MJ écrire une coutume, un portrait et une fête", () => {
    const html = rendre(createElement(SettlementBlockEditor, { data: ville(true), onChange: () => {} }));
    for (const mot of ["Écrire une coutume", "Ajouter une fête", "la Nuit des Ponts", "Impensable".toLowerCase()]) expect(html).toContain(mot);
  });
});
