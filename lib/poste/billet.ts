import { randomBytes } from "node:crypto";

/**
 * V5-72 (ADR 0238) — le billet : il porte l'identité prouvée en ligne vers
 * l'adresse de la machine, qui ne voit pas les cookies de la table. Il sert
 * une fois, trente secondes, et ne dit rien par lui-même. Gardé sur
 * `globalThis` : la route qui le tire et celle qui le prend ne partagent pas
 * toujours leurs modules dans la version construite.
 */
export type Personne = { readonly id: string; readonly email: string; readonly nom: string };
type Garde = { readonly personne: Personne; readonly expire: number };

const DUREE_MS = 30_000;
const commun = globalThis as typeof globalThis & { __billetsDuPoste?: Map<string, Garde> };

export function tirerUnBillet(personne: Personne, maintenant = Date.now()): string {
  const billets = (commun.__billetsDuPoste ??= new Map());
  for (const [billet, { expire }] of billets) if (expire <= maintenant) billets.delete(billet);
  const billet = randomBytes(32).toString("hex");
  billets.set(billet, { personne, expire: maintenant + DUREE_MS });
  return billet;
}

/** La personne du billet, une seule fois ; `null` : inconnu, déjà pris ou trop vieux. */
export function prendreLeBillet(billet: string, maintenant = Date.now()): Personne | null {
  const garde = commun.__billetsDuPoste?.get(billet);
  commun.__billetsDuPoste?.delete(billet);
  return garde && garde.expire > maintenant ? garde.personne : null;
}

/** L'adresse d'une page du même côté ; tout ce qui mènerait ailleurs devient l'accueil. */
export function pageDuCote(vers: string | null, origine: string): URL {
  const url = vers && URL.canParse(vers, origine) ? new URL(vers, origine) : null;
  return url?.origin === origine ? url : new URL("/", origine);
}
