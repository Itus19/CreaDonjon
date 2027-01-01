import { cp, mkdir, readdir, readFile, rename, rm, stat, statfs } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { comparer, sqlDesMigrations, SQL_DU_REGISTRE } from "../noyau/migrations";
import type { Postgres } from "./postgres";

/**
 * V5-70 (ADR 0237) — mettre la base de la machine au niveau de cette version
 * de l'app, avant que quoi que ce soit ne la lise.
 *
 * La copie se fait base arrêtée, fichier par fichier : c'est la seule forme
 * qui revient à l'identique sans rien rejouer. Si une migration échoue, la
 * copie reprend la place, et l'erreur remonte : la base n'est pas ouverte.
 */
const COPIES_GARDEES = 2;

export class BasePlusRecente extends Error {
  constructor(inconnues: readonly string[]) {
    super(`La base vient d'une version plus récente de l'app (${inconnues.slice(0, 3).join(", ")}).`);
  }
}

type Contexte = { readonly postgres: Postgres; readonly dossier: string; readonly livrees: string; readonly neuve: boolean; readonly noter: (texte: string) => void; readonly avant: () => void };

/** Attend une base démarrée, la rend démarrée. */
export async function mettreAuNiveau({ postgres, dossier, livrees, neuve, noter, avant }: Contexte): Promise<void> {
  const noms = (await readdir(livrees)).filter((f) => f.endsWith(".sql"));
  await postgres.sql(SQL_DU_REGISTRE);
  const posees = (await postgres.sql("select nom from poste.migrations")).split("\n").filter(Boolean).map((l) => l.trim());
  const ecart = comparer(noms, posees);
  if (ecart.etat === "a-jour") return;
  if (ecart.etat === "base-plus-recente") throw new BasePlusRecente(ecart.inconnues);

  avant();
  const debut = Date.now();
  const sql = sqlDesMigrations(await Promise.all(ecart.manquantes.map(async (nom) => ({ nom, sql: await readFile(join(livrees, nom), "utf8") }))));
  let copie: string | null = null;
  if (!neuve) {
    await postgres.arreter();
    copie = await copier(postgres.donnees, join(dossier, "copies"));
    noter(`copie de la base faite en ${Date.now() - debut} ms`);
    await postgres.demarrer();
  }
  try {
    await postgres.sql(sql, { enUnBloc: false });
  } catch (erreur) {
    await postgres.arreter();
    if (copie) await remettre(copie, postgres.donnees);
    // Une base neuve à moitié montée ne contient rien à garder : elle recommencera de zéro.
    else await ecarter(postgres.donnees);
    noter(copie ? "une migration a échoué, la base d'avant est remise" : "une migration a échoué sur une base neuve, elle est effacée");
    throw erreur;
  }
  noter(`${ecart.manquantes.length} migrations passées en ${Date.now() - debut} ms`);
}

async function poids(dossier: string): Promise<number> {
  const fichiers = (await readdir(dossier, { recursive: true, withFileTypes: true })).filter((e) => e.isFile());
  return (await Promise.all(fichiers.map(async (e) => (await stat(join(e.parentPath, e.name))).size))).reduce((a, b) => a + b, 0);
}

async function copier(donnees: string, copies: string): Promise<string> {
  await mkdir(copies, { recursive: true });
  const besoin = (await poids(donnees)) * 2;
  const disque = await statfs(copies);
  if (disque.bavail * disque.bsize < besoin) throw new Error(`Il faut ${Math.ceil(besoin / 1e6)} Mo libres sur le disque pour mettre la base à jour sans risque.`);
  const copie = join(copies, new Date().toISOString().replace(/[:.]/g, "-"));
  // Sous un nom provisoire : une copie coupée au milieu ne passe jamais pour une bonne.
  await rm(`${copie}.incomplete`, { recursive: true, force: true });
  await cp(donnees, `${copie}.incomplete`, { recursive: true, preserveTimestamps: true });
  await rename(`${copie}.incomplete`, copie);
  const anciennes = (await readdir(copies)).sort().reverse();
  const gardees = new Set(anciennes.filter((nom) => !nom.endsWith(".incomplete")).slice(0, COPIES_GARDEES));
  for (const nom of anciennes) if (!gardees.has(nom)) await rm(join(copies, nom), { recursive: true, force: true });
  return copie;
}

/** La copie reste dans son dossier : on en remet un double, pour pouvoir recommencer. */
async function remettre(copie: string, donnees: string): Promise<void> {
  const enAttente = `${donnees}-remises`;
  await rm(enAttente, { recursive: true, force: true });
  await cp(copie, enAttente, { recursive: true, preserveTimestamps: true });
  await ecarter(donnees);
  await rename(enAttente, donnees);
}

/** Renommée avant d'être effacée : une base à moitié effacée ne se confond jamais avec une vraie. */
async function ecarter(donnees: string): Promise<void> {
  const ecartees = `${donnees}-ecartees`;
  await rm(ecartees, { recursive: true, force: true });
  await rename(donnees, ecartees);
  await rm(ecartees, { recursive: true, force: true });
}

/** À appeler avant d'ouvrir : si `remettre` a été coupé, la base attend entière à côté de sa place. */
export async function finirLaRemise(donnees: string): Promise<void> {
  const enAttente = `${donnees}-remises`;
  if (!existsSync(donnees) && existsSync(enAttente)) await rename(enAttente, donnees);
  await rm(enAttente, { recursive: true, force: true });
  await rm(`${donnees}-ecartees`, { recursive: true, force: true });
}
