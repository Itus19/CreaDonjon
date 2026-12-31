import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import EspecesDuMonde, { ESPECES_D_OFFICE, especesValables, type EspecesVoulues } from "@/components/solo/nouvellePartie/EspecesDuMonde";
import { SANS_AGE } from "@/src/core/worldgen/azgaar/especesDesPeuples";
import messages from "@/messages/fr.json";

const especes = [
  { key: "elf", name: "Elfe", lifespan: 750, adult: 100 },
  { key: "human", name: "Humain", lifespan: 80, adult: 18 },
];
const parts = (plus: Partial<EspecesVoulues>): EspecesVoulues => ({ ...ESPECES_D_OFFICE, mode: "parts", ...plus });
function rendu(voulues: EspecesVoulues): string {
  const element = createElement(EspecesDuMonde, { especes, voulues, occupe: false, onChange: () => undefined });
  // eslint-disable-next-line react/no-children-prop
  return renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages, timeZone: "Europe/Paris", children: element }));
}

describe("V4-419 — la section « Les espèces »", () => {
  it("d'office : chaque espèce et la vie de sa fiche, sans présence à régler", () => {
    const html = rendu(ESPECES_D_OFFICE);
    expect(html).toContain("Elfe");
    expect(html).toContain('placeholder="750"');
    expect(html).not.toContain("Au hasard");
  });
  it("selon des parts : la présence de chacune ; toutes absentes, l'écran refuse de lancer", () => {
    expect(rendu(parts({ presences: { elf: "dominant" } }))).toContain("Dominante");
    const personne = parts({ presences: { elf: "absent", human: "absent" } });
    expect(rendu(personne)).toContain("garde au moins une espèce");
    expect(especesValables(personne, especes)).toBe(false);
    expect(especesValables({ ...personne, mode: "carte" }, especes)).toBe(true);
  });
  it("une vie trop courte se dit et bloque ; « sans âge » se lance", () => {
    const courte = parts({ vies: { elf: 7 } });
    expect(rendu(courte)).toContain("Une vie dure au moins 20 ans.");
    expect(especesValables(courte, especes)).toBe(false);
    expect(especesValables(parts({ vies: { elf: SANS_AGE } }), especes)).toBe(true);
    expect(rendu(parts({ vies: { elf: SANS_AGE } }))).toContain('aria-pressed="true"');
  });
});
