import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import CarteDeDemande from "@/components/shared/demande/CarteDeDemande";
import PileDeDemandes from "@/components/shared/demande/PileDeDemandes";
import messages from "@/messages/fr.json";
import { ErreurDeReponse } from "./demandesDeReponse";
import { creerPile, type DemandeDeTable, type PileDeLaTable } from "./pileDeLaTable";
import { demandeDOpportunite, demandeDeChute, demandeDuFil, type OffreDuFil, type TraducteurDeDemande, type VueDeDemande } from "./demande";

// Une clé absente ferait échouer le test au lieu de s'afficher telle quelle.
const t = createTranslator({ locale: "fr", messages: messages, namespace: "demande", onError: (e) => { throw e; } }) as unknown as TraducteurDeDemande;
const html = (element: React.ReactElement) =>
  // eslint-disable-next-line react/no-children-prop
  renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", timeZone: "Europe/Paris", messages, children: element }));
const enTexte = (h: string) => h.replace(/<[^>]*>/g, "|").replace(/&#x27;/g, "'").replace(/\|+/g, "|");
const carte = (demande: VueDeDemande, forme: "fenetre" | "fil" = "fenetre") => html(createElement(CarteDeDemande, { demande, forme, onRepondre: vi.fn() }));
const dansLOrdre = (texte: string, attendus: string[]) => {
  const rangs = attendus.map((a) => texte.indexOf(a));
  expect(rangs, texte).not.toContain(-1);
  expect(rangs).toEqual([...rangs].sort((a, b) => a - b));
};

const opportunite = demandeDOpportunite({ reactorId: "p1", moverId: "m1", attaquant: "Brann", partant: "Ogre" }, "joueuse", t);
const chute = demandeDeChute({ id: "p1", label: "Lia", metres: 6, des: 2 }, "joueuse", t);

describe("CarteDeDemande", () => {
  it("rend les quatre étages dans l'ordre, le refus en dernier", () => {
    dansLOrdre(enTexte(carte(opportunite)), ["Attaque d'opportunité · Brann", "Ogre quitte ton allonge.", "Frapper", "Vrai dé", "Passer"]);
    dansLOrdre(enTexte(carte(chute)), ["Chute · Lia", "Tu tombes de 6 m", "Lancer 2d6", "Vrai dé", "Plus tard"]);
    expect(carte(opportunite)).toMatch(/ml-auto"[^>]*>Passer</);
  });

  it("le jet et « changerait l'issue » se lisent sous la phrase", () => {
    dansLOrdre(enTexte(carte({ ...opportunite, jet: "Total 17", changeraitLIssue: true })), ["Ogre quitte", "Total 17", "Changerait l'issue", "Frapper"]);
  });

  it("dans le fil, une demande répondue ne garde que sa réponse", () => {
    const item: OffreDuFil = { id: "i", seq: 1, createdAt: "", kind: "opportunity_offer", pnjParticipantId: "m1", pnjLabel: "Ogre", etat: "laisse" };
    const rendu = carte(demandeDuFil(item, t), "fil");
    expect(rendu).not.toContain("<button");
    dansLOrdre(enTexte(rendu), ["Attaque d'opportunité", "Ogre quitte", "Passé"]);
  });

  it("une réponse impossible est grisée avec sa raison écrite", () => {
    const rendu = carte({ ...opportunite, reponses: [{ cle: "p2", libelle: "Osk", refus: "Neutralisé" }] });
    expect(rendu).toMatch(/<button[^>]*disabled=""[^>]*>Osk/);
    expect(enTexte(rendu)).toContain("Neutralisé");
  });
});

describe("PileDeDemandes", () => {
  const demande = (vue: VueDeDemande, plus: Partial<DemandeDeTable> = {}): DemandeDeTable => ({ vue, envoyer: async () => null, dejaRepondu: "Le MJ a déjà répondu.", ...plus });
  const pileDe = (...demandes: DemandeDeTable[]) => {
    const p = creerPile();
    p.deposer("offre", demandes);
    return p;
  };
  const rendu = (pile: PileDeLaTable) => html(createElement(PileDeDemandes, { variante: "feuille", pile }));

  it("la première est ouverte, les autres tiennent sur une ligne ; leur carte reste cachée, sans se perdre", () => {
    const h = rendu(pileDe(demande(opportunite), demande(chute)));
    dansLOrdre(enTexte(h), ["2 demandes t'attendent", "Frapper", "Passer", "Lancer 2d6", "Une autre demande attend"]);
    expect(enTexte(h).lastIndexOf("Chute · Lia")).toBeGreaterThan(enTexte(h).indexOf("Une autre demande attend"));
    expect(h.match(/<div hidden="">/g)).toHaveLength(1);
    expect(h.indexOf('<div hidden="">')).toBeGreaterThan(h.indexOf("Frapper"));
    expect(h.indexOf('<div hidden="">')).toBeLessThan(h.indexOf("Lancer 2d6"));
  });

  it("« Plus tard » n'est jamais écrit deux fois", () => {
    expect(enTexte(rendu(pileDe(demande(chute)))).split("Plus tard")).toHaveLength(2);
    expect(enTexte(rendu(pileDe(demande(opportunite)))).split("Plus tard")).toHaveLength(2);
  });

  it("déjà répondu de l'autre côté : le message et « Fermer », sans la carte", async () => {
    const p = pileDe(demande(chute, { envoyer: async () => { throw new ErreurDeReponse("trop tard", 409); } }));
    await p.repondre(chute.id, { cle: "agir", choix: {} });
    const texte = enTexte(rendu(p));
    expect(texte).toContain("Le MJ a déjà répondu.");
    expect(texte).toContain("Fermer");
    expect(texte).not.toContain("Lancer 2d6");
  });

  it("remise à plus tard, une demande laisse un bouton qui la rouvre", () => {
    const p = pileDe(demande(opportunite));
    p.plusTard(opportunite.id);
    const texte = enTexte(rendu(p));
    expect(texte).toContain("Une demande remise à plus tard");
    expect(texte).not.toContain("Frapper");
  });

  it("tant que ses choix se lisent, la carte attend", () => {
    const texte = enTexte(rendu(pileDe(demande(opportunite, { enLecture: true }))));
    expect(texte).toContain("Lecture des choix…");
    expect(texte).not.toContain("Frapper");
  });

  it("sans demande, rien", () => {
    expect(rendu(creerPile())).toBe("");
  });
});
