import { passage } from "./passage";

/**
 * V5-72 (ADR 0238) — le billet : il porte l'identité prouvée en ligne vers
 * l'adresse de la machine, qui ne voit pas les cookies de la table. Il sert
 * une fois, trente secondes, et ne dit rien par lui-même.
 */
export type Personne = { readonly id: string; readonly email: string; readonly nom: string };

const billets = passage<Personne>("identite");
export const tirerUnBillet = billets.deposer;
/** La personne du billet, une seule fois ; `null` : inconnu, déjà pris ou trop vieux. */
export const prendreLeBillet = billets.prendre;

/** L'adresse d'une page du même côté ; tout ce qui mènerait ailleurs devient l'accueil. */
export function pageDuCote(vers: string | null, origine: string): URL {
  const url = vers && URL.canParse(vers, origine) ? new URL(vers, origine) : null;
  return url?.origin === origine ? url : new URL("/", origine);
}
