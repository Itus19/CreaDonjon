/**
 * V5-66, V5-67 — essayer la base de la machine pour de vrai (`npm run essayer:base`),
 * avec les pièces données (par défaut celles de `poste/pieces`) : la créer, la
 * lire, la tuer, la rouvrir..
 *
 *   node scripts/essayer-base.mjs [dossier des pièces]
 */
import { execFileSync, fork } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import base from "../dist/base/base.js";
import regles from "../dist/noyau/regles.js";

// Celui de l'app, pas une copie : c'est lui que la base doit contenter.
const { createClient } = createRequire(import.meta.url)("@supabase/supabase-js");

const POSTE = resolve(import.meta.dirname, "..");
const WINDOWS = process.platform === "win32";
const pieces = { dossier: resolve(process.argv[2] ?? join(POSTE, "pieces")) };
const MIGRATIONS = process.env.MIGRATIONS ?? resolve(POSTE, "../supabase/migrations");
const REGLES = process.env.REGLES ?? join(POSTE, "regles", "regles-officielles.copie");
const journal = [];
const noter = (texte) => {
  journal.push(texte);
  console.log(`  · ${texte}`);
};

// Le second processus de l'essai « tuée » : il ouvre la base, puis attend d'être tué.
if (process.env.ESSAI_A_TUER) {
  const { dossier, secret } = JSON.parse(process.env.ESSAI_A_TUER);
  const b = await base.ouvrirLaBase({ pieces, dossier, migrations: MIGRATIONS, regles: REGLES, secret, noter });
  process.send({ url: b.url });
  await new Promise(() => setInterval(() => undefined, 1000));
}

function exiger(vrai, quoi) {
  console.log(`${vrai ? "✓" : "✗"} ${quoi}`);
  if (vrai) return;
  for (const f of ["postgres.log"]) if (existsSync(join(dossier, f))) console.log(readFileSync(join(dossier, f), "utf8").slice(-3000));
  process.exitCode = 1;
  throw new Error(quoi);
}

