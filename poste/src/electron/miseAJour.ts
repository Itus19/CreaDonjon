import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { app } from "electron";
import { autoUpdater } from "electron-updater";
import type { Ecran } from "../noyau/ecran";
import { DELAI_DE_REPONSE_MS, mettreAJour, type Issue } from "../noyau/miseAJour";
import { noter, noterErreur } from "./journal";

/** Le temps de lire « l'app se rouvre seule » avant que la fenêtre disparaisse. */
const LECTURE_MS = 3000;

/**
 * V4-6 (ADR 0189, ADR 0217) — branche la mise à jour sur `electron-updater`,
 * avant le démarrage du serveur : il n'y a donc aucun fichier de l'app ouvert
 * quand l'installateur les remplace.
 *
 * `electron-updater` compare la somme SHA-512 du fichier reçu à celle publiée
 * avec la version ; un fichier abîmé est refusé.
 */
export async function mettreAJourAvantDOuvrir(dossier: string, montrer: (ecran: Ecran) => Promise<void>, passer: Promise<void>): Promise<Issue> {
  // Une fenêtre lancée depuis le dépôt n'a rien à remplacer.
  if (!app.isPackaged || process.platform !== "win32") return { suite: "ouvrir" };
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.disableWebInstaller = true;
  autoUpdater.logger = null;
  // Chaque appel ci-dessous rend aussi son erreur : cet écouteur la garde au journal et évite qu'elle n'arrête l'app.
  autoUpdater.on("error", (erreur) => noterErreur("mise à jour", erreur));

  const fichierTentee = join(dossier, "mise-a-jour-tentee");
  return mettreAJour({
    chercher: async () => {
      try {
        const trouvee = await Promise.race([
          autoUpdater.checkForUpdates(),
          new Promise<null>((rendre) => setTimeout(() => rendre(null), DELAI_DE_REPONSE_MS)),
        ]);
        if (trouvee?.isUpdateAvailable) return trouvee.updateInfo.version;
        noter(trouvee ? "mise à jour : version à jour" : "mise à jour : pas de réponse à temps, on verra au prochain démarrage");
      } catch {
        // catch-attendu : hors ligne, ou aucune version publiée. Déjà au journal ; la personne n'a rien à faire.
      }
      return null;
    },
    telecharger: async (avancer) => {
      autoUpdater.on("download-progress", ({ percent, transferred, total }) => avancer({ pourcent: percent, recus: transferred, total }));
      await autoUpdater.downloadUpdate();
      noter("mise à jour : téléchargée et vérifiée");
    },
    installer: async () => {
      await new Promise((r) => setTimeout(r, LECTURE_MS));
      noter("mise à jour : installation");
      autoUpdater.quitAndInstall(true, true);
    },
    montrer,
    passer: passer.then(() => noter("mise à jour : la personne joue sans attendre")),
    tentee: existsSync(fichierTentee) ? readFileSync(fichierTentee, "utf8").trim() : null,
    retenir: (version) => writeFileSync(fichierTentee, version),
  });
}
