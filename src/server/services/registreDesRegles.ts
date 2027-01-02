import "server-only";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { zRegistre, type Registre } from "@/src/core/rules/copieDesRegles";

/**
 * V5-73 — ce que la machine sait de la dernière copie des règles, par compte :
 * des empreintes, aucun texte de règle. Perdu, il ne coûte qu'une copie
 * entière ; il vit donc dans un fichier à côté des réglages, pas dans la base.
 */
const NOM = "copie-des-regles.json";
const zFichier = z.record(z.string(), zRegistre);

function chemin(): string {
  const dossier = process.env.POSTE_DOSSIER;
  if (!dossier) throw new Error("Le dossier de l'app installée est inconnu.");
  return join(dossier, NOM);
}

async function lire(): Promise<z.infer<typeof zFichier>> {
  try {
    return zFichier.parse(JSON.parse(await readFile(chemin(), "utf8")));
  } catch (erreur) {
    // Absent à la première copie ; abîmé, on recopie tout plutôt que d'arrêter là.
    if (!(erreur instanceof Error && "code" in erreur && erreur.code === "ENOENT")) console.error("Registre des règles illisible : tout sera recopié", erreur);
    return {};
  }
}

export const lireLeRegistre = async (userId: string): Promise<Registre> => (await lire())[userId] ?? {};

export async function ecrireLeRegistre(userId: string, registre: Registre): Promise<void> {
  const tout = { ...(await lire()), [userId]: registre };
  await writeFile(`${chemin()}.tmp`, JSON.stringify(tout), { mode: 0o600 });
  await rename(`${chemin()}.tmp`, chemin());
}
