import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { app, screen, type BrowserWindow } from "electron";
import { noter, noterErreur } from "./journal";

/**
 * ADR 0220 — l'écran-titre reste visible pendant que l'installateur remplace
 * l'app. L'app doit alors être fermée : `poste/aide/EcranInstallation.cs`
 * prend sa place à l'écran, avec la dernière image de l'écran de démarrage.
 *
 * Il tourne depuis son propre dossier, jamais depuis celui de l'app : Windows
 * refuserait de remplacer un dossier dont un programme est ouvert. Pas `TEMP` :
 * l'app rouverte par l'installateur peut en recevoir un autre, et ne
 * retrouverait pas le témoin à effacer (vu à l'essai Windows).
 */
const dossier = () => join(process.env.LOCALAPPDATA ?? app.getPath("temp"), "antre-nous-installation");
const temoin = () => join(dossier(), "en-cours");
const ATTENTE_MS = 8000;

/** Montre l'écran. Une panne ici n'empêche pas l'installation : elle se fait seulement sans rien à l'écran. */
export async function garderLEcran(fenetre: BrowserWindow): Promise<void> {
  try {
    const source = join(process.resourcesPath, "ecran-installation.exe");
    if (fenetre.isDestroyed() || !existsSync(source)) return;
    const barre = (await fenetre.webContents.executeJavaScript("figer()")) as { x: number; y: number; largeur: number; hauteur: number; ecran: number };
    const image = (await fenetre.webContents.capturePage()).toPNG();
    // La place de la page à l'écran, en pixels de l'écran : ceux de la capture.
    const place = screen.dipToScreenRect(fenetre, fenetre.getContentBounds());
    const echelle = place.width / barre.ecran;

    mkdirSync(dossier(), { recursive: true });
    rmSync(temoin(), { force: true });
    const programme = join(dossier(), "ecran-installation.exe");
    copyFileSync(source, programme);
    writeFileSync(join(dossier(), "ecran.png"), image);
    const nombres = [place.x, place.y, place.width, place.height, ...[barre.x, barre.y, barre.largeur, barre.hauteur].map((v) => v * echelle)].map((v) => String(Math.round(v)));
    const fils = spawn(programme, [join(dossier(), "ecran.png"), temoin(), process.execPath, ...nombres], { cwd: dossier(), detached: true, stdio: "ignore" });
    fils.on("error", (erreur) => noterErreur("écran d'installation", erreur));
    fils.unref();

    const debut = Date.now();
    while (!existsSync(temoin()) && Date.now() - debut < ATTENTE_MS) await new Promise((r) => setTimeout(r, 50));
    noter(existsSync(temoin()) ? "écran d'installation montré" : "l'écran d'installation tarde, on installe sans l'attendre");
  } catch (erreur) {
    noterErreur("écran d'installation", erreur);
  }
}

/** L'app est rouverte et montre son propre écran : l'autre se ferme. */
export function lacherLEcran(): void {
  if (!existsSync(temoin())) return;
  rmSync(temoin(), { force: true });
  noter("écran d'installation refermé");
}
