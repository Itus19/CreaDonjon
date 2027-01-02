import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { app, BrowserWindow, Menu, session, shell, type MenuItemConstructorOptions, type WebContents } from "electron";
import { DUREE_D_UN_FOND_MS, melanger, type Etat } from "../noyau/ecran";
import { destination, permissionAccordee } from "../noyau/navigation";
import { noter, noterErreur } from "./journal";

/** Les gestes de l'écran de démarrage : de simples liens, interceptés ici. La page n'a aucun accès à Node. */
export type Geste = "reessayer" | "continuer" | "passer" | "journal" | "quitter";
const GESTES: ReadonlySet<string> = new Set<Geste>(["reessayer", "continuer", "passer", "journal", "quitter"]);

/**
 * L'écran de démarrage, passé en `data:` : l'exécutable refuse à `file:` de
 * lire dans l'archive de l'app (`grantFileProtocolExtraPrivileges`). Une page
 * de l'app ne peut pas aller à une adresse `data:` (`destination`) : ce
 * préfixe désigne donc toujours notre écran.
 */
const DEMARRAGE = "data:text/html;charset=utf-8;base64,";
const pageDeDemarrage = () => DEMARRAGE + readFileSync(join(__dirname, "..", "..", "pages", "demarrage.html")).toString("base64");
const FOND = "#14181b";

/** L'app locale, une fois démarrée. `null` : rien d'autre que l'écran de démarrage ne s'affiche. */
/** Celles de l'app : la table, et la machine quand sa base est ouverte (V5-72). Vide : l'app n'est pas là. */
let origines: readonly string[] = [];
let dossierDeLApp = "";
/** Un seul carrousel à la fois, même si l'écran de démarrage revient après une panne. */
let tour = 0;
let auGeste: (geste: Geste) => void = () => undefined;

export function brancher(dossier: string, gestes: (geste: Geste) => void): void {
  dossierDeLApp = dossier;
  auGeste = gestes;
}

function ouvrirDehors(adresse: string): void {
  shell.openExternal(adresse).catch(() => noter("le navigateur n'a pas pu ouvrir un lien"));
}

function garder(contenu: WebContents, appoint: boolean): void {
  const juger = (evenement: { preventDefault(): void }, adresse: string, redirection: boolean) => {
    if (adresse.startsWith("poste:")) {
      evenement.preventDefault();
      const geste = adresse.slice("poste:".length);
      // Seul l'écran de démarrage a des gestes : une page de l'app ne pilote pas le poste.
      if (GESTES.has(geste) && contenu.getURL().startsWith(DEMARRAGE)) auGeste(geste as Geste);
      return;
    }
    const ou = origines.length > 0 ? destination(adresse, origines) : "refus";
    if (ou === "app") return;
    evenement.preventDefault();
    if (ou === "navigateur") ouvrirDehors(adresse);
    // Une fenêtre d'appoint ouverte pour une page du portail n'a plus rien à montrer.
    if (redirection && appoint) BrowserWindow.fromWebContents(contenu)?.close();
  };
  contenu.on("will-navigate", (e) => juger(e, e.url, false));
  // `proxy.ts` renvoie au portail ce qui demande un secret du serveur.
  contenu.on("will-redirect", (e) => {
    if (e.isMainFrame) juger(e, e.url, true);
  });
  contenu.on("will-attach-webview", (e) => e.preventDefault());
  contenu.setWindowOpenHandler(({ url }) => {
    const ou = origines.length > 0 ? destination(url, origines) : "refus";
    if (ou === "navigateur") ouvrirDehors(url);
    // « Ouvrir dans un nouvel onglet » vers l'app : une fenêtre d'appoint, avec les mêmes gardes.
    // Une redirection vers le portail interrompt ce chargement : `juger` s'en est occupé.
    if (ou === "app") creerFenetre(true).loadURL(url).catch(() => noter("une fenêtre d'appoint n'a pas fini de charger"));
    return { action: "deny" };
  });
  contenu.on("context-menu", (_e, p) => {
    const lignes: MenuItemConstructorOptions[] = p.dictionarySuggestions.map((mot) => ({ label: mot, click: () => contenu.replaceMisspelling(mot) }));
    if (lignes.length > 0) lignes.push({ type: "separator" });
    if (p.isEditable) lignes.push({ role: "cut", label: "Couper", enabled: p.editFlags.canCut });
    if (p.isEditable || p.selectionText) lignes.push({ role: "copy", label: "Copier", enabled: p.editFlags.canCopy });
    if (p.isEditable) lignes.push({ role: "paste", label: "Coller", enabled: p.editFlags.canPaste });
    if (lignes.length > 0) Menu.buildFromTemplate(lignes).popup();
  });
}

