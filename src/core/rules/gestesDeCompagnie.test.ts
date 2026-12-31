import { describe, expect, it } from "vitest";
import { gesteDeCompagnie } from "./gestesDeCompagnie";

describe("gesteDeCompagnie", () => {
  it.each([
    ["Je fonde une compagnie, « Les Épines d'or ».", { geste: "fonder", nom: "Les Épines d'or" }],
    ["Je crée une compagnie nommée Le Seuil", { geste: "fonder", nom: "Le Seuil" }],
    ["Je veux former une compagnie", { geste: "fonder", nom: null }],
    ["Je propose à Mira de rejoindre ma compagnie", { geste: "inviter" }],
    ["« Mira, veux-tu rejoindre notre compagnie ? »", { geste: "inviter" }],
    ["Je propose à Mira de faire équipe", { geste: "inviter" }],
    ["Je cloue une annonce pour recruter des compagnons", { geste: "annonce" }],
    ["Quelles compagnies sont ici ?", { geste: "voir" }],
    ["Je demande à rejoindre la compagnie du Seuil", { geste: "postuler" }],
    ["Je quitte la compagnie", { geste: "quitter" }],
    ["Je dissous la compagnie", { geste: "dissoudre" }],
    ["Je renvoie Mira de la compagnie", { geste: "renvoyer" }],
    ["Mira, je te demande de rester : attends ici en ville", { geste: "laisser" }],
    ["Mira, reprends la route avec nous", { geste: "reprendre" }],
    ["On partage les primes à parts égales", { geste: "partage", partage: "equal" }],
    ["Je propose de partager : deux parts à qui mène la compagnie", { geste: "partage", partage: "leader_double" }],
    ["Je mets 20 po dans la caisse", { geste: "verser", cp: 2_000 }],
    ["Je retire 5 pièces d'argent de la caisse", { geste: "tirer", cp: 50 }],
  ])("%s", (phrase, attendu) => expect(gesteDeCompagnie(phrase)).toEqual(attendu));

  it.each(["Je tiens compagnie à Mira", "Je bois en compagnie de Mira", "Je ne veux pas de compagnie", "J'ouvre la caisse du marchand", "Je prends une part de tarte", "Je mange", "Je rejoins Mira au marché", "Je quitte la taverne"])("rien : %s", (phrase) => expect(gesteDeCompagnie(phrase)).toBeNull());
});
