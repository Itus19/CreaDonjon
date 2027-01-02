import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { app, BrowserWindow, net, shell } from "electron";
import { accesALaBase, dossierDeLaBase, lesPiecesSontLa, ouvrirLaBase, ramasser, type Base } from "../base/base";
import { MESSAGES, verifierLaBase, type Panne } from "../noyau/diagnostic";
import { BASE_DU_POSTE, CONNEXION, DEMARRAGE, OUVERTURE, RETARD, type Ecran } from "../noyau/ecran";
import { origineDeLaMachine } from "../noyau/navigation";
import { environnementDuServeur } from "../noyau/environnement";
import { CALME_MS, echanger, PATIENCE_A_LA_FERMETURE_MS, TOUTES_LES_MS } from "../noyau/synchro";
import type { Temoin } from "../noyau/temoins";
import { ouvrirCleMachine, ouvrirSecretDeLaBase } from "./cleMachine";
import { garderLEcran, lacherLEcran } from "./ecranDInstallation";
import { brancher, creerFenetre, montrerDemarrage, montrerLApp, preparerSession, type Geste } from "./fenetre";
import { noter, noterErreur, ouvrirJournal } from "./journal";
import { mettreAJourAvantDOuvrir } from "./miseAJour";
import { choisirPort, demarrerServeur, type Serveur } from "./serveur";

/**
 * V4-5 (ADR 0142, ADR 0188) — l'app installée : une fenêtre, et le serveur de
 * l'app derrière elle. Rien du jeu ne vit ici : ce fichier démarre, montre et
 * arrête.
 */
type ReglagesDuPaquet = { readonly base: { readonly url: string; readonly clePublique: string }; readonly portail: string; readonly temoins: readonly Temoin[] };

const RESSOURCES = app.isPackaged ? process.resourcesPath : join(__dirname, "..", "..");
const DOSSIER_DE_LAPP = join(RESSOURCES, app.isPackaged ? "app" : "app-construite");

// Le même dossier que `src/server/ai/clesDuPoste.ts` : %APPDATA%\CreaDonjon.
// Un essai peut en prendre un autre, pour ne pas toucher aux réglages de la personne.
const dossier = process.env.POSTE_DOSSIER ?? join(app.getPath("appData"), "CreaDonjon");
app.setPath("userData", dossier);

/**
 * V5-72 — la base de la machine s'ouvre avec l'app. `POSTE_BASE=0` l'éteint :
 * il ne reste alors que la table en ligne, comme avant.
 */
const AVEC_LA_BASE = process.env.POSTE_BASE !== "0";
const PIECES_DE_LA_BASE = { dossier: join(RESSOURCES, app.isPackaged ? "base" : "pieces") };
const MIGRATIONS = app.isPackaged ? join(RESSOURCES, "migrations") : join(RESSOURCES, "..", "supabase", "migrations");
const REGLES = join(RESSOURCES, "regles", "regles-officielles.copie");

let serveur: Serveur | null = null;
let base: Promise<Base | null> = Promise.resolve(null);
/** V5-72 : où joindre la base de la machine. Le serveur l'apprend à son lancement ; `null` : il ne connaît que la table en ligne. */
let acces: (ReturnType<typeof accesALaBase> & { readonly port: number }) | null = null;
let fenetre: BrowserWindow | null = null;
let enDemarrage = false;
let onFerme = false;
let toutEstArrete = false;
/** Une mise à jour qui n'a pas abouti se dit sous les étapes suivantes, sans arrêter l'ouverture. */
let avis: string | undefined;
let passer: () => void = () => undefined;
/** V5-5 : l'échange en cours, un seul à la fois. `null` : la base de la machine n'est pas là, ou l'échange est éteint (`POSTE_SYNCHRO=0`). */
let echangeur: ((quand: "pendant" | "fermeture", signal?: AbortSignal) => Promise<void>) | null = null;
let echangeEnCours: Promise<void> = Promise.resolve();

/** Le même port qu'au lancement précédent quand il est libre : la page range ses préférences et ses images par adresse. */
async function garderUnPort(nom: "port" | "port-de-la-base", pris?: number): Promise<number> {
  const fichier = join(dossier, nom);
  const ancien = existsSync(fichier) ? Number(readFileSync(fichier, "utf8")) : NaN;
  const port = await choisirPort(Number.isInteger(ancien) && ancien > 1023 && ancien < 65536 ? ancien : null, pris);
  writeFileSync(fichier, String(port));
  return port;
}

/** Ce qu'occupent la fenêtre et le serveur, pour la mesurer sur la machine de la personne (spec §6). */
function noterMemoire(quand: string): void {
  const parSorte = new Map<string, number>();
  for (const p of app.getAppMetrics()) {
    const sorte = p.type === "Utility" ? (p.name ?? p.serviceName ?? "Utility") : p.type;
    parSorte.set(sorte, (parSorte.get(sorte) ?? 0) + p.memory.workingSetSize / 1024);
  }
  const total = [...parSorte.values()].reduce((a, b) => a + b, 0);
  noter(`mémoire ${quand} : ${Math.round(total)} Mo (${[...parSorte].map(([s, mo]) => `${s} ${Math.round(mo)}`).join(", ")})`);
}

