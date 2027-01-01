/**
 * V5-66 (ADR 0232) — les pièces de la base de la machine (`npm run pieces` dans
 * `poste/`, sous Windows) : Postgres réduit à ce que l'app emploie, l'extension
 * `vector` compilée contre lui, et PostgREST. Résultat dans `poste/pieces`,
 * gardé tant que `pieces.json` et ce fichier ne changent pas.
 *
 * Chaque téléchargement est comparé à l'empreinte écrite dans `pieces.json` :
 * un fichier différent arrête tout.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

if (process.platform !== "win32") throw new Error("Les pièces se construisent sous Windows : `vector` s'y compile.");

const POSTE = resolve(import.meta.dirname, "..");
const SORTIE = join(POSTE, "pieces");
const liste = readFileSync(join(POSTE, "pieces.json"), "utf8");
const { postgres, postgrest, pgvector } = JSON.parse(liste);
const EMPREINTE = createHash("sha256").update(liste).update(readFileSync(import.meta.filename)).digest("hex");
const temoin = join(SORTIE, "empreinte");

// Ce que l'app lance, et les bibliothèques que ces programmes demandent.
const PROGRAMMES = ["postgres.exe", "initdb.exe", "pg_ctl.exe", "psql.exe"];
const BIBLIOTHEQUES = ["icudt67.dll", "icuin67.dll", "icuuc67.dll", "libcrypto-3-x64.dll", "libiconv-2.dll", "libintl-9.dll", "liblz4.dll", "libpq.dll", "libssl-3-x64.dll", "libxml2.dll", "libzstd.dll", "zlib1.dll"];
// Les extensions de la règle 24, et ce que `initdb` charge lui-même.
const MODULES = ["plpgsql.dll", "dict_snowball.dll", "pgcrypto.dll", "pg_trgm.dll", "unaccent.dll"];
const EXTENSIONS = /^(plpgsql|pgcrypto|pg_trgm|unaccent)(--.*\.sql|\.control)$/;
// Le code C de Microsoft : absent d'un Windows neuf, sa licence permet de le joindre.
const DE_MICROSOFT = ["vcruntime140.dll", "vcruntime140_1.dll", "msvcp140.dll"];

async function telecharger({ adresse, sha256 }, vers) {
  const reponse = await fetch(adresse);
  if (!reponse.ok) throw new Error(`${adresse} : ${reponse.status}`);
  const contenu = Buffer.from(await reponse.arrayBuffer());
  const obtenu = createHash("sha256").update(contenu).digest("hex");
  if (obtenu !== sha256) throw new Error(`${adresse} : empreinte ${obtenu}, attendue ${sha256}. Rien n'est construit.`);
  writeFileSync(vers, contenu);
}

const copier = (de, vers, noms) => {
  mkdirSync(vers, { recursive: true });
  for (const nom of noms) cpSync(join(de, nom), join(vers, nom), { recursive: true });
};
const poids = (dossier) => readdirSync(dossier, { recursive: true, withFileTypes: true }).reduce((n, e) => n + (e.isFile() ? statSync(join(e.parentPath, e.name)).size : 0), 0);

if (existsSync(temoin) && readFileSync(temoin, "utf8") === EMPREINTE) {
  console.log("Les pièces sont à jour.");
} else {
  const provisoire = mkdtempSync(join(tmpdir(), "pieces-"));
  const tar = join(process.env.SystemRoot, "System32", "tar.exe");
  const extraire = (archive, ...quoi) => execFileSync(tar, ["-xf", archive, ...quoi], { cwd: provisoire, stdio: "inherit" });

  await Promise.all([telecharger(postgres, join(provisoire, "pg.zip")), telecharger(postgrest, join(provisoire, "rest.zip")), telecharger(pgvector, join(provisoire, "vector.tar.gz"))]);
  extraire("pg.zip", "pgsql/bin", "pgsql/lib", "pgsql/share", "pgsql/include", "pgsql/commandlinetools_3rd_party_licenses.txt");
  extraire("rest.zip");
  extraire("vector.tar.gz");

  const visualStudio = execFileSync(join(process.env["ProgramFiles(x86)"], "Microsoft Visual Studio/Installer/vswhere.exe"), ["-latest", "-products", "*", "-property", "installationPath"], { encoding: "utf8" }).trim();
  const pg = join(provisoire, "pgsql");
  const vector = join(provisoire, `pgvector-${pgvector.version}`);
  const recette = join(provisoire, "compiler.cmd");
  writeFileSync(recette, `@echo off\r\ncall "${visualStudio}\\VC\\Auxiliary\\Build\\vcvars64.bat" || exit /b 1\r\nset "PGROOT=${pg}"\r\ncd /d "${vector}"\r\nnmake /NOLOGO /F Makefile.win\r\n`);
  execFileSync(process.env.ComSpec, ["/d", "/c", recette], { stdio: "inherit" });

  rmSync(SORTIE, { recursive: true, force: true });
  copier(join(pg, "bin"), join(SORTIE, "bin"), [...PROGRAMMES, ...BIBLIOTHEQUES]);
  copier(provisoire, join(SORTIE, "bin"), ["postgrest.exe"]);
  copier(join(pg, "lib"), join(SORTIE, "lib"), MODULES);
  copier(vector, join(SORTIE, "lib"), ["vector.dll"]);
  // Les messages traduits (25 Mo) restent dehors : personne ne lit ceux de la base.
  copier(join(pg, "share"), join(SORTIE, "share"), readdirSync(join(pg, "share")).filter((n) => !["locale", "doc", "extension"].includes(n)));
  const extensions = join(pg, "share", "extension");
  copier(extensions, join(SORTIE, "share", "extension"), readdirSync(extensions).filter((n) => EXTENSIONS.test(n)));
  copier(vector, join(SORTIE, "share", "extension"), ["vector.control"]);
  copier(join(vector, "sql"), join(SORTIE, "share", "extension"), [`vector--${pgvector.version}.sql`]);

  const redistribuables = join(visualStudio, "VC", "Redist", "MSVC");
  const deMicrosoft = readdirSync(redistribuables).filter((v) => /^\d+\.\d/.test(v)).sort().reverse()
    .flatMap((v) => readdirSync(join(redistribuables, v, "x64")).filter((n) => /^Microsoft\.VC\d+\.CRT$/.test(n)).map((n) => join(redistribuables, v, "x64", n)))[0];
  if (!deMicrosoft) throw new Error("Les bibliothèques C de Microsoft manquent à cette machine.");
  copier(deMicrosoft, join(SORTIE, "bin"), DE_MICROSOFT);

  const licences = join(SORTIE, "licences");
  cpSync(join(POSTE, "licences-des-pieces"), licences, { recursive: true });
  cpSync(join(pg, "commandlinetools_3rd_party_licenses.txt"), join(licences, "bibliotheques-de-PostgreSQL.txt"));
  // En dernier : des pièces à moitié posées ne passent pas pour finies.
  writeFileSync(temoin, EMPREINTE);
  rmSync(provisoire, { recursive: true, force: true });
  console.log(`Pièces prêtes : Postgres ${postgres.version}, vector ${pgvector.version}, PostgREST ${postgrest.version} (${Math.round(poids(SORTIE) / 1e6)} Mo).`);
}
