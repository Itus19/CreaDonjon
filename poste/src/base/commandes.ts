import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { delimiter, join } from "node:path";

/** Où sont les pièces de la base : `poste/pieces` avant l'installation, `resources/base` après. */
export type Pieces = { readonly dossier: string };

const WINDOWS = process.platform === "win32";

export const programme = (pieces: Pieces, nom: string) => join(pieces.dossier, "bin", WINDOWS ? `${nom}.exe` : nom);

/** `NODE_ENV` : Next l'exige dans le type d'un environnement ; les pièces l'ignorent. */
export type Environnement = Record<string, string> & { readonly NODE_ENV: "production" };

/** L'environnement d'une pièce : ce que le système exige, rien de ce qui traîne sur la machine. */
export function environnement(pieces: Pieces, ajouts: Readonly<Record<string, string>> = {}): Environnement {
  const garder = ["SystemRoot", "SystemDrive", "windir", "TEMP", "TMP", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "HOME"];
  const systeme = Object.fromEntries(garder.flatMap((nom) => (process.env[nom] ? [[nom, process.env[nom]!]] : [])));
  const chemins = [join(pieces.dossier, "bin"), ...(WINDOWS ? [join(process.env.SystemRoot ?? "C:\\Windows", "System32")] : ["/usr/bin", "/bin"])];
  return { ...systeme, PATH: chemins.join(delimiter), ...ajouts, NODE_ENV: "production" };
}

/** Lance une commande courte et rend son code. `entree` passe par l'entrée standard. */
export function executer(fichier: string, args: readonly string[], options: { env: Environnement; entree?: string; muette?: boolean }): Promise<{ code: number; erreurs: string; sortie: string }> {
  return new Promise((rendre, refuser) => {
    // `pg_ctl` laisse à Postgres les canaux qu'il reçoit : les écouter attendrait la fin de la base.
    const fils = spawn(fichier, args, { env: options.env, windowsHide: true, stdio: options.muette ? "ignore" : "pipe" });
    const sortie: Buffer[] = [];
    const erreurs: Buffer[] = [];
    fils.stdout?.on("data", (m: Buffer) => sortie.push(m));
    fils.stderr?.on("data", (m: Buffer) => erreurs.push(m));
    fils.once("error", refuser);
    fils.once("close", (code) => rendre({ code: code ?? -1, sortie: Buffer.concat(sortie).toString("utf8"), erreurs: Buffer.concat(erreurs).toString("utf8") }));
    fils.stdin?.end(options.entree ?? "");
  });
}

export async function exigerReussite(quoi: string, issue: Promise<{ code: number; erreurs: string; sortie: string }>): Promise<string> {
  const { code, erreurs, sortie } = await issue;
  if (code !== 0) throw new Error(`${quoi} a échoué (code ${code}) : ${erreurs.trim().slice(0, 800)}`);
  return sortie;
}

export function portLibre(): Promise<number> {
  return new Promise((rendre, refuser) => {
    const essai = createServer();
    essai.once("error", refuser);
    essai.listen({ port: 0, host: "127.0.0.1", exclusive: true }, () => {
      const adresse = essai.address();
      essai.close(() => (typeof adresse === "object" && adresse ? rendre(adresse.port) : refuser(new Error("Aucun port libre."))));
    });
  });
}

export const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
