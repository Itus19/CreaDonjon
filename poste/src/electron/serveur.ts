import { createServer } from "node:net";
import { join } from "node:path";
import { utilityProcess, type UtilityProcess } from "electron";
import { attendreLeServeur } from "../noyau/patience";
import { noter } from "./journal";

/**
 * Le serveur de l'app, dans un processus fils d'Electron (`utilityProcess`,
 * qui embarque Node). Il meurt avec la fenêtre : si le processus principal
 * tombe, le système ferme aussi son fils.
 */
export type Serveur = { readonly origine: string; arreter(): Promise<void>; readonly arrete: Promise<number> };

function essayerPort(port: number): Promise<number | null> {
  return new Promise((rendre) => {
    const essai = createServer();
    // catch-attendu : un port pris n'est pas une panne, on en essaie un autre.
    essai.once("error", () => rendre(null));
    essai.listen({ port, host: "127.0.0.1", exclusive: true }, () => {
      const adresse = essai.address();
      const obtenu = typeof adresse === "object" && adresse ? adresse.port : null;
      essai.close(() => rendre(obtenu));
    });
  });
}

/**
 * Le même port que la dernière fois quand il est libre, sinon un que le
 * système choisit. Garder le port compte : le navigateur range les préférences
 * d'écran (thème, volets) par adresse, port compris.
 */
export async function choisirPort(prefere: number | null, pris?: number): Promise<number> {
  let port = prefere && prefere !== pris ? await essayerPort(prefere) : null;
  // `pris` : promis à l'autre service de l'app, qui ne l'occupe pas encore.
  for (let essai = 0; essai < 5 && (!port || port === pris); essai++) port = await essayerPort(0);
  if (!port || port === pris) throw new Error("Aucun port libre sur cet ordinateur.");
  return port;
}

export async function demarrerServeur(dossierDeLApp: string, port: number, env: Record<string, string>, auRetard: () => void): Promise<Serveur> {
  const origine = `http://127.0.0.1:${port}`;
  const fils: UtilityProcess = utilityProcess.fork(join(__dirname, "depart.js"), [dossierDeLApp], {
    env,
    cwd: dossierDeLApp,
    stdio: "pipe",
    serviceName: "CreaDonjon, serveur",
  });
  let pret = false;
  for (const flux of [fils.stdout, fils.stderr]) {
    flux?.on("data", (morceau: Buffer) => {
      if (!pret) noter(`serveur : ${morceau.toString("utf8")}`);
    });
  }
  let enVie = true;
  const arrete = new Promise<number>((rendre) =>
    fils.once("exit", (code) => {
      enVie = false;
      rendre(code);
    }),
  );

  const arreter = async () => {
    if (enVie) fils.kill();
    await Promise.race([arrete, new Promise((r) => setTimeout(r, 3000))]);
  };

  const issue = await attendreLeServeur({
    demander: async (delaiMs) => {
      const reponse = await fetch(`${origine}/login`, { redirect: "manual", signal: AbortSignal.timeout(delaiMs) });
      await reponse.body?.cancel();
      return reponse.status;
    },
    enVie: () => enVie,
    noter,
    auRetard,
  });
  if (issue === "prete") {
    pret = true;
    return { origine, arreter, arrete };
  }
  await arreter();
  throw new Error(issue === "arrete" ? `Le serveur s'est arrêté (code ${await arrete}).` : "Le serveur n'a pas répondu en cinq minutes.");
}
