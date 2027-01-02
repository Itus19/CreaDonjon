import { EMETTEUR, signerUnJeton } from "./comptes";

/**
 * V5-67 (ADR 0232) — ce que la base de la machine doit dire pour que l'app la
 * prenne pour sa base habituelle : les réglages de Postgres, les rôles et les
 * schémas que les migrations attendent, et les deux jetons qu'un client présente.
 */

/**
 * La langue de la base. Le tri vient d'ICU (« é » se range près de « e »,
 * comme en ligne) ; la classe des lettres vient du système et doit connaître
 * les accents, sinon la recherche approchée (`pg_trgm`) les prend pour des
 * espaces. Windows porte ce nom-là quelle que soit sa langue d'affichage.
 */
export function argumentsDeCreation(systeme: NodeJS.Platform): string[] {
  const lettres = systeme === "win32" ? "English_United States.1252" : "C.UTF-8";
  return ["-U", "postgres", "-E", "UTF8", "--locale=C", `--lc-ctype=${lettres}`, "--locale-provider=icu", "--icu-locale=en-US", "-A", "scram-sha-256"];
}

/**
 * Les réglages, réécrits à chaque démarrage : une version de l'app peut les
 * changer. Petits, parce qu'une seule personne joue et que la mémoire est
 * comptée contre le modèle d'IA (spec §6).
 */
export function reglagesDePostgres(port: number): string {
  return [
    "# Écrit par CreaDonjon à chaque démarrage : une retouche faite ici serait perdue.",
    "listen_addresses = '127.0.0.1'",
    `port = ${port}`,
    "unix_socket_directories = ''",
    "max_connections = 20",
    "shared_buffers = 64MB",
    "max_wal_size = 256MB",
    "max_logical_replication_workers = 0",
    "timezone = 'UTC'",
    "log_timezone = 'UTC'",
    "lc_messages = 'C'",
    "default_text_search_config = 'pg_catalog.english'",
    "",
  ].join("\n");
}

/** Le temps de redonner un mot de passe perdu : la machine seule, le compte du propriétaire seul. */
export const ACCES_SANS_MOT_DE_PASSE = "host all postgres 127.0.0.1/32 trust\n";

const HEXADECIMAL = /^[0-9a-f]{64}$/;

export function exigerSecret(secret: string): void {
  // Il entre tel quel dans une instruction SQL : rien d'autre que des chiffres hexadécimaux.
  if (!HEXADECIMAL.test(secret)) throw new Error("Le secret de la base n'a pas la forme attendue.");
}

export const sqlDesMotsDePasse = (secret: string): string => {
  exigerSecret(secret);
  return `alter role postgres password '${secret}'; alter role authenticator password '${secret}';`;
};

/**
 * Le socle : ce que Supabase pose avant nos migrations, réduit à ce qu'elles
 * emploient. Passe en une seule transaction, une seule fois.
 */
export function sqlDuSocle(secret: string): string {
  exigerSecret(secret);
  return `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role authenticator login noinherit password '${secret}';
grant anon, authenticated, service_role to authenticator;

alter database postgres set search_path = public, extensions;
create schema extensions;
-- Supabase la pose là d'avance ; les fonctions signées l'y cherchent par son nom entier.
create extension pgcrypto with schema extensions;
grant usage on schema public, extensions to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create publication supabase_realtime;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  aud text default 'authenticated',
  role text default 'authenticated',
  email text unique,
  raw_user_meta_data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
alter table auth.users enable row level security;
grant select on auth.users to service_role;
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create function auth.role() returns text language sql stable as
  $$ select auth.jwt() ->> 'role' $$;

create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id), name text, owner uuid,
  metadata jsonb, created_at timestamptz default now(),
  unique (bucket_id, name)
);
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant all on storage.buckets, storage.objects to anon, authenticated, service_role;
create function storage.foldername(name text) returns text[] language sql immutable as
  $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`;
}

/** La clé qu'un client Supabase présente d'abord. Elle n'ouvre que la base de cette machine. */
export const cleDuRole = (role: "anon" | "service_role", cleDesJetons: string): string => signerUnJeton({ iss: EMETTEUR, role, iat: 1_767_225_600, exp: 4_891_363_200 }, cleDesJetons);

/**
 * Où mène une adresse demandée à l'aiguilleur. Un nom d'hôte étranger est
 * refusé : une page web peut faire pointer son propre nom vers la machine.
 */
export type Destination = { readonly vers: "donnees" | "comptes" | "fichiers"; readonly chemin: string } | { readonly vers: "refus"; readonly code: 403 | 501 };

export function aiguiller(url: string, hote: string | undefined, origine: string | undefined): Destination {
  if (!estLaMachine(hote) || (origine !== undefined && !estUnePageDeLApp(origine))) return { vers: "refus", code: 403 };
  const [, service, suite] = /^\/(rest|auth|storage)\/v1(\/.*|\?.*|)$/.exec(url) ?? [];
  if (suite === undefined) return { vers: "refus", code: 501 };
  return { vers: service === "rest" ? "donnees" : service === "auth" ? "comptes" : "fichiers", chemin: suite.startsWith("/") ? suite : `/${suite}` };
}

/** `solo.localhost` : l'adresse du jeu sur la machine (V5-72). Un nom en `.localhost` ne mène jamais ailleurs, aucune page du web ne peut le porter. */
const estUnePageDeLApp = (origine: string) => estLaMachine(origine.replace(/^https?:\/\/(solo\.(?=localhost))?/, ""));

function estLaMachine(hote: string | undefined): boolean {
  return /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(hote ?? "");
}

/** Ce que répond une base qui finit de démarrer ou de rejouer son journal après un arrêt brutal. */
export const seRepareEncore = (erreur: string): boolean => /the database system is (?:not yet accepting connections|starting up|in recovery mode)/.test(erreur);