export function creerFenetre(appoint = false): BrowserWindow {
  const fenetre = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 480,
    backgroundColor: FOND,
    title: "Antre Nous",
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false },
  });
  garder(fenetre.webContents, appoint);
  return fenetre;
}

export function preparerSession(): void {
  const s = session.defaultSession;
  s.setPermissionRequestHandler((_contenu, permission, repondre) => repondre(permissionAccordee(permission)));
  s.setPermissionCheckHandler((_contenu, permission) => permissionAccordee(permission));
  s.setSpellCheckerLanguages(["fr"]);
  // Sans menu, Windows perd les raccourcis de zoom, de rechargement et de plein écran.
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "Affichage",
        submenu: [
          { role: "reload", label: "Recharger" },
          { type: "separator" },
          { role: "zoomIn", label: "Agrandir" },
          { role: "zoomOut", label: "Réduire" },
          { role: "resetZoom", label: "Taille normale" },
          { type: "separator" },
          { role: "togglefullscreen", label: "Plein écran" },
        ],
      },
    ]),
  );
}

/**
 * Le carrousel de l'écran de démarrage : les illustrations fournies avec l'app
 * (`public/backgrounds/`), dans un ordre tiré à chaque lancement. Lues une à
 * une, à leur tour : elles ne disputent pas le disque au démarrage du serveur.
 */
async function tournerLesFonds(contenu: WebContents): Promise<void> {
  const ceTour = ++tour;
  try {
    const dossier = join(dossierDeLApp, "public", "backgrounds");
    const images = melanger(readdirSync(dossier).filter((nom) => nom.endsWith(".webp")), Math.random);
    for (let i = 0; images.length > 0; i++) {
      if (ceTour !== tour || contenu.isDestroyed() || !contenu.getURL().startsWith(DEMARRAGE)) return;
      const image = `data:image/webp;base64,${readFileSync(join(dossier, images[i % images.length]!)).toString("base64")}`;
      await contenu.executeJavaScript(`montrerFond(${JSON.stringify(image)})`);
      await new Promise((r) => setTimeout(r, DUREE_D_UN_FOND_MS));
    }
  } catch (erreur) {
    // L'écran reste lisible sur son fond uni.
    noterErreur("carrousel", erreur);
  }
}

/** Montre l'écran de démarrage, à l'étape dite ou sur une panne. La page ne reçoit que du texte. */
export async function montrerDemarrage(fenetre: BrowserWindow, etat: Etat): Promise<void> {
  if (fenetre.isDestroyed()) return;
  if (!fenetre.webContents.getURL().startsWith(DEMARRAGE)) {
    origines = [];
    await fenetre.loadURL(pageDeDemarrage());
    void tournerLesFonds(fenetre.webContents);
  }
  await fenetre.webContents.executeJavaScript(`montrer(${JSON.stringify({ ...etat, version: app.getVersion() })})`);
}

export async function montrerLApp(fenetre: BrowserWindow, ouvrir: string, toutes: readonly string[]): Promise<void> {
  origines = toutes;
  if (!fenetre.isDestroyed()) await fenetre.loadURL(ouvrir);
}
