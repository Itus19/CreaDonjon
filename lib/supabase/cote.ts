import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { coteDesEntetes, type Cote } from "@/lib/poste/cote";
import { modePoste } from "@/lib/poste/mode";

/**
 * V5-72 (ADR 0238) — le seul endroit qui lit l'adresse et les clés des deux
 * bases, et qui construit les clients du serveur. Les deux bases portent les
 * mêmes identifiants : une erreur de côté écrirait sans bruit la ligne
 * jumelle. Un client garde donc le côté de sa naissance, et refuse de parler à
 * une autre adresse. Lignes directrices : `specs/deux-bases-une-app.md`.
 */
export class HoteInconnu extends Error {
  constructor() {
    super("Cette adresse n'est pas celle de l'app.");
    this.name = "HoteInconnu";
  }
}

/** Mémoïsé pour le rendu en cours. Sur le portail, l'hôte n'est pas lu : une page statique le reste. */
export const coteDeLaRequete = cache(async function coteDeLaRequete(): Promise<Cote> {
  if (!modePoste()) return "table";
  const cote = coteDesEntetes(await headers(), true);
  if (!cote) throw new HoteInconnu();
  return cote;
});

type Reglages = { readonly url: string; readonly clePublique: string; /** `undefined` : le nom que Supabase déduit de l'adresse, celui des sessions déjà ouvertes. */ readonly cookie: string | undefined };

function reglagesDuCote(cote: Cote): Reglages {
  // Figées à la construction par Next : elles doivent rester écrites en entier.
  if (cote === "table") return { url: process.env.NEXT_PUBLIC_SUPABASE_URL!, clePublique: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, cookie: undefined };
  const { POSTE_BASE_URL: url, POSTE_BASE_CLE_PUBLIQUE: clePublique } = process.env;
  if (!url || !clePublique) throw new Error("La base de cette machine n'est pas ouverte.");
  return { url, clePublique, cookie: "sb-poste-auth-token" };
}

const COTES = new WeakMap<object, Cote>();

/** Le côté d'un client. Sur un poste, un client né ailleurs n'en a pas, et c'est une erreur ; sur le portail, il n'y a que la table. */
export function coteDuClient(client: object): Cote {
  const cote = COTES.get(client);
  if (cote) return cote;
  if (modePoste()) throw new Error("Ce client n'a pas été construit par lib/supabase/cote.ts : son côté est inconnu.");
  return "table";
}

/** La clé d'une mémoire qui vit plus longtemps qu'une requête : les mêmes identifiants existent des deux côtés. */
export const cleParCote = (client: object, cle: string) => `${coteDuClient(client)}${commun.__partiesRemplacees ? `#${commun.__partiesRemplacees}` : ""}:${cle}`;

/**
 * V5-5 — une partie vient d'être remplacée par une autre version d'elle-même :
 * ses blocs gardent leur identifiant, et parfois leur numéro de version, avec
 * un autre contenu. Ce qui s'en souvenait se relit. Gardé sur `globalThis` :
 * deux routes ne partagent pas toujours leurs modules dans la version construite.
 */
export const oublierLesPartiesLues = (): void => void (commun.__partiesRemplacees = (commun.__partiesRemplacees ?? 0) + 1);
const commun = globalThis as typeof globalThis & { __partiesRemplacees?: number };

function fetchGarde(cote: Cote, url: string, suivant: typeof fetch | undefined): typeof fetch {
  // `async` : un refus est une promesse rejetée, comme une panne de réseau, jamais une exception qui échappe à l'appelant.
  return async (input, init) => {
    const vers = new URL(input instanceof Request ? input.url : input).origin;
    if (vers !== new URL(url).origin) throw new Error(`Un client du côté « ${cote} » a voulu parler à une autre base.`);
    return (suivant ?? fetch)(input, init);
  };
}

/** La session de la personne, lue dans les cookies de l'origine. */
export function construireAvecCookies(cote: Cote, cookies: CookieMethodsServer, mesure?: typeof fetch) {
  const { url, clePublique, cookie } = reglagesDuCote(cote);
  const client = createServerClient(url, clePublique, {
    global: { fetch: fetchGarde(cote, url, mesure) },
    ...(cookie ? { cookieOptions: { name: cookie } } : {}),
    cookies,
  });
  COTES.set(client, cote);
  return client;
}

/** Sans cookie : en visiteur, ou au nom de la personne dont on tient le jeton. */
export function construireSansCookie(cote: Cote, jeton?: string) {
  const { url, clePublique } = reglagesDuCote(cote);
  const client = createSupabaseClient<Database>(url, clePublique, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchGarde(cote, url, undefined), ...(jeton ? { headers: { Authorization: `Bearer ${jeton}` } } : {}) },
  });
  COTES.set(client, cote);
  return client;
}
