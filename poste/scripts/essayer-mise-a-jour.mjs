/**
 * V4-6 — essayer une vraie mise à jour, sous Windows, après `npm run essayer`
 * (l'app est donc installée) : `npm run essayer:maj`.
 *
 * Construit la version suivante, la sert depuis cette machine comme GitHub le
 * ferait, et ne touche à rien : l'app se met à jour seule (ADR 0217).
 *   1. un fichier qui ne correspond pas à sa somme est refusé, et l'app s'ouvre ;
 *   2. la bonne version se télécharge, s'installe et redémarre.
 */
import { execFileSync, spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";

if (process.platform !== "win32") throw new Error("Cet essai demande Windows.");

const POSTE = resolve(import.meta.dirname, "..");
const installe = join(process.env.LOCALAPPDATA, "Programs", "creadonjon-poste");
const exe = join(installe, "CreaDonjon.exe");
const suivante = join(POSTE, "sortie-suivante");
const dossier = mkdtempSync(join(tmpdir(), "poste-maj-"));
const [majeure, mineure, correctif] = JSON.parse(readFileSync(join(POSTE, "package.json"), "utf8")).version.split(".").map(Number);
const version = `${majeure}.${mineure}.${correctif + 1}`;

// L'installateur relance l'app par l'Explorateur, qui ne connaît pas notre dossier d'essai : on lit aussi le journal ordinaire.
const journaux = [join(dossier, "journal.log"), join(process.env.APPDATA, "CreaDonjon", "journal.log")];
const journal = () => journaux.map((j) => (existsSync(j) ? readFileSync(j, "utf8") : "")).join("\n");

function exiger(vrai, quoi) {
  console.log(`${vrai ? "✓" : "✗"} ${quoi}`);
  if (!vrai) {
    console.log(`\nJournal :\n${journal()}`);
    process.exit(1);
  }
}

async function jusqua(condition, secondes) {
  for (const fin = Date.now() + secondes * 1000; Date.now() < fin; await attendre(500)) {
    if (condition()) return true;
  }
  return condition();
}

function fermerTout() {
  // `/T` : l'app et ses fils. Il ne reste rien à fermer quand elle s'est déjà arrêtée.
  spawn("taskkill", ["/F", "/T", "/IM", "CreaDonjon.exe"], { stdio: "ignore" });
}

rmSync(suivante, { recursive: true, force: true });
// La même recette, sauf l'adresse des mises à jour : une fois installée, elle ne doit pas se remplacer à son tour par la version de GitHub.
const recette = join(dossier, "recette.yml");
writeFileSync(recette, readFileSync(join(POSTE, "electron-builder.yml"), "utf8").replace(/^publish:[\s\S]*$/m, "publish:\n  provider: generic\n  url: http://127.0.0.1:49151\n"));
execFileSync(
  process.execPath,
  [join(POSTE, "node_modules/electron-builder/cli.js"), "--config", recette, "--win", "--x64", "--publish", "never", `-c.extraMetadata.version=${version}`, "-c.directories.output=sortie-suivante"],
  { cwd: POSTE, stdio: "inherit" },
);

const bonne = readFileSync(join(suivante, "latest.yml"), "utf8");
let annonce = bonne.replace(/sha512: .+/g, `sha512: ${"A".repeat(86)}==`);
const site = createServer((demande, reponse) => {
  const nom = basename(new URL(demande.url, "http://x").pathname);
  if (nom === "latest.yml") return reponse.end(annonce);
  const fichier = join(suivante, nom);
  if (!existsSync(fichier)) return reponse.writeHead(404).end();
  reponse.setHeader("content-length", statSync(fichier).size);
  createReadStream(fichier).pipe(reponse);
});
await new Promise((pret) => site.listen(0, "127.0.0.1", pret));
writeFileSync(join(installe, "resources", "app-update.yml"), `provider: generic\nurl: http://127.0.0.1:${site.address().port}\nupdaterCacheDirName: creadonjon-poste-updater\n`);

/** Une photo de l'écran, gardée avec l'action : ce que voit la personne pendant l'installation. */
function photographier(nom) {
  const sortie = join(POSTE, "photos");
  mkdirSync(sortie, { recursive: true });
  const commande = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $e=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $e.Width,$e.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($e.Location,[System.Drawing.Point]::Empty,$e.Size); $i.Save('${join(sortie, nom)}')`;
  execFileSync("powershell", ["-NoProfile", "-Command", commande]);
}
const ecranOuvert = () => execFileSync("tasklist", ["/FI", "IMAGENAME eq ecran-installation.exe", "/NH"], { encoding: "utf8" }).includes("ecran-installation");

const lancer = () => spawn(exe, [], { env: { ...process.env, POSTE_DOSSIER: dossier }, stdio: "ignore", detached: true }).unref();

lancer();
exiger(await jusqua(() => /mise à jour : .*sha512/i.test(journal()), 90), "un fichier qui ne correspond pas à sa somme est refusé");
exiger(await jusqua(() => journal().includes("fenêtre ouverte"), 90), "l'app s'ouvre quand même dans sa version actuelle");
fermerTout();
await attendre(3000);

annonce = bonne;
lancer();
exiger(await jusqua(() => journal().includes("mise à jour : téléchargée et vérifiée"), 90), `la version ${version} se télécharge`);
exiger(await jusqua(() => journal().includes("mise à jour : installation"), 30), "l'installation commence");
await attendre(5000);
exiger(ecranOuvert() && !journal().includes(`CreaDonjon ${version} démarre`), "l'écran-titre reste visible pendant l'installation");
photographier("installation.png");
exiger(await jusqua(() => journal().includes(`CreaDonjon ${version} démarre`), 120), `la version ${version} s'installe et redémarre seule`);
exiger(await jusqua(() => journal().split(`CreaDonjon ${version} démarre`).at(-1).includes("fenêtre ouverte"), 60), "elle s'ouvre");
exiger(await jusqua(() => !ecranOuvert(), 5), "l'écran d'installation se referme quand l'app est là");
photographier("rouverte.png");
fermerTout();
site.close();
console.log(`\nJournal :\n${journal()}`);
