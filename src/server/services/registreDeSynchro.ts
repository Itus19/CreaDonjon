import "server-only";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { Cote } from "@/lib/poste/cote";
import type { GameSave } from "@/src/core/saves/gameSave";
import { aEffacer, type EntreeDeSynchro, type RegistreDeSynchro } from "@/src/core/saves/synchro";

/**
 * V5-5 (ADR 0241) — ce que la machine retient des échanges avec la table, dans
 * le dossier de l'app installée : les deux têtes vues par partie, et les trois
 * dernières versions qu'une autre a remplacées, d'un côté ou de l'autre.
 */
const zVersion = z.object({ tour: z.number(), date: z.string().nullable() });
const zEntree: z.ZodType<EntreeDeSynchro> = z.object({
  table: z.string().nullable(),
  machine: z.string().nullable(),
  etat: z.enum(["a_jour", "images", "divergente", "refusee"]),
  sens: z.enum(["descendre", "monter"]),
  divergence: z.object({ table: zVersion, machine: zVersion }).optional(),
});
const zFichier = z.record(z.string(), z.record(z.string(), zEntree));
/** Un nom de version, tel qu'écrit plus bas : rien d'autre ne mène à un fichier. */
export const zNomDeVersion = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z_(table|machine)_\d+$/);

function dossier(...chemin: string[]): string {
  const racine = process.env.POSTE_DOSSIER;
  if (!racine) throw new Error("Le dossier de l'app installée est inconnu.");
  return join(racine, ...chemin);
}
const absent = (erreur: unknown) => erreur instanceof Error && "code" in erreur && erreur.code === "ENOENT";

async function lire(): Promise<z.infer<typeof zFichier>> {
  try {
    return zFichier.parse(JSON.parse(await readFile(dossier("synchro-des-parties.json"), "utf8")));
  } catch (erreur) {
    // Perdu, il ne coûte qu'une comparaison de plus : les journaux disent toujours laquelle est la plus récente.
    if (!absent(erreur)) console.error("Registre des échanges illisible : il repart de zéro", erreur);
    return {};
  }
}

export const lireLaSynchro = async (userId: string): Promise<RegistreDeSynchro> => (await lire())[userId] ?? {};

export async function noterLEchange(userId: string, partie: string, entree: EntreeDeSynchro): Promise<void> {
  const tout = await lire();
  const fichier = dossier("synchro-des-parties.json");
  await writeFile(`${fichier}.tmp`, JSON.stringify({ ...tout, [userId]: { ...tout[userId], [partie]: entree } }), { mode: 0o600 });
  await rename(`${fichier}.tmp`, fichier);
}

const dossierDe = (userId: string, partie: string) => dossier("versions-remplacees", z.uuid().parse(userId), z.uuid().parse(partie));

/** Écrite avant le remplacement : si elle ne peut pas l'être, rien n'est remplacé. */
export async function garderLaVersion(userId: string, cote: Cote, save: GameSave): Promise<void> {
  const ou = dossierDe(userId, save.header.gameId);
  await mkdir(ou, { recursive: true });
  const nom = `${new Date().toISOString().replace(/[:.]/g, "-")}_${cote}_${save.header.turn}`;
  await writeFile(join(ou, `${nom}.json`), JSON.stringify(save), { mode: 0o600 });
  for (const ancien of aEffacer(await listerLesVersions(userId, save.header.gameId))) await rm(join(ou, `${ancien}.json`));
}

/** De la plus récente à la plus ancienne. */
export async function listerLesVersions(userId: string, partie: string): Promise<string[]> {
  try {
    return (await readdir(dossierDe(userId, partie)))
      .map((f) => f.replace(/\.json$/, ""))
      .filter((nom) => zNomDeVersion.safeParse(nom).success)
      .sort()
      .reverse();
  } catch (erreur) {
    if (absent(erreur)) return [];
    throw erreur;
  }
}

export const lireUneVersion = async (userId: string, partie: string, nom: string): Promise<unknown> =>
  JSON.parse(await readFile(join(dossierDe(userId, partie), `${zNomDeVersion.parse(nom)}.json`), "utf8"));
