import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import CapsuleDuTour from "@/components/shared/CapsuleDuTour";
import BandeauDuTour from "@/components/solo/BandeauDuTour";
import { capsuleDuBudget } from "@/lib/ui/voletDeCombat";
import type { TurnBudget } from "@/src/core/rules/turnBudget";
import messages from "@/messages/fr.json";

/** V4-207 : la même capsule du tour à la table et en solo. */

function rendre(enfant: ReactNode): string {
  // eslint-disable-next-line react/no-children-prop
  return renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages, timeZone: "UTC", children: enfant }));
}

const budget: TurnBudget = { at: "1:0", action: 0, bonus: 0, attacks: 1, extraNotMagic: 0, moved: 6 };

describe("la capsule du tour (V4-207)", () => {
  it("en solo, rend la capsule de la table, puis « Finir le tour »", () => {
    const table = rendre(createElement(CapsuleDuTour, { tour: capsuleDuBudget(budget, 9), reactionDepensee: true }));
    const solo = rendre(createElement(BandeauDuTour, { tour: budget, reactionDepensee: true, vitesseMetres: 9, occupe: false, onFinir: () => {} }));
    expect(solo).toContain(table);
    expect(solo).toContain("Finir le tour");
  });

  it("garde une pastille dépensée visible et barrée, dans l'ordre", () => {
    const html = rendre(createElement(CapsuleDuTour, { tour: capsuleDuBudget(budget, 9), reactionDepensee: true }));
    expect(html.match(/line-through/g)).toHaveLength(3);
    const ordre = ["Action", "1 attaque", "Bonus", "Réaction", "Interaction", "3 / 9 m"].map((mot) => html.indexOf(`>${mot}`));
    expect(ordre.every((i) => i >= 0)).toBe(true);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
  });

  it("masque la réaction inconnue et le mouvement sans vitesse ; rien hors combat", () => {
    const html = rendre(createElement(BandeauDuTour, { tour: budget, reactionDepensee: undefined, vitesseMetres: undefined, occupe: false, onFinir: () => {} }));
    expect(html).not.toContain("Réaction");
    expect(html).not.toContain(" m</b>");
    expect(rendre(createElement(BandeauDuTour, { tour: null, reactionDepensee: undefined, vitesseMetres: 9, occupe: false, onFinir: () => {} }))).toBe("");
  });
});
