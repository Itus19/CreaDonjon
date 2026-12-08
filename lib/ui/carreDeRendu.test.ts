import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CarreDe } from "@/components/shared/DeAnime";

/**
 * V3.2-279 — l'erreur d'hydratation de l'essai V4-8 : le résultat de
 * `PastilleJet` est un `<p>` qui contient le dé ; un dé rendu en `<div>` y
 * est interdit par le HTML, et React le signale à l'hydratation. Le dé doit
 * rester du contenu de phrase, figé comme en train de défiler.
 */
const AUCUN_BLOC = /<(div|p|ul|ol|section|table|h[1-6])[\s>]/;

describe("CarreDe dans un paragraphe (V3.2-279)", () => {
  it("figé sur sa valeur, il ne rend aucun élément de bloc", () => {
    const html = renderToStaticMarkup(createElement("p", null, createElement(CarreDe, { faces: 20, valeur: 17, bruit: undefined, petit: true })));
    expect(html.replace(/^<p>|<\/p>$/g, "")).not.toMatch(AUCUN_BLOC);
    expect(html).toContain(">17<");
  });

  it("en train de défiler, non plus", () => {
    const html = renderToStaticMarkup(createElement("p", null, createElement(CarreDe, { faces: 20, valeur: undefined, bruit: 8, petit: true })));
    expect(html.replace(/^<p>|<\/p>$/g, "")).not.toMatch(AUCUN_BLOC);
  });
});