async function panne(quoi: Panne): Promise<void> {
  noter(`écran : ${quoi}`);
  if (fenetre) await montrerDemarrage(fenetre, { panne: MESSAGES[quoi] });
}

async function etape(ecran: Ecran): Promise<void> {
  if (fenetre) await montrerDemarrage(fenetre, { ...ecran, detail: ecran.detail ?? avis });
}

async function arreterServeur(): Promise<void> {
  const ancien = serveur;
  serveur = null;
  await ancien?.arreter();
}

/** Une base qui ne s'ouvre pas se dit au journal, et n'empêche pas l'app de s'ouvrir. */
async function preparerLaBase(): Promise<void> {
  if (!lesPiecesSontLa(PIECES_DE_LA_BASE)) return noter("base de la machine : ses pièces manquent");
  try {
    const secret = ouvrirSecretDeLaBase(dossier);
    const port = await garderUnPort("port-de-la-base");
    acces = { ...accesALaBase(secret, port), port };
    base = demarrerLaBase(secret, port);
  } catch (erreur) {
    noterErreur("base de la machine", erreur);
  }
}

async function demarrerLaBase(secret: string, port: number): Promise<Base | null> {
  try {
    return await ouvrirLaBase({ pieces: PIECES_DE_LA_BASE, dossier: dossierDeLaBase(dossier), migrations: MIGRATIONS, regles: REGLES, secret, port, noter, dire: (travail) => void (enDemarrage && etape(BASE_DU_POSTE[travail])) });
  } catch (erreur) {
    noterErreur("base de la machine", erreur);
    return null;
  }
}

/**
 * V5-5 — la partie la plus récente remplace l'autre, seule : à l'ouverture,
 * toutes les vingt minutes, à la fermeture. Hors ligne, rien ne se passe ; le
 * passage suivant reprend. Un échec va au journal et n'arrête jamais le jeu.
 */
function preparerLEchange(table: string, machine: string): void {
  if (process.env.POSTE_SYNCHRO === "0") return;
  echangeur = (quand, signal) =>
    (echangeEnCours = echangeEnCours.then(async () => {
      try {
        const issue = await echanger({ chercher: (adresse, options) => net.fetch(adresse, options), origines: { table, machine }, calmeMs: CALME_MS[quand], ...(signal ? { signal } : {}) });
        noter(`échange avec la table : ${issue.raison} (${issue.resume})`);
        // L'accueil de la machine montre l'état d'avant : il se relit. Une partie ouverte n'est jamais dérangée.
        const vue = fenetre && !fenetre.isDestroyed() ? new URL(fenetre.webContents.getURL()) : null;
        if (issue.iciAChange && !onFerme && vue?.origin === machine && vue.pathname === "/") fenetre!.webContents.reload();
      } catch (erreur) {
        noterErreur("échange avec la table", erreur);
      }
    }));
  void echangeur("pendant");
  setInterval(() => void (!onFerme && echangeur?.("pendant")), TOUTES_LES_MS).unref();
}

/** Le dernier tour part avant que le serveur s'arrête. La fenêtre est déjà fermée : on n'attend pas plus de vingt secondes. */
async function dernierEchange(): Promise<void> {
  if (!echangeur || !serveur) return;
  const fin = AbortSignal.timeout(PATIENCE_A_LA_FERMETURE_MS);
  await Promise.race([echangeur("fermeture", fin), new Promise((r) => fin.addEventListener("abort", r))]);
}

async function arreterLaBase(): Promise<void> {
  const ouverte = await base;
  base = Promise.resolve(null);
  await ouverte?.fermer();
}

async function lancerLeServeur(reglages: Pick<ReglagesDuPaquet, "base" | "portail">, debut: number): Promise<void> {
  const port = await garderUnPort("port", acces?.port);
  const env = environnementDuServeur(process.env, { port, ...reglages, dossier, machine: acces, cleMachine: ouvrirCleMachine(dossier) });
  const neuf = await demarrerServeur(DOSSIER_DE_LAPP, port, env, () => {
    noter("le démarrage dure");
    if (!onFerme) void etape(RETARD);
  });
  serveur = neuf;
  void neuf.arrete.then((code) => {
    if (onFerme || serveur !== neuf) return;
    serveur = null;
    noter(`le serveur s'est arrêté seul (code ${code})`);
    return panne("serveur");
  });
  noter(`serveur prêt en ${Date.now() - debut} ms, port ${port}`);
}