/** Les processus des pièces : numéro et nom. */
function processus() {
  if (WINDOWS) {
    const commande = `Get-Process | Where-Object { $_.Path -like '${pieces.dossier}\\*' } | ForEach-Object { "$($_.Id) $($_.ProcessName) $([math]::Round($_.PrivateMemorySize64/1MB))" }`;
    return execFileSync("powershell", ["-NoProfile", "-Command", commande], { encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
  }
  return execFileSync("ps", ["-eo", "pid,comm,rss"], { encoding: "utf8" }).split("\n").map((l) => l.trim()).filter((l) => /^\d+ (postgres|postgrest) /.test(l));
}
const tuer = (pid) => process.kill(Number(pid), "SIGKILL");
const numeroDuMaitre = () => Number(readFileSync(join(dossier, "donnees", "postmaster.pid"), "utf8").split("\n")[0]);

// Un nom accentué et une espace : un compte Windows peut s'appeler « Léa Été ».
const racine = mkdtempSync(join(tmpdir(), "base "));
const dossier = join(racine, "Léa Été");
let secret = randomBytes(32).toString("hex");
const ouvrir = (migrations = MIGRATIONS, regles = REGLES, dire = undefined) => base.ouvrirLaBase({ pieces, dossier, migrations, regles, secret, noter, dire });
/** Ce que le fichier livré porte : combien de lignes de chaque sorte. */
const compter = (copie, genre) => copie.split("\n").filter((l) => l.startsWith(`${genre}\t`)).length;
const lire = (b, chemin, options = {}) => fetch(`${b.url}/rest/v1/${chemin}`, { ...options, headers: { apikey: b.cles.anon, ...options.headers } });

const TABLE_D_ESSAI = `create table essai (id int primary key, nom text, v vector(3)); alter table essai enable row level security;
    create policy lecture on essai for select to anon using (id < 10);
    insert into essai values (1, 'zèbre', '[1,2,3]'), (2, 'Élan', '[1,2,4]'), (3, 'eau', null), (11, 'secret', null);
    notify pgrst, 'reload schema';`;

try {
  // V5-71 : Postgres tué pendant que les règles se posent, puis une seconde ouverture.
  const coupee = await ouvrir(MIGRATIONS, REGLES, (travail) => travail === "regles" && setTimeout(() => tuer(numeroDuMaitre()), 200)).then(() => "ouverte", () => "coupée");
  exiger(coupee === "coupée", "une coupure pendant la pose des règles n'ouvre pas une base à moitié remplie");
  let b = await ouvrir();
  const livrees = readFileSync(REGLES, "utf8");
  const posees = async (base) => (await base.sql("select (select count(*) from ruleset_entries), (select count(*) from ruleset_entry_blocks), (select count(*) from ruleset_entry_translations), (select count(*) from ruleset_entry_refs)")).trim();
  const attendues = ["fiche", "bloc", "traduction", "renvoi"].map((g) => compter(livrees, g)).join("|");
  exiger((await posees(b)) === attendues && compter(livrees, "fiche") > 3400, `l'ouverture suivante finit la pose, sans doublon (fiches, blocs, traductions, renvois : ${attendues})`);
  exiger(regles.empreinteDesRegles(await b.sql(regles.SQL_POUR_TIRER_LES_REGLES)) === regles.empreinteDesRegles(livrees), "ce que la base a reçu redonne le fichier, à l'octet près");
  exiger(readdirSync(dossier).every((f) => f !== "creation"), "aucun mot de passe ne reste en clair dans le dossier");

  const nombre = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).length;
  exiger((await b.sql("select count(*) from poste.migrations")).trim() === String(nombre), `une base neuve reçoit les ${nombre} migrations du dépôt`);
  const mondes = await fetch(`${b.url}/rest/v1/worlds?select=id`, { headers: { apikey: b.cles.service } });
  exiger(mondes.status === 200 && (await mondes.text()) === "[]", "les tables de l'app se lisent par l'aiguilleur");

  // V5-76 : une session ouverte sans Internet, par le client de l'app.
  const lea = { id: randomUUID(), email: "lea@exemple.fr", nom: "Léa d'Été" };
  const seConnecter = (cle) => fetch(`${b.url}/auth/v1/poste/session`, { method: "POST", headers: { "x-cle-des-comptes": cle }, body: JSON.stringify(lea) });
  exiger((await seConnecter(b.cles.anon)).status === 403, "sans la clé des comptes, aucune session ne s'ouvre");
  await seConnecter(b.cles.comptes);
  const session = await (await seConnecter(b.cles.comptes)).json();
  const client = createClient(b.url, b.cles.anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const posee = await client.auth.setSession(session);
  exiger(posee.error === null && posee.data.user.id === lea.id, "le client de l'app ouvre la session, avec l'identifiant du compte en ligne");
  const monde = await client.from("worlds").insert({ name: "Monde d'essai", slug: "essai", owner_id: lea.id });
  const vus = await client.from("worlds").select("owner_id");
  exiger(monde.error === null && vus.data?.length === 1, `elle crée un monde et le relit (${monde.error?.message ?? "sans erreur"})`);
  const sansSession = await createClient(b.url, b.cles.anon, { auth: { persistSession: false } }).from("worlds").select("id");
  exiger(sansSession.data?.length === 0, "sans session, ce monde ne se voit pas");
  const suite = await client.auth.refreshSession();
  const lue = await client.auth.getClaims();
  exiger(suite.error === null && lue.data?.claims.sub === lea.id, "la session se renouvelle et se relit");
  const fausse = await client.auth.signInWithPassword({ email: lea.email, password: "x" });
  exiger(fausse.error !== null, "aucun mot de passe n'ouvre la base de la machine");

  // V5-69 : les gestes de `src/server/services/storage.ts`, par le même client.
  const mondeId = (await client.from("worlds").select("id").single()).data.id;
  const image = Buffer.concat([Buffer.from("RIFF0000WEBP"), randomBytes(50_000)]);
  const assets = client.storage.from("assets");
  const nom = `${mondeId}/${randomUUID()}.webp`;
  const depot = await assets.upload(nom, image, { contentType: "image/webp" });
  exiger(depot.error === null && existsSync(join(dossier, "fichiers", "assets", ...nom.split("/"))), `une image se range sur le disque (${depot.error?.message ?? "sans erreur"})`);
  exiger((await assets.upload(nom, image, { contentType: "image/webp" })).error !== null, "la même ne s'écrase pas");
  exiger((await assets.upload(`${mondeId}/x.txt`, image, { contentType: "text/plain" })).error !== null, "un type interdit est refusé");
  exiger((await assets.upload(`${randomUUID()}/x.webp`, image, { contentType: "image/webp" })).error !== null, "rien ne se range dans le monde d'une autre personne");
  exiger((await assets.createSignedUrl(nom, 60)).error !== null, "sans sa ligne dans le wiki, l'image ne se lit pas");
  await b.sql(`insert into assets (id, world_id, storage_path, mime_type, byte_size, visibility_level, uploaded_by) values (gen_random_uuid(), '${mondeId}', '${nom}', 'image/webp', 1, 'gm', '${lea.id}')`);
  const signee = await assets.createSignedUrl(nom, 60);
  const recue = await fetch(signee.data.signedUrl);
  exiger(recue.headers.get("content-type") === "image/webp" && image.equals(Buffer.from(await recue.arrayBuffer())), "elle se relit à l'octet près par son adresse signée");
  exiger((await fetch(signee.data.signedUrl.replace("token=e", "token=f"))).status !== 200 && (await fetch(`${b.url}/storage/v1/object/assets/${nom}`, { headers: { apikey: b.cles.anon } })).status === 404, "une adresse retouchée, ou personne de connecté : rien");
  const copie = await assets.copy(nom, `${mondeId}/copie.webp`);
  exiger(copie.error === null && existsSync(join(dossier, "fichiers", "assets", mondeId, "copie.webp")), "elle se copie");
  const retrait = await assets.remove([nom]);
  exiger(retrait.data?.length === 1 && !existsSync(join(dossier, "fichiers", "assets", ...nom.split("/"))), "elle s'efface du disque");

  const signe = (cle) => {
    const p_payload = JSON.stringify({ key_id: "poste", nonce: randomUUID(), issued_at: new Date().toISOString(), campaign_id: randomUUID(), changes: [] });
    return client.rpc("apply_engine_change", { p_payload, p_signature: createHmac("sha256", Buffer.from(cle, "hex")).update(p_payload).digest("hex") });
  };
  const bonne = (await signe(b.cles.moteur)).error?.message;
  const mauvaise = (await signe("00".repeat(32))).error?.message;
  exiger(mauvaise === "signature invalide" && bonne !== mauvaise, `la base vérifie la signature faite sur place (ensuite : ${bonne})`);

  await b.sql(TABLE_D_ESSAI);
  const un = async (sql) => (await b.sql(sql)).trim();
  exiger((await un("select lower('ÉLAN') || unaccent('Œuvre') || encode(digest('a','sha256'),'hex')")).startsWith("élanOEuvreca978112"), "les accents se mettent en minuscules, les extensions répondent");
  exiger((await un("select array_length(show_trgm('été'),1)")) === "4", "la recherche approchée connaît les lettres accentuées");
  exiger((await un("select id from essai order by v <-> '[1,2,4]' limit 1")) === "2", "la recherche par vecteur répond");

  const trouver = async () => {
    for (let i = 0; i < 50; i++, await attendre(100)) {
      const r = await lire(b, "essai?select=nom&order=nom");
      if (r.ok) return (await r.json()).map((l) => l.nom).join(" ");
    }
    return "rien";
  };
  const noms = await trouver();
  exiger(noms === "eau Élan zèbre", `l'aiguilleur lit la base, trie en français et cache la ligne interdite (${noms})`);
  exiger((await lire(b, "essai", { headers: { origin: "https://pirate.example" } })).status === 403, "une page web étrangère est refusée");
  exiger((await lire(b, "essai", { method: "POST", body: '{"id":4}', headers: { "content-type": "application/json" } })).status === 401, "la clé publique n'écrit pas");
  const memoire = processus().reduce((n, l) => n + Number(l.split(" ").pop()) / (WINDOWS ? 1 : 1024), 0);
  console.log(`  · mémoire des pièces, base presque vide : ${Math.round(memoire)} Mo`);

  tuer(numeroDuMaitre());
  await attendre(500);
  await lire(b, "essai").catch(() => null);
  exiger((await trouver()) === noms && journal.some((l) => l.startsWith("base relevée")), "Postgres tué en pleine marche : la base revient seule");

  tuer(processus().find((l) => l.includes("postgrest")).split(" ")[0]);
  await attendre(300);
  exiger((await trouver()) === noms, "l'accès aux données tué : il revient seul");

  let debut = Date.now();
  await b.fermer();
  exiger(processus().length === 0, `fermée : aucun processus (${Date.now() - debut} ms)`);

  debut = Date.now();
  b = await ouvrir();
  exiger((await trouver()) === noms, `rouverte avec ses données (${Date.now() - debut} ms)`);
  await b.fermer();

  // Deux versions suivantes de l'app : l'une porte une migration qui échoue, l'autre la même, corrigée.
  const suivantes = join(racine, "migrations");
  mkdirSync(suivantes);
  cpSync(MIGRATIONS, suivantes, { recursive: true });
  writeFileSync(join(suivantes, "29990101000000_bonne.sql"), "alter table essai add column age int;");
  writeFileSync(join(suivantes, "29990102000000_ratee.sql"), "update essai set nom = 'perdu'; select 1/0;");
  const refus = await ouvrir(suivantes).then((autre) => autre.fermer().then(() => null), (e) => String(e));
  exiger(refus?.includes("division by zero"), "une migration qui échoue le dit");
  exiger(processus().length === 0, "et ne laisse rien en marche");
  b = await ouvrir();
  exiger((await trouver()) === noms && (await un("select count(*) from information_schema.columns where table_name = 'essai' and column_name = 'age'")) === "0", "la base est revenue telle qu'elle était");
  await b.fermer();
  writeFileSync(join(suivantes, "29990102000000_ratee.sql"), "update essai set age = 30;");
  b = await ouvrir(suivantes);
  exiger((await trouver()) === noms && (await un("select min(age) from essai")) === "30", "la version corrigée met la base à jour, les données restent");
  await b.fermer();
  exiger(readdirSync(join(dossier, "copies")).length === 2, "deux copies gardées");
  exiger((await ouvrir().then(() => "ouverte", (e) => String(e))).includes("plus récente"), "une app plus ancienne n'ouvre pas une base plus récente");
  // Le reste de l'essai part de la version livrée.
  rmSync(dossier, { recursive: true, force: true });
  b = await ouvrir();
  await b.sql(TABLE_D_ESSAI);
  await b.fermer();

  const fils = fork(fileURLToPath(import.meta.url), [pieces.dossier], { env: { ...process.env, ESSAI_A_TUER: JSON.stringify({ dossier, secret }) } });
  await new Promise((rendre) => fils.once("message", rendre));
  fils.kill("SIGKILL");
  await attendre(300);
  console.log(`  · l'app tuée laisse ${processus().length} processus`);
  await base.ramasser(pieces, dossier);
  await attendre(300);
  exiger(processus().length === 0, "après un arrêt brutal, le lancement suivant ramasse tout");

  // Une version de l'app dont les règles ont changé : une fiche retouchée, une fiche retirée.
  const boule = async () => (await b.sql("select e.id, t.name from ruleset_entries e join rulesets r on r.id = e.ruleset_id join ruleset_entry_translations t on t.entry_id = e.id where r.base_system = 'dnd_srd_52' and e.entry_key = 'fireball'")).trim();
  b = await ouvrir();
  const avant = await boule();
  await b.fermer();
  const changees = join(racine, "changees.copie");
  writeFileSync(changees, livrees.split("\n").filter((l) => !/^\w+\tdnd_srd_52\tbless\t/.test(l)).map((l) => (l.startsWith("traduction\tdnd_srd_52\tfireball\t") ? l.replace("Boule de feu", "Grosse boule de feu") : l)).join("\n"));
  b = await ouvrir(MIGRATIONS, changees);
  exiger(avant.endsWith("|Boule de feu") && (await boule()) === avant.replace("|", "|Grosse ").replace("Boule", "boule"), "des règles changées se posent, et la fiche garde son identifiant");
  exiger((await b.sql("select count(*) from ruleset_entries e join rulesets r on r.id = e.ruleset_id where r.base_system = 'dnd_srd_52' and e.entry_key = 'bless'")).trim() === "0", "une fiche retirée du SRD s'en va");
  await b.fermer();

  secret = randomBytes(32).toString("hex");
  b = await ouvrir();
  exiger((await trouver()) === noms, "le secret perdu, les données restent");
  exiger(!/^host.*trust/m.test(readFileSync(join(dossier, "donnees", "pg_hba.conf"), "utf8")), "la base redemande son mot de passe");
  await b.fermer();
} finally {
  await base.ramasser(pieces, dossier);
  rmSync(racine, { recursive: true, force: true, maxRetries: 5 });
}
