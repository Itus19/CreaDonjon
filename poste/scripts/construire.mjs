/**
 * V4-5 — construire l'installateur de l'app (`npm run construire` dans `poste/`).
 *
 *   1. l'app elle-même, en version autonome (`output: "standalone"`), avec la
 *      seule adresse de la base et sa clé publique ;
 *   2. l'assemblage : fichiers statiques, `sharp` pour Windows, aucun `.env` ;
 *   3. la fenêtre (TypeScript → JavaScript) ;
 *   4. les pièces de la base de la machine, les règles officielles, puis l'installateur, par electron-builder ;
 *   5. la recherche de secrets dans ce qui est livré. Un seul constat : échec.
 *
 * Marche sous Windows et sous Linux (avec wine, pour l'étape 4).
 * `--sans-installateur` : s'arrête à l'étape 3, pour lancer `npx electron .`.
 * `--sans-app` : garde l'app déjà assemblée.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chercherSecrets, roleDeLaCle } from "./chercherSecrets.mjs";

const POSTE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEPOT = resolve(POSTE, "..");
const APP = join(POSTE, "app-construite");
const options = new Set(process.argv.slice(2));
const essai = options.has("--sans-installateur");

const base = JSON.parse(readFileSync(join(POSTE, "base-en-ligne.json"), "utf8"));
if (roleDeLaCle(base.clePublique) !== "anon") throw new Error("base-en-ligne.json : `clePublique` n'est pas la clé publique (anon) de la base.");

function etape(titre) {
  console.log(`\n— ${titre}`);
}

/** Lance un outil Node par son fichier : ni `npx`, ni `.cmd`, donc pareil sous Windows et Linux. */
function lancer(fichier, args, cwd, env = process.env) {
  execFileSync(process.execPath, [fichier, ...args], { cwd, env, stdio: "inherit" });
}

/**
 * Next relie `sharp` par un lien vers son dossier. Emporté tel quel, il
 * pointerait vers la machine qui a construit le paquet : on met le dossier
 * lui-même à la place. (`dereference` de `cpSync` n'y suffit pas sous Windows.)
 */
function remplacerLesLiens(dossier) {
  for (const entree of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, entree.name);
    if (entree.isSymbolicLink()) {
      const cible = realpathSync(chemin);
      unlinkSync(chemin);
      cpSync(cible, chemin, { recursive: true });
    } else if (entree.isDirectory()) remplacerLesLiens(chemin);
  }
}

if (!options.has("--sans-app")) {
  etape("L'app");
  // Un environnement neuf : aucune variable de la machine n'entre dans le paquet.
  const garder = ["PATH", "Path", "HOME", "USERPROFILE", "SystemRoot", "SystemDrive", "ComSpec", "TEMP", "TMP", "APPDATA", "LOCALAPPDATA", "PATHEXT", "windir", "HTTPS_PROXY", "NODE_EXTRA_CA_CERTS"];
  const env = Object.fromEntries(garder.flatMap((nom) => (process.env[nom] ? [[nom, process.env[nom]]] : [])));
  lancer(join(DEPOT, "node_modules/next/dist/bin/next"), ["build"], DEPOT, {
    ...env,
    NODE_ENV: "production",
    // La vérification des types dépasse le tas ordinaire de Node.
    NODE_OPTIONS: "--max-old-space-size=8192",
    NEXT_TELEMETRY_DISABLED: "1",
    CONSTRUIRE_LE_POSTE: "1",
    NEXT_PUBLIC_SUPABASE_URL: base.url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: base.clePublique,
    NEXT_PUBLIC_SITE_URL: base.portail,
  });

  etape("L'assemblage");
  rmSync(APP, { recursive: true, force: true });
  cpSync(join(DEPOT, ".next/standalone"), APP, { recursive: true, dereference: true });
  remplacerLesLiens(APP);
  cpSync(join(DEPOT, ".next/static"), join(APP, ".next/static"), { recursive: true });
  cpSync(join(DEPOT, "public"), join(APP, "public"), { recursive: true });
  // Next copie les `.env` du dépôt s'il en trouve : un poste n'en a aucun.
  for (const nom of readdirSync(APP)) if (nom.startsWith(".env")) rmSync(join(APP, nom));

  if (!essai) {
    // `sharp` embarque un binaire par système : celui de Windows, où que l'on construise.
    const version = JSON.parse(readFileSync(join(APP, "node_modules/sharp/package.json"), "utf8")).version;
    const provisoire = mkdtempSync(join(tmpdir(), "sharp-"));
    writeFileSync(join(provisoire, "package.json"), "{}");
    execFileSync("npm", ["install", `sharp@${version}`, "--os=win32", "--cpu=x64", "--no-save", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: provisoire, stdio: "inherit", shell: process.platform === "win32" });
    rmSync(join(APP, "node_modules/@img"), { recursive: true, force: true });
    cpSync(join(provisoire, "node_modules/@img"), join(APP, "node_modules/@img"), { recursive: true });
    rmSync(provisoire, { recursive: true, force: true });
    if (!existsSync(join(APP, "node_modules/@img/sharp-win32-x64"))) throw new Error("Le binaire Windows de sharp manque.");
  }
}

