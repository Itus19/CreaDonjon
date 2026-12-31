import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import Lancement, { type Erreur } from "@/components/solo/nouvellePartie/Lancement";
import messages from "@/messages/fr.json";

function rendu(erreur: Erreur | null): string {
  const element = createElement(Lancement, { erreur, pret: true, occupe: false, onLancer: () => undefined });
  // eslint-disable-next-line react/no-children-prop
  return renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages, children: element }));
}

describe("V4-421 — le lancement d'une partie", () => {
  it("un refus se lit à l'écran, avec le bouton pour le refaire", () => {
    const html = rendu({ message: "Réglage inconnu.", lancement: true });
    expect(html).toContain('role="alert"');
    expect(html).toContain("rien n&#x27;en a été gardé : Réglage inconnu.");
    expect(html).toContain(">Réessayer</button>");
  });
  it("une carte illisible n'est pas un lancement raté ; sans erreur, « Lancer la partie »", () => {
    expect(rendu({ message: "Carte illisible.", lancement: false })).toContain(">Lancer la partie</button>");
    expect(rendu(null)).not.toContain("alert");
  });
});
