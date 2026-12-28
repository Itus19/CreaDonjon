import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { PlaceFindsView, SpeciesView } from "@/components/blocks/NatureViews";
import PlanteDuSac from "@/components/blocks/PlanteDuSac";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { PERIODS, PLANT_USES } from "@/src/core/nature/catalogue";
import { RESERVE_FAMILIES } from "@/src/core/nature/familles";
import { ORIGINES_D_EMPREINTE, TEINTES } from "@/src/core/nature/teintes";
import type { PlaceFindsBlockData, SpeciesBlockData } from "@/src/core/schemas/blocks/nature";
import en from "@/messages/en.json";
import messages from "@/messages/fr.json";

function avec(element: React.ReactElement): string {
  // eslint-disable-next-line react/no-children-prop
  return renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages, children: element }));
}

const BOIS = "11111111-1111-4111-8111-111111111111";
const MYRTILLE = "22222222-2222-4222-8222-222222222222";
const espece: SpeciesBlockData = {
  __v: 1, key: "vaccinium_myrtillus", kind: "plant", family: "fruits", real_name: "Myrtille", signs: "petites baies bleu-noir poudrées", parts: ["baie"], uses: ["edible"], periods: ["summer"],
  finds: [{ place: { kind: "entity", id: BOIS }, name: "Le bois de Sorbe", day: 12, date: "12 juillet" }],
};
const lieu: PlaceFindsBlockData = {
  __v: 1,
  entries: [
    { page: { kind: "entity", id: MYRTILLE }, name: "Myrtille", family: "fruits", day: 14, date: "14 juillet" },
    { page: null, name: "Chapeau blanchâtre, pied rouge et renflé", family: "mushrooms", day: 12, date: null },
  ],
};

describe("V4-76 — les blocs « Espèce » et « Trouvailles »", () => {
  it("la page d'une plante dit ce qu'on en sait, garde le rappel de la plante réelle et mène au lieu", () => {
    const html = avec(createElement(SpeciesView, { data: espece, adresses: { [BOIS]: "/m/w/bois" } }));
    for (const mot of ["Plante, fruit", "Dans notre monde : Myrtille", "petites baies bleu-noir poudrées", "se nourrir", "été", "12 juillet"]) expect(html).toContain(mot);
    expect(html).toContain('href="/m/w/bois"');
  });

  it("une bête n'a ni signes ni parties : ces lignes ne s'affichent pas vides", () => {
    const html = avec(createElement(SpeciesView, { data: { ...espece, kind: "animal", family: "small_game", signs: "", parts: [], periods: [] }, adresses: {} }));
    expect(html).toContain("Bête, petit gibier");
    expect(html).not.toContain("reconnaître");
    expect(html).not.toContain("Saison");
    expect(html).not.toContain("href");
  });

  it("la page d'un lieu liste ce qu'on y a pris ; une espèce inconnue le dit, sans lien", () => {
    const html = avec(createElement(PlaceFindsView, { data: lieu, adresses: { [MYRTILLE]: "/m/w/myrtille" } }));
    expect(html.match(/href=/g)).toHaveLength(1);
    expect(html).toMatch(/pied rouge et renflé<span[^>]*>inconnu<\/span>/);
    expect(html).toContain("jour 12");
    expect(avec(createElement(PlaceFindsView, { data: { __v: 1, entries: [] }, adresses: {} }))).toContain("Rien trouvé ici");
  });

  it("chaque famille, usage et période du catalogue a son libellé, dans les deux langues", () => {
    for (const { solo } of [messages, en]) {
      expect(Object.keys(solo.nature.familles).sort()).toEqual([...RESERVE_FAMILIES].sort());
      expect(Object.keys(solo.nature.usages).sort()).toEqual([...PLANT_USES, "hide"].sort()); // V4-78 : la peau d'une bête, vendue.
      expect(Object.keys(solo.nature.saisons).sort()).toEqual([...PERIODS].sort());
    }
  });
});

describe("V4-98 — la magie du lieu, en tête de ses trouvailles", () => {
  const signe: NonNullable<PlaceFindsBlockData["magic"]> = { level: null, tint: null, origin: null, nearby: false, sign: "l'air crépite", how: "told", from: "Maro", day: 12, date: null };
  it("des signes sans leur nom, puis l'empreinte entière une fois lue", () => {
    const vu = avec(createElement(PlaceFindsView, { data: { __v: 1, magic: signe, entries: [] }, adresses: {} }));
    for (const mot of ["Des signes de magie", "L&#x27;air crépite.", "jour 12, dit par Maro"]) expect(vu).toContain(mot);
    expect(vu).not.toContain("Rien trouvé ici");
    const lu = avec(createElement(PlaceFindsView, { data: { ...lieu, magic: { ...signe, level: "marked", tint: "storm", origin: "source", nearby: true, how: "arcana", from: null, date: "12 juillet" } }, adresses: {} }));
    for (const mot of ["Terre marquée par la magie", "Empreinte nette, teinte : orage. Origine : une source naturelle, dans une contrée voisine.", "12 juillet, lu par un test d&#x27;Arcanes", "Myrtille"]) expect(lu).toContain(mot);
  });

  it("chaque teinte et chaque origine a son libellé, dans les deux langues", () => {
    for (const { solo } of [messages, en]) {
      expect(Object.keys(solo.nature.magie.teintes).sort()).toEqual([...TEINTES].sort());
      expect(Object.keys(solo.nature.magie.origines).sort()).toEqual([...ORIGINES_D_EMPREINTE].sort());
    }
  });
});

describe("V4-77 — une plante dans le sac", () => {
  const ligne = (label: string, wild: InventoryItem["wild"]) => ({ id: "l", label, qty: 2, wild }) as InventoryItem;
  it("reconnue, dit à quoi elle sert ; inconnue, propose de la goûter et de l'étudier en jeu seulement", () => {
    expect(avec(createElement(PlanteDuSac, { item: ligne("Grande consoude", { family: "herbs", known: true, species: "symphytum_officinale", uses: ["medicinal", "edible"] }) }))).toContain("Sert à : soigner, se nourrir");
    const inconnue = ligne("Baies noires", { family: "fruits", known: false });
    const enJeu = avec(createElement(PlanteDuSac, { item: inconnue, onPhrase: () => undefined }));
    for (const mot of ["plante inconnue", "Goûter", "Étudier"]) expect(enJeu).toContain(mot);
    expect(avec(createElement(PlanteDuSac, { item: inconnue }))).not.toContain("<button");
    const viande = avec(createElement(PlanteDuSac, { item: ligne("Viande de cerf", { family: "big_game", known: true, species: "deer", edible: true, uses: ["edible"], fresh_until: 13 }) }));
    expect(viande).toContain("Sert à : se nourrir · se garde trois jours");
    expect(avec(createElement(PlanteDuSac, { item: ligne("Peau de cerf", { family: "big_game", known: true, species: "deer", edible: false, uses: ["hide"] }) }))).toContain("Sert à : la vendre");
    expect(avec(createElement(PlanteDuSac, { item: ligne("Épée", undefined) }))).toBe("");
  });
});
