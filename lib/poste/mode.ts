/**
 * V4-4 (ADR 0142, ADR 0187) — le mode poste : la même app, installée sur
 * l'ordinateur de qui mène une table ou joue en solo. Un poste ne contient
 * aucun secret du serveur (`specs/app-sur-le-poste.md` §4) : ce qui en demande
 * un reste au portail, et le poste y renvoie.
 *
 * Trois variables, serveur uniquement (jamais `NEXT_PUBLIC_`) :
 * - `MODE_POSTE` : vaut exactement `1` sur un poste, absente partout ailleurs.
 *   Ignorée sur Vercel : une erreur de réglage ne change pas le portail ;
 * - `POSTE_PORTAIL_URL` : l'adresse du portail ;
 * - `POSTE_DOSSIER` : où vivent les réglages de la machine (`src/server/ai/clesDuPoste.ts`).
 *
 * Sans import : le proxy lit ce fichier aussi bien que les services.
 */
type Env = Record<string, string | undefined>;

export function modePoste(env: Env = process.env): boolean {
  return env.MODE_POSTE === "1" && !env.VERCEL;
}

/**
 * L'origine du portail (sans barre finale). `https` exigé : la session de la
 * personne y voyage (signatures du moteur) ; `http` toléré vers la machine
 * elle-même, pour les essais. Absente ou refusée : une erreur explicite.
 */
export function urlDuPortail(env: Env = process.env): string {
  const brute = env.POSTE_PORTAIL_URL;
  if (!brute || !URL.canParse(brute)) throw new Error("POSTE_PORTAIL_URL doit donner l'adresse du portail (https://…).");
  const url = new URL(brute);
  const surLaMachine = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && surLaMachine)) throw new Error("POSTE_PORTAIL_URL doit commencer par https://.");
  return url.origin;
}

/** L'origine des liens envoyés par email : le portail depuis un poste (`127.0.0.1` n'ouvre rien ailleurs), sinon celle du site. */
export function origineDesEmails(env: Env = process.env): string {
  return modePoste(env) ? urlDuPortail(env) : (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000");
}

/** Ce geste demande un secret que le poste n'a pas : il se fait sur le portail. */
export class FonctionDuPortail extends Error {
  constructor(quoi: string) {
    super(`${quoi} : cela se fait sur le portail, pas sur l'app installée.`);
    this.name = "FonctionDuPortail";
  }
}

/** Les pages qui se résolvent par un jeton et la clé service-role (partage, invitation, mot de passe), et l'inscription par email. */
const PAGES_DU_PORTAIL = [/^\/partage\/./, /^\/rejoindre\/./, /^\/reinitialiser\/./, /^\/signup$/];

/** Les gestes d'administration des comptes, qui passent par la clé service-role. */
const GESTES_DU_PORTAIL: readonly { methode: string; chemin: RegExp }[] = [
  { methode: "POST", chemin: /^\/api\/admin\/view-as$/ },
  { methode: "DELETE", chemin: /^\/api\/admin\/accounts\/[^/]+$/ },
  { methode: "POST", chemin: /^\/api\/admin\/accounts\/[^/]+\/reset-password$/ },
  { methode: "GET", chemin: /^\/api\/admin\/accounts\/[^/]+\/rulesets$/ },
  { methode: "POST", chemin: /^\/api\/admin\/rulesets\/[^/]+\/transfer$/ },
  { methode: "POST", chemin: /^\/api\/campaigns\/[^/]+\/members\/[^/]+\/reset-password$/ },
];

/** Ce qu'un poste fait d'une requête : la jouer (`null`), ouvrir la page du portail, ou dire que le geste s'y fait. */
export function renvoiAuPortail(methode: string, chemin: string): "page" | "geste" | null {
  if (PAGES_DU_PORTAIL.some((p) => p.test(chemin))) return "page";
  if (GESTES_DU_PORTAIL.some((g) => g.methode === methode && g.chemin.test(chemin))) return "geste";
  return null;
}
