import { describe, expect, it } from "vitest";
import { AUMONE_SANS_SOMME_CP, aumoneDansLaPhrase } from "./gestesDeDon";

describe("l'argent donné sans contrepartie", () => {
  it.each([
    ["Je donne 5 pièces d'argent aux pauvres.", 50],
    ["je laisse 2 po au temple", 200],
    ["Je dépose 3 pièces de cuivre sur l'autel.", 3],
    ["Je vais donner 1 po à un mendiant.", 100],
    ["j'offre 4 pa à la quête", 40],
    ["Je fais l'aumône.", AUMONE_SANS_SOMME_CP],
    ["Je fais la charité, 2 pièces d'argent.", 20],
  ])("« %s » : %i", (phrase, cp) => {
    expect(aumoneDansLaPhrase(phrase)).toBe(cp);
  });

  it.each(["Je donne 5 pièces d'or à Bram.", "Je ne donne pas 5 po aux pauvres.", "Je donne du pain aux pauvres.", "Bram donne 5 po au temple.", "Je rends 5 po au temple.", "Combien donner aux pauvres ?", "Je prends 5 po dans le tronc.", "« Je donne 5 po au temple », dit Bram."])("« %s » n'en est pas une", (phrase) => {
    expect(aumoneDansLaPhrase(phrase)).toBeNull();
  });
});
