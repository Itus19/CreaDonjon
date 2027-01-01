import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/**
 * V5-76 (ADR 0234) — les comptes de la base de la machine. Un seul geste ouvre
 * une session : l'app présente la clé des comptes, qu'elle seule reçoit, et dit
 * de qui il s'agit. Ni mot de passe, ni inscription : la personne a prouvé qui
 * elle est en ligne, et c'est sa session Windows qui garde la machine ensuite.
 *
 * Le reste est ce que `supabase-js` demande : renouveler, lire son compte,
 * fermer. Tout tient dans les jetons ; rien n'est gardé en mémoire.
 */
export type Personne = { readonly id: string; readonly email: string; readonly nom: string };

export type Clefs = {
  /** Signe les sessions : le service de données la connaît aussi. */
  readonly jetons: string;
  /** Ouvre une session au nom d'une personne. Le serveur de l'app la reçoit, la page jamais. */
  readonly comptes: string;
  /** Signe les changements du moteur : la base la connaît (`app_private.engine_signing_keys`). */
  readonly moteur: string;
  /** Signe l'adresse d'un fichier, le temps d'une page (V5-69). */
  readonly fichiers: string;
};

/** Des clés tirées du secret de la machine : en connaître une n'apprend pas les autres. */
export function clefsDe(secret: string): Clefs {
  const tirer = (usage: string) => createHmac("sha256", Buffer.from(secret, "hex")).update(`creadonjon-poste/${usage}`).digest("hex");
  return { jetons: tirer("jetons"), comptes: tirer("comptes"), moteur: tirer("moteur"), fichiers: tirer("fichiers") };
}

/** L'émetteur des sessions de la machine : le serveur y reconnaît une base qui n'est pas celle en ligne. */
export const EMETTEUR = "creadonjon-poste";
const DUREE_ACCES_S = 3600;
/** Long : sans Internet, rien d'autre ne rouvrirait la session. */
const DUREE_RENOUVELLEMENT_S = 365 * 24 * 3600;

type Contenu = { readonly iss: string; readonly typ: "acces" | "renouvellement"; readonly sub: string; readonly email: string; readonly nom: string; readonly session_id: string; readonly exp: number };

const enBase64 = (objet: object) => Buffer.from(JSON.stringify(objet)).toString("base64url");
const sceau = (texte: string, cle: string) => createHmac("sha256", cle).update(texte).digest();

export function signerUnJeton(contenu: object, cle: string): string {
  const texte = `${enBase64({ alg: "HS256", typ: "JWT" })}.${enBase64(contenu)}`;
  return `${texte}.${sceau(texte, cle).toString("base64url")}`;
}

/** Le contenu d'un jeton signé par cette clé, quel qu'il soit ; sinon `null`. */
export function lireUnSceau(jeton: string, cle: string): object | null {
  const [tete, corps, signature] = jeton.split(".");
  if (!tete || !corps || !signature) return null;
  const attendue = sceau(`${tete}.${corps}`, cle);
  const recue = Buffer.from(signature, "base64url");
  if (recue.length !== attendue.length || !timingSafeEqual(recue, attendue)) return null;
  return JSON.parse(Buffer.from(corps, "base64url").toString("utf8")) as object;
}

/** Le contenu d'une session de la machine encore valable, du genre attendu ; sinon `null`. */
function lireUnJeton(jeton: string, genre: Contenu["typ"], cle: string, maintenant: number): Contenu | null {
  const contenu = lireUnSceau(jeton, cle) as Partial<Contenu> | null;
  return contenu?.iss === EMETTEUR && contenu.typ === genre && typeof contenu.exp === "number" && contenu.exp > maintenant ? (contenu as Contenu) : null;
}

const utilisateur = (p: Personne) => ({
  id: p.id,
  aud: "authenticated",
  role: "authenticated",
  email: p.email,
  app_metadata: {},
  user_metadata: { display_name: p.nom },
  identities: [],
  created_at: "2027-01-01T00:00:00Z",
});

function ouvrirUneSession(p: Personne, sessionId: string, cle: string, maintenant: number) {
  const commun = { iss: EMETTEUR, sub: p.id, email: p.email, nom: p.nom, session_id: sessionId, iat: maintenant };
  return {
    access_token: signerUnJeton({ ...commun, typ: "acces", role: "authenticated", aud: "authenticated", exp: maintenant + DUREE_ACCES_S }, cle),
    token_type: "bearer",
    expires_in: DUREE_ACCES_S,
    expires_at: maintenant + DUREE_ACCES_S,
    refresh_token: signerUnJeton({ ...commun, typ: "renouvellement", exp: maintenant + DUREE_RENOUVELLEMENT_S }, cle),
    user: utilisateur(p),
  };
}

