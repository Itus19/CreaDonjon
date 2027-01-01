import { createHash } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/types/database";

/**
 * V4-262 — La base du banc : un client Supabase dont chaque requête est
 * comptée, dans le banc et jamais dans le code de l'app.
 *
 * **Les réponses, une à la fois.** Les lectures simultanées partent ensemble,
 * une écriture part seule ; mais les réponses se remettent toujours dans
 * l'ordre où le code les a demandées. Les dés tombent donc dans le même ordre
 * (deux passages de même graine sont identiques), et le temps du moteur se
 * sépare du temps de la base. Une demande lancée pendant qu'une autre attend
 * fait partie de la même vague : le nombre de vagues est celui des
 * allers-retours que la vraie base ferait attendre.
 *
 * **Les identifiants.** Le moteur tire des graines des identifiants que la
 * base donne au hasard. Le banc les choisit lui-même à l'insertion, d'après le
 * contenu de la ligne et son rang : même partie, mêmes identifiants.
 */
export interface Requete {
  methode: string;
  /** `blocks`, `rpc/save_entity_blocks`, `auth/user`. */
  cible: string;
  octetsLus: number;
  octetsEcrits: number;
  /** Ce que cette requête a fait attendre de plus que celles d'avant : leur somme est le temps passé à attendre la base. */
  ms: number;
  /** Lancée alors que rien n'attendait. */
  ouvreUneVague: boolean;
}

const requetes: Requete[] = [];
/** Les requêtes depuis la dernière demande. */
export function releverLesRequetes(): Requete[] {
  return requetes.splice(0);
}

let enCours = 0;
let file: Promise<unknown> = Promise.resolve();
/** Fini quand la dernière écriture lancée est faite, et quand toutes les demandes lancées le sont. */
let ecritures: Promise<unknown> = Promise.resolve();
let toutes: Promise<unknown> = Promise.resolve();
let derniereRemise = 0;
const tablesAvecId = new Set<string>();
const vues = new Map<string, number>();
let sel = "";

function identifiant(table: string, ligne: string): string {
  const cle = `${table}:${ligne}`;
  const rang = vues.get(cle) ?? 0;
  vues.set(cle, rang + 1);
  const h = createHash("sha256").update(`${sel}:${cle}:${rang}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Une insertion de lignes sans identifiant en reçoit un, avec la colonne que PostgREST attend. */
function avecIdentifiants(url: URL, methode: string, corps: string, table: string): string {
  if (methode !== "POST" || !tablesAvecId.has(table) || corps === "") return corps;
  const lu: unknown = JSON.parse(corps);
  const lignes = (Array.isArray(lu) ? lu : [lu]) as Record<string, unknown>[];
  if (lignes.length === 0 || lignes.some((l) => "id" in l)) return corps;
  const colonnes = url.searchParams.get("columns");
  if (colonnes !== null) url.searchParams.set("columns", `"id",${colonnes}`);
  const suite = lignes.map((l) => ({ id: identifiant(table, JSON.stringify(l)), ...l }));
  return JSON.stringify(Array.isArray(lu) ? suite : suite[0]);
}

const mesure: typeof fetch = async (entree, init) => {
  const url = new URL(typeof entree === "string" ? entree : entree instanceof URL ? entree.href : entree.url);
  const methode = init?.method ?? "GET";
  const cible = url.pathname.replace(/^\/rest\/v1\//, "").replace(/^\/(auth|storage)\/v1\//, "$1/");
  const corps = typeof init?.body === "string" ? avecIdentifiants(url, methode, init.body, cible) : init?.body;
  // Une lecture sans ordre rend les lignes dans celui du disque, qui change d'un passage à l'autre : à l'ordre près, la même partie.
  if (methode === "GET" && tablesAvecId.has(cible) && !url.searchParams.has("order") && !/count\(/.test(url.searchParams.get("select") ?? "")) url.searchParams.set("order", "id");
  const ouvreUneVague = enCours === 0;
  enCours += 1;
  const debut = performance.now();
  const lecture = methode === "GET" || methode === "HEAD";
  const echange = (lecture ? ecritures : toutes).then(async () => {
    const reponse = await fetch(url, { ...init, ...(corps !== undefined ? { body: corps } : {}) });
    return { reponse, texte: await reponse.text() };
  });
  // Rien n'est rendu : une promesse qui garderait la réponse les garderait toutes, jusqu'à remplir la mémoire.
  const rien = (): void => undefined;
  toutes = Promise.all([toutes, echange.then(rien, rien)]).then(rien);
  if (!lecture) ecritures = toutes;
  const tour = file.then(async () => {
    const { reponse, texte } = await echange;
    const maintenant = performance.now();
    requetes.push({ methode, cible, octetsLus: Buffer.byteLength(texte), octetsEcrits: typeof corps === "string" ? Buffer.byteLength(corps) : 0, ms: maintenant - Math.max(debut, derniereRemise), ouvreUneVague });
    derniereRemise = maintenant;
    const vide = [204, 205, 304].includes(reponse.status);
    return new Response(vide ? null : texte, { status: reponse.status, statusText: reponse.statusText, headers: reponse.headers });
  });
  // La remise suivante attend que le code ait réagi à celle-ci : sinon l'ordre des demandes dépendrait de la vitesse de la base.
  file = tour.catch(() => undefined).then(() => new Promise((suite) => setImmediate(suite)));
  try {
    return await tour;
  } finally {
    enCours -= 1;
  }
};

let client: SupabaseClient<Database> | null = null;
export function clientDuBanc(): SupabaseClient<Database> {
  if (!client) throw new Error("Le banc n'est pas encore connecté.");
  return client;
}

const variable = (nom: string): string => {
  const v = process.env[nom];
  if (!v) throw new Error(`${nom} manque. Le banc joue contre la base locale : \`supabase start\`, puis les adresses et clés que \`supabase status\` affiche.`);
  return v;
};

