import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { EcranDeCharge, ListeDesCharges } from "@/components/solo/VoletCharges";
import type { VueDeCharge } from "@/src/server/services/charges";
import messages from "@/messages/fr.json";

/** V4-299 : le volet « Mes charges », une liste de cartes puis l'écran d'une fonction. */
const rendre = (enfant: ReturnType<typeof createElement>): string =>
  // eslint-disable-next-line react/no-children-prop
  renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages, timeZone: "UTC", children: enfant }));

const vide = { biens: [], commerce: [], gens: [], gouverne: [], confies: [], du: null, coffre: null, membres: null, ici: true, aVoir: [], delegue: null };
const FORGE: VueDeCharge = {
  ...vide, id: "forge", ecran: "trade", nom: "La forge", ville: "Brumeval", delegue: { nom: "Maëre", consigne: "hold" }, du: "2 po", aVoir: ["due"],
  compte: { recettes: [{ quoi: "sales", montant: "31 po" }], couts: [{ quoi: "supplies", montant: "10 po" }, { quoi: "managed", montant: "3 po 1 pa" }], solde: "17 po 9 pa", perte: false, caisse: "purse" },
  commerce: [{ id: "forge", texte: "La forge : prix d'usage, réserves ordinaires.", gestes: [{ cle: "monter", phrase: "Je monte les prix de mon commerce." }, { cle: "fermer", phrase: "Je ferme mon commerce." }] }],
  confies: [{ id: "forge", texte: "La forge, confiée à Maëre, qui sait s'y prendre. Consigne : tenir.", gestes: [{ cle: "verifier", phrase: "Je vérifie les livres de mon commerce." }, { cle: "retirer", phrase: "Je reprends en main mon commerce." }] }],
};
const TEMPLE: VueDeCharge = { ...vide, id: "temple", ecran: "body", nom: "Le temple du Gué", ville: "Brumeval", membres: 40, coffre: "12 po", compte: { recettes: [{ quoi: "dues", montant: "16 po" }], couts: [{ quoi: "relief", montant: "8 po" }], solde: "8 po", perte: false, caisse: "coffer" } };
const LOIN: VueDeCharge = { ...vide, id: "loin", ecran: "property", nom: "La maison du port", ville: "Port-Clair", ici: false, compte: null };

describe("le volet « Mes charges » (V4-299)", () => {
  it("une carte par fonction : nom, genre, ville, qui s'en occupe, le solde, et le signe « à voir » de celles qui attendent", () => {
    const html = rendre(createElement(ListeDesCharges, { charges: [FORGE, TEMPLE, LOIN], ouvrir: () => {} }));
    for (const mot of ["La forge", "commerce", "Confié à Maëre, avec la consigne de tenir", "+ 17 po 9 pa la saison", "40 membres", "Port-Clair", "Personne ne s&#x27;en occupe"]) expect(html).toContain(mot);
    expect(html.match(/à voir/g)).toHaveLength(1);
  });
  it("l'écran d'une fonction recopie le compte du moteur, ses gestes et qui s'en occupe", () => {
    const html = rendre(createElement(EcranDeCharge, { charge: FORGE }));
    for (const mot of ["Tu dois encore 2 po.", "Cette saison, si rien n&#x27;arrive", "31 po", "Part de qui s&#x27;en occupe", "+ 17 po 9 pa", "Monter tes prix", "Vérifier les livres"]) expect(html).toContain(mot);
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
  });
  it("loin, il renvoie sur place ; au coffre commun, il le dit", () => {
    expect(rendre(createElement(EcranDeCharge, { charge: LOIN }))).toContain("Tu n&#x27;es pas à Port-Clair");
    const html = rendre(createElement(EcranDeCharge, { charge: TEMPLE }));
    expect(html).toContain("Cela va au coffre commun");
    expect(html).toContain("Le coffre contient 12 po.");
  });
});
