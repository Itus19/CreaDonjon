import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { LanguageView, LanguesDeLaVille } from "@/components/blocks/LanguageView";
import type { LanguageBlockData } from "@/src/core/schemas/blocks/language";
import messages from "@/messages/fr.json";

/** V4-382 — la page d'une langue et les langues d'une ville, à l'écran. */

vi.mock("@/components/blocks/useReferenceChips", () => ({ useReferenceChips: () => new Map() }));

const data: LanguageBlockData = {
  __v: 1,
  key: "c-vrie",
  name: "Vriens",
  heard: [
    { place: { kind: "entity", id: "p1" }, name: "Ostral", day: 4, date: "12 mai 1204" },
    { place: { kind: "entity", id: "p2" }, name: "Port-Gris", day: 9, date: null },
  ],
};
// eslint-disable-next-line react/no-children-prop
const rendre = (element: React.ReactElement) => renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages, timeZone: "Europe/Paris", children: element }));

describe("la page d'une langue", () => {
  it("sa pastille, sa parenté, ses villes et son histoire", () => {
    const vue = { etat: "Elle recule", morte: false, parente: [{ lien: "fille" as const, nom: "Langue Vorane", slug: "vorane" }], villes: { p1: "première langue, sept personnes sur dix" }, vie: [{ annee: 640, texte: "On se met à la parler à Ostral." }] };
    const html = rendre(createElement(LanguageView, { data, adresses: { p1: "/wiki/ostral" }, hrefBase: "/wiki", vue }));
    for (const x of ["Elle recule", "En est née", 'href="/wiki/vorane"', 'href="/wiki/ostral"', "sept personnes sur dix", "12 mai 1204", "jour 9", "An 640", "On se met à la parler à Ostral."]) expect(html).toContain(x);
    expect(html).not.toContain("solo.langue");
  });
  it("sans le monde, il reste ses souvenirs", () => {
    const html = rendre(createElement(LanguageView, { data, adresses: {}, hrefBase: "", vue: null }));
    expect(html).toContain("Port-Gris");
    expect(html).not.toContain("aujourd&#x27;hui");
  });
  it("sur la page d'une ville, une ligne par langue", () => {
    const html = rendre(createElement(LanguesDeLaVille, { hrefBase: "/wiki", langues: [{ nom: "Nain (langue)", slug: "nain", ici: "première langue" }] }));
    expect(html).toContain("Langues entendues ici");
    expect(html).toContain('href="/wiki/nain"');
  });
});