async function demarrer(malgreLaBase = false): Promise<void> {
  if (enDemarrage || !fenetre) return;
  enDemarrage = true;
  const debut = Date.now();
  try {
    await etape(DEMARRAGE);
    const reglages = JSON.parse(readFileSync(join(RESSOURCES, "reglages-du-paquet.json"), "utf8")) as ReglagesDuPaquet;
    // Les deux ensemble : la base répond pendant que le serveur démarre.
    // `net.fetch` suit les réglages de proxy de Windows, que Node ignore.
    const lireLaBase = () => verifierLaBase((adresse, options) => net.fetch(adresse, options), reglages.base, reglages.portail, reglages.temoins);
    const enLigne = malgreLaBase ? Promise.resolve({ etat: "prete" as const, manquants: [] }) : lireLaBase();
    const reglagesDuServeur = { base: reglages.base, portail: reglages.portail };
    if (!serveur) await lancerLeServeur(reglagesDuServeur, debut);
    // La base n'a pas pu s'ouvrir : le serveur repart sans elle, et la table reste entière.
    if (!onFerme && acces && !(await base)) {
      acces = null;
      await arreterServeur();
      await lancerLeServeur(reglagesDuServeur, debut);
    }
    if (onFerme) return await arreterServeur();
    await etape(CONNEXION);
    let { etat, manquants } = await enLigne;
    // Demandée pendant que la machine peinait à démarrer le serveur : un silence se vérifie une seconde fois.
    if (etat === "sans-internet" || etat === "base-injoignable") ({ etat, manquants } = await lireLaBase());
    const machine = acces ? origineDeLaMachine(serveur!.origine) : null;
    const origines = [serveur!.origine, ...(machine ? [machine] : [])];
    // Sans Internet, les parties de la machine restent là : la fenêtre s'ouvre sur elles (V5-72).
    const horsLigne = machine !== null && (etat === "sans-internet" || etat === "base-injoignable");
    if (etat !== "prete" && !horsLigne) {
      if (manquants.length > 0) noter(`la base n'a pas : ${manquants.map((t) => `${t.table}${t.colonne ? `.${t.colonne}` : ""} (${t.migration})`).join(", ")}`);
      return await panne(etat);
    }
    await etape(OUVERTURE);
    await montrerLApp(fenetre, horsLigne ? machine : serveur!.origine, origines);
    noter(`fenêtre ouverte ${horsLigne ? `sur la machine (${etat}) ` : ""}en ${Date.now() - debut} ms`);
    if (machine && !echangeur) preparerLEchange(serveur!.origine, machine);
    setTimeout(() => noterMemoire("après une minute"), 60_000).unref();
  } catch (erreur) {
    if (onFerme) return;
    noterErreur("démarrage", erreur);
    await arreterServeur();
    await panne("serveur");
  } finally {
    enDemarrage = false;
  }
}

/** La mise à jour d'abord (ADR 0217), puis l'app. Une panne de la première n'empêche jamais la seconde. */
async function lancer(): Promise<void> {
  try {
    await etape(DEMARRAGE);
    lacherLEcran();
    // Avant toute mise à jour : Windows ne remplace pas un programme encore en marche.
    await ramasser(PIECES_DE_LA_BASE, dossierDeLaBase(dossier)).catch((erreur: unknown) => noterErreur("base de la machine, reste d'un arrêt brutal", erreur));
    const issue = await mettreAJourAvantDOuvrir(dossier, etape, new Promise((rendre) => (passer = rendre)), async () => {
      if (fenetre) await garderLEcran(fenetre);
    });
    if (issue.suite === "installe") return;
    avis = issue.avis;
  } catch (erreur) {
    noterErreur("mise à jour", erreur);
  }
  if (onFerme) return;
  if (AVEC_LA_BASE) await preparerLaBase();
  await demarrer();
}

function geste(quoi: Geste): void {
  if (quoi === "quitter") app.quit();
  else if (quoi === "passer") passer();
  else if (quoi === "journal") void shell.openPath(join(dossier, "journal.log"));
  else void demarrer(quoi === "continuer");
}

function ouvrir(): void {
  fenetre = creerFenetre();
  fenetre.on("closed", () => {
    fenetre = null;
    // Une fenêtre d'appoint ne garde pas l'app en vie.
    app.quit();
  });
  fenetre.webContents.on("render-process-gone", (_e, details) => {
    noter(`la fenêtre s'est arrêtée (${details.reason})`);
    if (!onFerme) void panne("fenetre");
  });
  void lancer();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  process.on("uncaughtException", (erreur) => {
    noterErreur("panne", erreur);
    // Quitter ferme aussi le serveur, qui est notre fils.
    app.exit(1);
  });
  app.on("second-instance", () => {
    if (fenetre?.isMinimized()) fenetre.restore();
    fenetre?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", (evenement) => {
    if (toutEstArrete) return;
    // La dernière fenêtre fermée redemande de quitter : on attend quand même la fin de l'arrêt.
    evenement.preventDefault();
    if (onFerme) return;
    onFerme = true;
    noterMemoire("à la fermeture");
    void dernierEchange().then(() => Promise.allSettled([arreterServeur(), arreterLaBase()])).finally(() => {
      noter("fermée");
      toutEstArrete = true;
      app.quit();
    });
  });
  void app.whenReady().then(() => {
    mkdirSync(dossier, { recursive: true });
    ouvrirJournal(join(dossier, "journal.log"));
    noter(`CreaDonjon ${app.getVersion()} démarre`);
    preparerSession();
    brancher(DOSSIER_DE_LAPP, geste);
    ouvrir();
  });
}