/** Le banc fait des dizaines de milliers de requêtes : la base en ligne est refusée, sans option pour passer outre (docs/QUOTAS.md §3). */
export function refuserLaBaseEnLigne(adresse: string): void {
  if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(adresse).hostname)) {
    throw new Error("Le banc de partie ne joue que contre une base locale (supabase start) : cent jours font des dizaines de milliers de requêtes, qui épuiseraient le plan gratuit.");
  }
}

const COMPTE = { email: "banc-de-partie@creadonjon.local", password: "banc-de-partie-base-locale" };

/** Connecte le compte du banc (créé dans la base locale au premier passage, superadmin : le solo lui est réservé). Rend aussi le client de service. */
export async function connecter(graine: number): Promise<{ admin: SupabaseClient<Database>; userId: string }> {
  const adresse = variable("NEXT_PUBLIC_SUPABASE_URL");
  refuserLaBaseEnLigne(adresse);
  sel = String(graine);
  vues.clear();
  const service = variable("SUPABASE_SERVICE_ROLE_KEY");
  const admin = createClient<Database>(adresse, service, { auth: { persistSession: false } });
  const schema = (await (await fetch(`${adresse}/rest/v1/`, { headers: { apikey: service, Authorization: `Bearer ${service}` } })).json()) as { definitions?: Record<string, { properties?: Record<string, { format?: string }> }> };
  for (const [table, d] of Object.entries(schema.definitions ?? {})) if (d.properties?.id?.format === "uuid") tablesAvecId.add(table);

  client = createClient<Database>(adresse, variable("NEXT_PUBLIC_SUPABASE_ANON_KEY"), { auth: { persistSession: false }, global: { fetch: mesure } });
  let session = await client.auth.signInWithPassword(COMPTE);
  if (session.error) {
    const cree = await admin.auth.admin.createUser({ ...COMPTE, email_confirm: true });
    if (cree.error) throw new Error(`Compte du banc non créé : ${cree.error.message}`);
    session = await client.auth.signInWithPassword(COMPTE);
  }
  if (session.error || !session.data.user) throw new Error(`Compte du banc non connecté : ${session.error?.message ?? "sans raison"}`);
  const userId = session.data.user.id;
  const { error } = await admin.from("profiles").update({ account_role: "superadmin" }).eq("id", userId);
  if (error) throw new Error(`Compte du banc sans droit au solo : ${error.message}`);
  // Les mondes du passage d'avant : mêmes identifiants (choisis plus haut), ils bloqueraient celui-ci. Seulement ceux de ce compte, dans la base locale.
  const efface = await admin.from("worlds").delete().eq("owner_id", userId);
  if (efface.error) throw new Error(`Mondes du passage précédent non effacés : ${efface.error.message}`);
  // V5-50 : de même pour les règles importées (`--regles`), une fois leurs mondes partis.
  const regles = await admin.from("rulesets").delete().eq("created_by", userId).eq("is_official_base", false);
  if (regles.error) throw new Error(`Règles du passage précédent non effacées : ${regles.error.message}`);
  return { admin, userId };
}

/** Ce que la base garde du monde en fin de journée. Par le client de service : hors du compte des tours. */
export async function croissanceDuMonde(admin: SupabaseClient<Database>, worldId: string, campaignId: string): Promise<{ revisions: number; evenements: number; mondeOctets: number }> {
  const [revisions, evenements, monde] = await Promise.all([
    admin.from("entity_revisions").select("id, entities!inner(world_id)", { count: "exact", head: true }).eq("entities.world_id", worldId),
    admin.from("session_events").select("id, sessions!inner(campaign_id)", { count: "exact", head: true }).eq("sessions.campaign_id", campaignId),
    admin.from("blocks").select("data, entities!inner(world_id)").eq("entities.world_id", worldId).in("block_type", ["generated_world", "world_season", "world_pages"]),
  ]);
  const erreur = revisions.error ?? evenements.error ?? monde.error;
  if (erreur) throw new Error(`Croissance illisible : ${erreur.message}`);
  return { revisions: revisions.count ?? 0, evenements: evenements.count ?? 0, mondeOctets: Buffer.byteLength(JSON.stringify((monde.data ?? []).map((b) => b.data))) };
}
