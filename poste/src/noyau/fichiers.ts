import { lireUnSceau, signerUnJeton } from "./comptes";

/**
 * V5-69 (ADR 0235) — les fichiers de la base de la machine : ce que le client
 * de l'app demande à `/storage/v1`, et rien de plus. Le nom d'un fichier
 * devient un chemin sur le disque : c'est ici qu'il est contrôlé.
 */
export type DemandeDeFichier =
  | { readonly geste: "deposer"; readonly compartiment: string; readonly nom: string }
  | { readonly geste: "lire"; readonly compartiment: string; readonly nom: string }
  | { readonly geste: "signer"; readonly compartiment: string; readonly nom: string }
  | { readonly geste: "lire-signe"; readonly compartiment: string; readonly nom: string; readonly jeton: string }
  | { readonly geste: "retirer"; readonly compartiment: string }
  | { readonly geste: "copier" };

const COMPARTIMENT = /^[a-z][a-z0-9-]{0,40}$/;
const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,120}$/;
/** Windows donne un sens à ces noms, quelle que soit leur extension. */
const RESERVE = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

/** Un nom qui reste dans son dossier : ni `..`, ni lecteur, ni barre inversée, ni nom réservé. */
export function nomPermis(nom: string): boolean {
  const segments = nom.split("/");
  return segments.length <= 6 && segments.every((s) => SEGMENT.test(s) && !s.endsWith(".") && !s.includes("..") && !RESERVE.test(s));
}

export const compartimentPermis = (nom: string): boolean => COMPARTIMENT.test(nom);

/** `null` : ce geste n'existe pas ici, ou le nom est refusé. */
export function lireLaDemande(methode: string, adresse: string): DemandeDeFichier | null {
  const [chemin = "", question = ""] = adresse.split("?");
  let morceaux: string[];
  try {
    morceaux = chemin.split("/").slice(1).map(decodeURIComponent);
  } catch {
    // catch-attendu : un encodage faux est un nom refusé.
    return null;
  }
  if (morceaux.shift() !== "object") return null;
  if (methode === "POST" && morceaux.join("/") === "copy") return { geste: "copier" };
  const signe = morceaux[0] === "sign";
  if (signe || (methode === "GET" && morceaux[0] === "authenticated")) morceaux.shift();
  const [compartiment = "", ...reste] = morceaux;
  if (!compartimentPermis(compartiment)) return null;
  if (methode === "DELETE" && !signe && reste.length === 0) return { geste: "retirer", compartiment };
  const nom = reste.join("/");
  if (!nomPermis(nom)) return null;
  if (signe) {
    if (methode === "POST") return { geste: "signer", compartiment, nom };
    const jeton = new URLSearchParams(question).get("token");
    return methode === "GET" && jeton ? { geste: "lire-signe", compartiment, nom, jeton } : null;
  }
  if (methode === "POST") return { geste: "deposer", compartiment, nom };
  return methode === "GET" ? { geste: "lire", compartiment, nom } : null;
}

const DUREE_MAX_S = 7 * 24 * 3600;

/** L'adresse qui ouvre ce fichier, et lui seul, un court moment. Le type voyage dans le jeton : la base n'est pas relue. */
export function signerLAdresse(compartiment: string, nom: string, type: string, dureeS: number, cle: string, maintenant: number): string {
  const exp = maintenant + Math.min(Math.max(1, Math.floor(dureeS)), DUREE_MAX_S);
  const jeton = signerUnJeton({ fichier: `${compartiment}/${nom}`, type, exp }, cle);
  return `/object/sign/${compartiment}/${nom.split("/").map(encodeURIComponent).join("/")}?token=${jeton}`;
}

/** Le type du fichier si le jeton l'ouvre encore ; sinon `null`. */
export function typeOuvertPar(jeton: string, compartiment: string, nom: string, cle: string, maintenant: number): string | null {
  const contenu = lireUnSceau(jeton, cle) as { fichier?: unknown; type?: unknown; exp?: unknown } | null;
  if (!contenu || contenu.fichier !== `${compartiment}/${nom}` || typeof contenu.exp !== "number" || contenu.exp <= maintenant) return null;
  return typeof contenu.type === "string" ? contenu.type : null;
}
