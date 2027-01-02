/**
 * V5-71 — tirer le fichier des règles officielles (`npm run regles`), que
 * l'app installée donne à sa base : une base neuve, l'import du SRD et les
 * scripts qui le suivent (docs/LANCER-EN-LOCAL.md), puis une copie.
 * Une quinzaine de secondes ; rien ne sort de la machine.
 *
 *   node scripts/regles.mjs [dossier des pièces]
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import base from "../dist/base/base.js";
import regles from "../dist/noyau/regles.js";

const POSTE = resolve(import.meta.dirname, "..");
const DEPOT = resolve(process.env.DEPOT ?? join(POSTE, ".."));
const SORTIE = join(process.env.SORTIE ?? join(POSTE, "regles"), "regles-officielles.copie");
const SCRIPTS = [["ingest-srd"], ["write-encounter-budget-2024", "--write"], ["write-commerce-2024", "--write"], ["write-lifestyle-expenses-2024", "--write"], ["traductions-officielles", "poser"]];

const dossier = mkdtempSync(join(tmpdir(), "regles-"));
const b = await base.ouvrirLaBase({ pieces: { dossier: resolve(process.argv[2] ?? join(POSTE, "pieces")) }, dossier: join(dossier, "base"), migrations: join(DEPOT, "supabase/migrations"), regles: null, secret: randomBytes(32).toString("hex"), noter: console.log });
try {
  // Un environnement neuf : les adresses de la base en ligne, s'il y en a, n'y entrent pas.
  const garder = ["PATH", "Path", "HOME", "USERPROFILE", "SystemRoot", "ComSpec", "TEMP", "TMP", "TMPDIR"];
  const env = { ...Object.fromEntries(garder.flatMap((n) => (process.env[n] ? [[n, process.env[n]]] : []))), NEXT_PUBLIC_SUPABASE_URL: b.url, NEXT_PUBLIC_SUPABASE_ANON_KEY: b.cles.anon, SUPABASE_SERVICE_ROLE_KEY: b.cles.service };
  // Pas d'appel bloquant : l'aiguilleur vit dans ce processus-ci, et il doit répondre aux scripts.
  for (const [script, ...args] of SCRIPTS) {
    const code = await new Promise((rendre, refuser) => {
      const fils = spawn(process.execPath, [join(DEPOT, "node_modules/tsx/dist/cli.mjs"), join(DEPOT, "scripts", `${script}.ts`), ...args], { cwd: DEPOT, env, stdio: ["ignore", "ignore", "inherit"] });
      fils.once("error", refuser);
      fils.once("close", rendre);
    });
    if (code !== 0) throw new Error(`${script} a échoué (code ${code}).`);
  }
  const copie = regles.propre(await b.sql(regles.SQL_POUR_TIRER_LES_REGLES));
  mkdirSync(join(SORTIE, ".."), { recursive: true });
  writeFileSync(SORTIE, copie);
  console.log(`${copie.split("\n").length - 1} lignes, ${(statSync(SORTIE).size / 1e6).toFixed(1)} Mo, empreinte ${regles.empreinteDesRegles(copie).slice(0, 12)}`);
} finally {
  await b.fermer();
  rmSync(dossier, { recursive: true, force: true });
}
