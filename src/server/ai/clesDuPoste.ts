import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { chiffrerSecret, CLE_VALIDE, dechiffrerSecret } from "./secrets";

/**
 * V4-4 (ADR 0187, choix de l'auteur du 27 décembre 2026) — sur un poste, les
 * clés d'API des fournisseurs d'IA vivent sur la machine, jamais dans la base :
 *
 * - `cle-machine` : 32 octets tirés au premier besoin, propres à cet ordinateur.
 *   L'app installée la confie à Windows et la passe par `POSTE_CLE_MACHINE`
 *   (V4-5, ADR 0188) : le fichier en clair n'existe alors plus ;
 * - `cles-ia.json` : par identifiant de fournisseur, sa clé chiffrée
 *   (AES-256-GCM, `secrets.ts`).
 *
 * Les deux sont lisibles du seul compte qui lance l'app (droits 600 ; sous
 * Windows, ceux du dossier de la personne). Ce que ça protège : une copie de
 * `cles-ia.json` seule, une sauvegarde de la base. Pas une personne qui ouvre
 * cette session de l'ordinateur.
 *
 * Coût : une lecture de fichier par appel d'IA, aucune requête.
 */
const zCles = z.record(z.string(), z.string());

function dossier(): string {
  if (process.env.POSTE_DOSSIER) return process.env.POSTE_DOSSIER;
  return process.env.APPDATA ? join(process.env.APPDATA, "CreaDonjon") : join(homedir(), ".config", "creadonjon");
}

function absent(erreur: unknown): boolean {
  return erreur instanceof Error && "code" in erreur && erreur.code === "ENOENT";
}

async function lireFichier(nom: string): Promise<string | null> {
  try {
    return await readFile(join(dossier(), nom), "utf8");
  } catch (erreur) {
    if (absent(erreur)) return null;
    throw erreur;
  }
}

async function cleMachine(): Promise<Buffer | null> {
  const hex = process.env.POSTE_CLE_MACHINE || (await lireFichier("cle-machine"))?.trim();
  if (hex === undefined) return null;
  if (!CLE_VALIDE.test(hex)) throw new Error("La clé « cle-machine » du poste est abîmée.");
  return Buffer.from(hex, "hex");
}

async function cleMachineOuNeuve(): Promise<Buffer> {
  const existante = await cleMachine();
  if (existante) return existante;
  const neuve = randomBytes(32);
  await mkdir(dossier(), { recursive: true, mode: 0o700 });
  // `wx` : jamais par-dessus une clé existante, qui rendrait illisible tout ce qu'elle a chiffré.
  await writeFile(join(dossier(), "cle-machine"), neuve.toString("hex"), { mode: 0o600, flag: "wx" });
  return neuve;
}

async function lireCles(): Promise<Record<string, string>> {
  const texte = await lireFichier("cles-ia.json");
  return texte === null ? {} : zCles.parse(JSON.parse(texte));
}

/** Les écritures se suivent : deux enregistrements en même temps ne se perdent pas l'un l'autre. */
let file: Promise<unknown> = Promise.resolve();

function modifier(changer: (cles: Record<string, string>) => Promise<Record<string, string>>): Promise<void> {
  const suite = file.then(async () => {
    const cles = await changer(await lireCles());
    await mkdir(dossier(), { recursive: true, mode: 0o700 });
    // Écrit à côté puis renommé : une coupure ne laisse pas un fichier à moitié écrit.
    const provisoire = join(dossier(), "cles-ia.json.tmp");
    await writeFile(provisoire, JSON.stringify(cles), { mode: 0o600 });
    await rename(provisoire, join(dossier(), "cles-ia.json"));
  });
  // catch-attendu : l'échec revient à l'appelant par `suite` ; la file, elle, continue pour les suivants.
  file = suite.catch(() => undefined);
  return suite;
}

export async function rangerCleDuPoste(fournisseurId: string, cle: string): Promise<void> {
  await modifier(async (cles) => ({ ...cles, [fournisseurId]: chiffrerSecret(cle, await cleMachineOuNeuve()) }));
}

export async function retirerCleDuPoste(fournisseurId: string): Promise<void> {
  if (!(await fournisseursAvecCleDuPoste()).has(fournisseurId)) return;
  await modifier(async (cles) => Object.fromEntries(Object.entries(cles).filter(([id]) => id !== fournisseurId)));
}

export async function fournisseursAvecCleDuPoste(): Promise<ReadonlySet<string>> {
  return new Set(Object.keys(await lireCles()));
}

/** `illisible` : rangée, mais la clé de la machine a changé ou un fichier est abîmé. L'appel d'IA se comporte alors comme sans fournisseur. */
export async function lireCleDuPoste(fournisseurId: string): Promise<{ etat: "lue"; cle: string } | { etat: "absente" } | { etat: "illisible" }> {
  try {
    const cles = await lireCles();
    if (!Object.hasOwn(cles, fournisseurId)) return { etat: "absente" };
    const machine = await cleMachine();
    const cle = machine && dechiffrerSecret(cles[fournisseurId]!, machine);
    return cle ? { etat: "lue", cle } : { etat: "illisible" };
  } catch (erreur) {
    // Jamais le contenu : seulement la sorte de panne.
    console.error("Clés d'IA du poste illisibles", erreur instanceof Error ? erreur.name : typeof erreur);
    return { etat: "illisible" };
  }
}