etape("La fenêtre");
rmSync(join(POSTE, "dist"), { recursive: true, force: true });
lancer(join(DEPOT, "node_modules/typescript/bin/tsc"), ["-p", POSTE], POSTE);
const { releverTemoins } = await import(pathToFileURL(join(POSTE, "dist/noyau/temoins.js")).href);
const migrations = join(DEPOT, "supabase/migrations");
const temoins = releverTemoins(readdirSync(migrations).filter((f) => f.endsWith(".sql")).map((nom) => ({ nom, sql: readFileSync(join(migrations, nom), "utf8") })), 8);
writeFileSync(join(POSTE, "reglages-du-paquet.json"), JSON.stringify({ base: { url: base.url, clePublique: base.clePublique }, portail: base.portail, temoins }, null, 2));

if (!essai && process.platform === "win32") {
  etape("Les pièces de la base");
  lancer(join(POSTE, "scripts/pieces.mjs"), [], POSTE);

  etape("Les règles officielles");
  lancer(join(POSTE, "scripts/regles.mjs"), [], POSTE);
}

if (essai) {
  console.log("\nPrêt pour un essai : npx electron . (dans poste/)");
} else {
  if (process.platform === "win32") {
    etape("L'écran d'installation");
    // Le compilateur C# livré avec Windows ; sans lui (construction sous Linux), l'app installe sans rien montrer.
    const csc = join(process.env.SystemRoot, "Microsoft.NET/Framework64/v4.0.30319/csc.exe");
    execFileSync(csc, ["/nologo", "/target:winexe", "/optimize+", "/codepage:65001", "/r:System.Windows.Forms.dll", "/r:System.Drawing.dll", `/out:${join(POSTE, "aide", "ecran-installation.exe")}`, join(POSTE, "aide", "EcranInstallation.cs")], { stdio: "inherit" });
  }

  etape("L'installateur");
  rmSync(join(POSTE, "sortie"), { recursive: true, force: true });
  lancer(join(POSTE, "node_modules/electron-builder/cli.js"), ["--win", "--x64", "--publish", "never"], POSTE);

  etape("La recherche de secrets");
  const { constats, fichiers, noms } = chercherSecrets(join(POSTE, "sortie/win-unpacked"), base.clePublique);
  console.log(`${fichiers} fichiers parcourus.`);
  console.log(`Noms de variables lus par le code (sans valeur) : ${noms.join(", ") || "aucun"}.`);
  if (constats.length > 0) {
    console.error(`SECRET DANS LE PAQUET :\n${constats.map((c) => `- ${c}`).join("\n")}`);
    process.exit(1);
  }
  console.log("Aucun secret dans le paquet.");
  for (const nom of readdirSync(join(POSTE, "sortie")).filter((f) => f.endsWith(".exe"))) {
    console.log(`\nInstallateur : poste/sortie/${nom} (${Math.round(statSync(join(POSTE, "sortie", nom)).size / 1e6)} Mo)`);
  }
}