export type Demande = { readonly methode: string; readonly chemin: string; readonly autorisation: string | undefined; readonly cleDesComptes: string | undefined; readonly corps: string };
export type Reponse = { readonly code: number; readonly corps: object | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refus = (code: number, error_code: string, msg: string): Reponse => ({ code, corps: { code, error_code, msg } });

function lireLeCorps(texte: string): Record<string, unknown> {
  try {
    const objet: unknown = JSON.parse(texte || "{}");
    return typeof objet === "object" && objet !== null ? (objet as Record<string, unknown>) : {};
  } catch {
    // catch-attendu : un corps illisible vaut un corps vide, et la demande est refusée plus loin.
    return {};
  }
}

function memeCle(recue: string | undefined, attendue: string): boolean {
  const a = Buffer.from(recue ?? "");
  const b = Buffer.from(attendue);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** `inscrire` : écrit la personne dans la base de la machine, si elle n'y est pas. */
export async function repondreAuxComptes(demande: Demande, clefs: Clefs, inscrire: (p: Personne) => Promise<void>, maintenant = Math.floor(Date.now() / 1000)): Promise<Reponse> {
  const [chemin, question = ""] = demande.chemin.split("?");
  const geste = `${demande.methode} ${chemin}`;

  if (geste === "POST /poste/session") {
    if (!memeCle(demande.cleDesComptes, clefs.comptes)) return refus(403, "no_authorization", "Seule l'app de cet ordinateur ouvre une session ici.");
    const { id, email, nom } = lireLeCorps(demande.corps);
    if (typeof id !== "string" || !UUID.test(id) || typeof email !== "string" || typeof nom !== "string") return refus(400, "validation_failed", "Il manque la personne.");
    const personne = { id: id.toLowerCase(), email, nom };
    await inscrire(personne);
    return { code: 200, corps: ouvrirUneSession(personne, randomUUID(), clefs.jetons, maintenant) };
  }

  if (geste === "POST /token" && new URLSearchParams(question).get("grant_type") === "refresh_token") {
    const recu = lireLeCorps(demande.corps).refresh_token;
    const contenu = typeof recu === "string" ? lireUnJeton(recu, "renouvellement", clefs.jetons, maintenant) : null;
    if (!contenu) return refus(400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
    return { code: 200, corps: ouvrirUneSession({ id: contenu.sub, email: contenu.email, nom: contenu.nom }, contenu.session_id, clefs.jetons, maintenant) };
  }

  if (geste === "GET /user") {
    const contenu = lireUnJeton(demande.autorisation?.replace(/^Bearer /i, "") ?? "", "acces", clefs.jetons, maintenant);
    return contenu ? { code: 200, corps: utilisateur({ id: contenu.sub, email: contenu.email, nom: contenu.nom }) } : refus(403, "bad_jwt", "invalid JWT");
  }

  // Rien à fermer ici : `supabase-js` oublie les jetons de son côté.
  if (geste === "POST /logout") return { code: 204, corps: null };
  return refus(501, "not_implemented", "Ce geste se fait en ligne.");
}

/** Le SQL d'`inscrire`. Les valeurs passent en hexadécimal : aucune ne peut porter du SQL. */
export function sqlDInscription({ id, email, nom }: Personne): string {
  if (!UUID.test(id)) throw new Error("Identifiant de compte inattendu.");
  const texte = (valeur: string) => `convert_from(decode('${Buffer.from(valeur, "utf8").toString("hex")}', 'hex'), 'UTF8')`;
  return `insert into auth.users (id, email, raw_user_meta_data) values ('${id}', ${texte(email)}, jsonb_build_object('display_name', ${texte(nom)}))
on conflict (id) do update set email = excluded.email;`;
}

/** La clé du moteur, donnée à la base : elle vérifie ce que le serveur de l'app signe sur place. */
export const ID_CLE_DU_MOTEUR = "poste";
export const sqlDeLaCleDuMoteur = (cle: string): string =>
  `insert into app_private.engine_signing_keys (id, secret) values ('${ID_CLE_DU_MOTEUR}', decode('${cle}', 'hex')) on conflict (id) do update set secret = excluded.secret, active = true;`;
