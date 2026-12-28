import { app, dialog, type BrowserWindow } from "electron";
import { autoUpdater } from "electron-updater";
import { DELAI_DE_REPONSE_MS, ECHEC, installer, proposer, type Question } from "../noyau/miseAJour";
import { noter, noterErreur } from "./journal";

/**
 * V4-6 (ADR 0189) — l'app installée demande à GitHub s'il existe une version
 * plus récente, la propose, la télécharge et l'installe. Toujours après
 * l'ouverture du jeu, jamais avant : sans Internet, ou si GitHub se tait, rien
 * ne se voit et rien n'attend.
 *
 * `electron-updater` compare la somme SHA-512 du fichier reçu à celle publiée
 * avec la version ; un fichier abîmé est refusé.
 */
async function demander(fenetre: BrowserWindow, q: Question): Promise<boolean> {
  const { response } = await dialog.showMessageBox(fenetre, { type: "info", title: "CreaDonjon", message: q.titre, detail: q.phrase, buttons: [q.oui, q.non], defaultId: 0, cancelId: 1, noLink: true });
  return response === 0;
}

export async function chercherUneMiseAJour(fenetre: BrowserWindow, avantDInstaller: () => Promise<void>): Promise<void> {
  // Une fenêtre lancée depuis le dépôt n'a rien à remplacer.
  if (!app.isPackaged || process.platform !== "win32") return;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.disableWebInstaller = true;
  autoUpdater.logger = null;
  // Chaque appel ci-dessous rend aussi son erreur : cet écouteur évite seulement qu'elle n'arrête l'app.
  autoUpdater.on("error", (erreur) => noterErreur("mise à jour", erreur));

  let version: string;
  let octets: number | undefined;
  try {
    const trouvee = await Promise.race([
      autoUpdater.checkForUpdates(),
      new Promise<null>((rendre) => setTimeout(() => rendre(null), DELAI_DE_REPONSE_MS)),
    ]);
    if (!trouvee) return noter("mise à jour : pas de réponse à temps, on verra au prochain démarrage");
    if (!trouvee.isUpdateAvailable) return noter("mise à jour : version à jour");
    version = trouvee.updateInfo.version;
    octets = trouvee.updateInfo.files[0]?.size;
  } catch {
    // catch-attendu : hors ligne, ou aucune version publiée. Déjà au journal ; la personne n'a rien à faire.
    return;
  }

  if (fenetre.isDestroyed() || !(await demander(fenetre, proposer(version, octets)))) return;
  try {
    autoUpdater.on("download-progress", ({ percent }) => {
      if (!fenetre.isDestroyed()) fenetre.setProgressBar(percent / 100);
    });
    await autoUpdater.downloadUpdate();
    noter(`mise à jour : version ${version} téléchargée et vérifiée`);
  } catch {
    // Déjà au journal par l'écouteur d'erreur.
    if (!fenetre.isDestroyed()) {
      await dialog.showMessageBox(fenetre, { type: "warning", title: "CreaDonjon", message: ECHEC.titre, detail: ECHEC.phrase, buttons: [ECHEC.oui], noLink: true });
    }
    return;
  } finally {
    if (!fenetre.isDestroyed()) fenetre.setProgressBar(-1);
  }
  if (fenetre.isDestroyed() || !(await demander(fenetre, installer(version)))) return;
  // Le serveur tient ses propres fichiers ouverts : il s'arrête avant que l'installateur les remplace.
  await avantDInstaller();
  autoUpdater.quitAndInstall(true, true);
}
