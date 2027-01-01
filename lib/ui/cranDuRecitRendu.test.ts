import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import CranDuRecit from "@/components/solo/reglages/CranDuRecit";
import { DEFAULT_RECIT, type RecitSettings } from "@/src/core/campaigns/recit";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

function rendre(patch: Partial<RecitSettings>, locale: "fr" | "en" = "fr"): string {
  return renderToStaticMarkup(
    // eslint-disable-next-line react/no-children-prop
    createElement(NextIntlClientProvider, {
      locale,
      messages: locale === "fr" ? fr : en,
      children: createElement(CranDuRecit, { recit: { ...DEFAULT_RECIT, ...patch }, occupe: false, onChange: vi.fn() }),
    }),
  );
}

describe("Le cran du récit : rendu (V4-17)", () => {
  it("cinq pastilles, une seule choisie, et la longueur du cran", () => {
    const html = rendre({ cran: "moyen" });
    expect(html.match(/role="radio"/g)).toHaveLength(5);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html).toContain("150 à 250 mots");
  });

  it("l'interrupteur de l'ancien récit n'existe qu'au cran grand", () => {
    expect(rendre({ cran: "grand" })).toContain('role="switch"');
    for (const cran of ["aucun", "reformule", "petit", "moyen"] as const) expect(rendre({ cran })).not.toContain('role="switch"');
  });

  it("ce que le texte simple ne sait pas encore faire est dit, et seulement là", () => {
    expect(rendre({ cran: "petit" })).toContain("Pas encore à ce cran");
    expect(rendre({ cran: "grand", ia_propose: false })).toContain("Pas encore à ce cran");
    expect(rendre({ cran: "grand" })).not.toContain("Pas encore à ce cran");
    expect(rendre({ cran: "aucun" })).not.toContain("Pas encore à ce cran");
  });

  it("chaque cran a ses libellés en anglais aussi", () => {
    for (const cran of ["aucun", "reformule", "petit", "moyen", "grand"] as const) expect(rendre({ cran }, "en")).not.toContain("partie.recit");
  });
});
