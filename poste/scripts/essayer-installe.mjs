/**
 * V4-5 — essayer l'installateur construit, sous Windows (`npm run essayer`).
 *
 * Installe en silence, ouvre l'app sans que Git ni Node soient à sa portée,
 * attend l'écran de connexion, relève la mémoire, ferme la fenêtre comme une
 * personne le ferait, et exige qu'il ne reste aucun processus. Les réglages
 * vont dans un dossier jetable.
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";

if (process.platform !== "win32") throw new Error("Cet essai demande Windows.");

const POSTE = resolve(import.meta.dirname, "..");
const installe = join(process.env.LOCALAPPDATA, "Programs", "creadonjon-poste");
const dossier = mkdtempSync(join(tmpdir(), "poste-"));
const journal = () => (existsSync(join(dossier, "journal.log")) ? readFileSync(join(dossier, "journal.log"), "utf8") : "");

function exiger(vrai, quoi) {
  console.log(`${vrai ? "✓" : "✗"} ${quoi}`);
  if (!vrai) {
    console.log(`\nJournal :\n${journal()}`);
    process.exit(1);
  }
}

async function jusqua(condition, secondes) {
  for (const fin = Date.now() + secondes * 1000; Date.now() < fin; await attendre(200)) if (condition()) return true;
  return condition();
}

/** Les processus lancés depuis le dossier d'installation. */
function processus() {
  const commande = `@(Get-Process | Where-Object { $_.Path -like '${installe}*' }).Count`;
  return Number(execFileSync("powershell", ["-NoProfile", "-Command", commande], { encoding: "utf8" }).trim());
}

const installateur = readdirSync(join(POSTE, "sortie")).find((f) => /^CreaDonjon-Installation-.*\.exe$/.test(f));
execFileSync(join(POSTE, "sortie", installateur), ["/S"]);
const exe = join(installe, "CreaDonjon.exe");
exiger(await jusqua(() => existsSync(exe), 60), `installée dans ${installe}`);
// Cet essai porte sur la version construite : une adresse muette l'empêche de se remplacer par celle de GitHub, et essaie l'ouverture sans réponse.
writeFileSync(join(installe, "resources", "app-update.yml"), "provider: generic\nurl: http://127.0.0.1:49151\nupdaterCacheDirName: creadonjon-poste-updater\n");
exiger(existsSync(join(process.env.USERPROFILE, "Desktop", "CreaDonjon.lnk")), "l'icône est sur le Bureau");

// La clé d'avant l'installateur (ADR 0187) : elle doit passer sous la garde de Windows.
writeFileSync(join(dossier, "cle-machine"), "ab".repeat(32));
const systeme = `${process.env.SystemRoot}\\System32;${process.env.SystemRoot}`;
const environnement = Object.fromEntries(Object.entries(process.env).filter(([nom]) => nom.toUpperCase() !== "PATH"));
const env = { ...environnement, PATH: systeme, POSTE_DOSSIER: dossier };
const debut = Date.now();
const app = spawn(exe, [], { env, stdio: "ignore" });
exiger(await jusqua(() => /fenêtre ouverte|écran :/.test(journal()), 90) && journal().includes("fenêtre ouverte"), `l'app s'ouvre sans Git ni Node (${Date.now() - debut} ms)`);

const port = readFileSync(join(dossier, "port"), "utf8");
const connexion = await fetch(`http://127.0.0.1:${port}/`);
exiger(connexion.url.endsWith("/login") && connexion.status === 200, "le serveur mène à l'écran de connexion");
exiger(existsSync(join(dossier, "cle-machine.protegee")) && !existsSync(join(dossier, "cle-machine")), "la clé de la machine est confiée à Windows, plus de copie en clair");
const ecoute = execFileSync("netstat", ["-ano", "-p", "TCP"], { encoding: "utf8" }).split("\n").filter((l) => l.includes(`:${port} `) && /LISTENING/.test(l));
exiger(ecoute.length === 1 && ecoute[0].includes(`127.0.0.1:${port}`), "le serveur n'écoute que la machine");

exiger(await jusqua(() => /base (créée|ouverte) en|base de la machine :/.test(journal()), 60) && journal().includes("base créée"), "la base de la machine s'ouvre avec les pièces installées");
exiger(existsSync(join(dossier, "secret-de-la-base.protegee")) && !existsSync(join(dossier, "secret-de-la-base")), "son secret est confié à Windows");

// `sharp` sous Electron pour Windows : l'image d'un téléversement passe par lui.
const image = `const s=require(${JSON.stringify(join(installe, "resources/app/node_modules/sharp"))});s({create:{width:64,height:64,channels:3,background:"red"}}).webp().toBuffer().then(b=>console.log(b.subarray(8,12).toString()))`;
// L'Electron de développement ne se télécharge qu'à la demande ; l'exécutable livré refuse, lui, de servir de Node.
execFileSync(process.execPath, [join(POSTE, "node_modules/electron/install.js")], { stdio: "inherit" });
const sortieImage = execFileSync(join(POSTE, "node_modules/electron/dist/electron.exe"), ["-e", image], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, encoding: "utf8" });
exiger(sortieImage.trim() === "WEBP", "une image se convertit avec le `sharp` livré");

await jusqua(() => journal().includes("après une minute"), 70);
// Sans `/F` : la fermeture ordinaire d'une fenêtre, pas un arrêt forcé.
execFileSync("taskkill", ["/PID", String(app.pid)]);
exiger(await jusqua(() => processus() === 0, 5), "la fenêtre fermée, aucun processus de l'app après 5 s");
console.log(`\nJournal :\n${journal()}`);

// V5-72 — câble débranché : aucun nom ne se résout plus, sauf ceux de la machine. L'app s'ouvre sur elle.
const avant = journal().length;
const suite = () => journal().slice(avant);
const debranchee = spawn(exe, ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1 , EXCLUDE solo.localhost"], { env, stdio: "ignore" });
exiger(await jusqua(() => /fenêtre ouverte|écran :/.test(suite()), 120) && suite().includes("fenêtre ouverte sur la machine (sans-internet)"), "sans Internet, l'app s'ouvre sur les parties de la machine");
execFileSync("taskkill", ["/PID", String(debranchee.pid)]);
exiger(await jusqua(() => processus() === 0, 10), "et se ferme de même");
console.log(`\nJournal, débranchée :\n${suite()}`);
