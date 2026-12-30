/**
 * ADR 0197 — dit à l'action « Installateur » s'il faut publier, et sous quel
 * numéro : `node poste/scripts/choisir-version.mjs`. Écrit `version=` dans la
 * sortie de l'étape ; vide, il n'y a rien à publier.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
// Node 22 lit ce fichier TypeScript tel quel : il ne porte que des types à effacer.
import { changeLApp, dernierePubliee, versionSuivante } from "../src/noyau/version.ts";

const POSTE = resolve(import.meta.dirname, "..");
const git = (...args) => execFileSync("git", args, { cwd: resolve(POSTE, ".."), encoding: "utf8", maxBuffer: 64e6 }).split("\0").filter(Boolean);

const derniere = dernierePubliee(git("tag", "--list", "v*", "--format=%(refname:strip=2)%00").map((t) => t.trim()));
// `--no-renames` : un fichier déplacé hors de l'app compte aussi comme un retrait.
const nouveau = derniere === null || changeLApp(git("diff", "--name-only", "--no-renames", "-z", `${derniere}..HEAD`));
const version = nouveau ? versionSuivante(derniere, JSON.parse(readFileSync(join(POSTE, "package.json"), "utf8")).version) : "";

console.log(version ? `À publier : ${version} (dernière : ${derniere ?? "aucune"}).` : `Rien de nouveau dans l'app depuis ${derniere}.`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);
