import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import PlanCombat, { type PlanCombatProps } from "@/components/shell/combat/PlanCombat";
import type { PeintureDuPlan } from "@/components/shell/combat/plan/outilDuPlan";
import fr from "@/messages/fr.json";

/** V4-210 : qui voit quels outils dans la barre du plan (règle 5 : rien d'un piège chez une joueuse). */
const rien = () => {};
function rendre(props: Partial<PlanCombatProps>): string {
  const plan = createElement(PlanCombat, { jetons: [], deplacables: () => true, ...props });
  // eslint-disable-next-line react/no-children-prop
  return renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages: fr, timeZone: "Europe/Paris", children: plan }));
}
const outils = (html: string) => [...html.matchAll(/data-outil="(\w+)"/g)].map((m) => m[1]);
const peinture = (plus: Partial<PeintureDuPlan> = {}): PeintureDuPlan => ({ genre: "terrain", pinceaux: [{ id: "wall", nom: "Mur" }, { id: "erase", nom: "Gomme" }], pinceauId: "wall", onPinceau: rien, onPeindre: rien, bilan: { peintes: 0, effacees: 0 }, onValider: rien, onAnnuler: rien, occupe: false, erreur: null, ...plus });
const boutonValider = (html: string) => /<button[^>]*>Valider<\/button>/.exec(html)?.[0] ?? "";

describe("la barre du plan (V4-210)", () => {
  it("chez une joueuse : ni « Terrain » ni « Pièges », même quand une case piégée a été repérée", () => {
    const html = rendre({ obstacles: [{ c: 0, r: 0, k: "trap" }] });
    expect(outils(html)).toEqual([]);
    expect(html).not.toContain("Pièges");
  });
  it("chez le MJ : les deux outils, dans l'ordre de la grammaire ; « Pièges » absent sans piège posé", () => {
    expect(outils(rendre({ onTerrain: rien, onPieges: rien }))).toEqual(["terrain", "pieges"]);
    expect(outils(rendre({ onTerrain: rien }))).toEqual(["terrain"]);
  });
  it("en peinture : la barre reste, l'outil est allumé, l'autre attend, les pinceaux se déplient", () => {
    const html = rendre({ onTerrain: rien, onPieges: rien, outil: peinture() });
    expect(html).toMatch(/data-outil="terrain" aria-pressed="true"/);
    expect(/<button[^>]*data-outil="pieges"[^>]*>/.exec(html)?.[0]).toContain("disabled");
    expect(html).toContain('data-testid="pinceaux"');
    expect(html).toContain("Gomme");
  });
  it("le bandeau dit ce qui change ; « Valider » attend un changement", () => {
    expect(boutonValider(rendre({ outil: peinture() }))).toContain('disabled=""');
    const html = rendre({ outil: peinture({ bilan: { peintes: 3, effacees: 1 } }) });
    expect(html).toContain("3 cases peintes · 1 effacée");
    expect(boutonValider(html)).not.toContain('disabled=""');
  });
  it("montre le refus du serveur dans le bandeau", () => {
    expect(rendre({ outil: peinture({ genre: "pieges", erreur: "Refusé" }) })).toMatch(/role="alert"[^>]*>Refusé/);
  });
});
