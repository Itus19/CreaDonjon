import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import SettlementView from "@/components/blocks/SettlementView";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import messages from "@/messages/fr.json";

function rendre(mores?: number[], traces?: unknown[]): string {
  const data = zSettlementBlockData.parse({
    __v: 1,
    seed: 1,
    population: 900,
    zone: "bourg",
    wealth: "modeste",
    biome: "grassland",
    history_present: { stability: null, famine: null, epidemic: null, refugees: 0, war: null, ...(mores ? { mores } : {}), ...(traces ? { traces } : {}) },
  });
  // eslint-disable-next-line react/no-children-prop
  return renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages, timeZone: "UTC", children: createElement(SettlementView, { data }) }));
}

describe("bloc Ville : les mœurs (V4-35)", () => {
  it("les montre en puces, en doré quand un trait est très marqué", () => {
    const html = rendre([0, 0, -3, 7, 0, 0]);
    expect(html).toContain("Mœurs");
    expect(html).toMatch(/text-accent">très pieuse</);
    expect(html).toMatch(/text-ink-soft">méfiante envers les étrangers</);
  });

  it("n'a pas de ligne pour des mœurs mesurées, ni pour une ville d'avant V4-35", () => {
    expect(rendre([1, 0, -2, 0, 0, 0])).not.toContain("Mœurs");
    expect(rendre()).not.toContain("Mœurs");
  });
});

describe("bloc Ville : les lois et coutumes (V4-36)", () => {
  it("une ligne par trace, avec son origine, et rien pour une ville sans trace", () => {
    const html = rendre(undefined, [
      { key: "quarantine", since: 812, crisis: "epidemic", borrowed: false },
      { key: "public_granaries", since: 840, crisis: "famine", borrowed: true },
    ]);
    expect(html).toContain("Lois et coutumes");
    expect(html).toMatch(/Quarantaine <span[^>]*>· an 812, après une épidémie</);
    expect(html).toContain("venue d&#x27;ailleurs, an 840");
    expect(rendre()).not.toContain("Lois et coutumes");
  });
});
