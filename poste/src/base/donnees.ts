import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dormir, environnement, executer, portLibre, programme, type Pieces } from "./commandes";

/**
 * V5-67 — PostgREST, le service qui parle à la base comme le fait Supabase.
 * Il est notre fils, mais Windows le laisse vivre si l'app est tuée : son
 * numéro est gardé dans un fichier pour le ramasser au lancement suivant.
 */
const FICHIER = "donnees.pid";
const NOM = process.platform === "win32" ? "postgrest.exe" : "postgrest";

export class AccesAuxDonnees {
  port = 0;
  private fils: ChildProcess | null = null;

  constructor(
    private readonly pieces: Pieces,
    private readonly dossier: string,
    private readonly secret: string,
    private readonly cleDesJetons: string,
    private readonly tombe: (code: number | null) => void,
  ) {}

  async demarrer(portDeLaBase: number): Promise<void> {
    this.port ||= await portLibre();
    const portDEtat = await portLibre();
    const fils: ChildProcess = spawn(programme(this.pieces, "postgrest"), [], {
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
      env: environnement(this.pieces, {
        // Le mot de passe passe par l'environnement du seul processus fils, jamais par sa ligne de commande.
        PGRST_DB_URI: `postgres://authenticator:${this.secret}@127.0.0.1:${portDeLaBase}/postgres`,
        // `storage` : le service des fichiers y vérifie les droits, sous les mêmes politiques (V5-69).
        PGRST_DB_SCHEMAS: "public,storage",
        PGRST_DB_EXTRA_SEARCH_PATH: "public,extensions",
        PGRST_DB_ANON_ROLE: "anon",
        PGRST_DB_MAX_ROWS: "1000",
        PGRST_DB_POOL: "4",
        PGRST_JWT_SECRET: this.cleDesJetons,
        PGRST_SERVER_HOST: "127.0.0.1",
        PGRST_SERVER_PORT: String(this.port),
        PGRST_ADMIN_SERVER_HOST: "127.0.0.1",
        PGRST_ADMIN_SERVER_PORT: String(portDEtat),
        PGRST_LOG_LEVEL: "crit",
      }),
    });
    this.fils = fils;
    let dit = "";
    fils.stderr?.on("data", (m: Buffer) => (dit = (dit + m.toString("utf8")).slice(-800)));
    const fini = new Promise<number | null>((rendre) => {
      fils.once("error", (e) => {
        dit = e.message;
        rendre(-1);
      });
      fils.once("exit", rendre);
    });
    if (fils.pid) writeFileSync(join(this.dossier, FICHIER), String(fils.pid));
    void fini.then((code) => {
      // Arrêté par nous, ou déjà remplacé : rien à relever.
      if (this.fils !== fils) return;
      this.fils = null;
      this.tombe(code);
    });
    for (const limite = Date.now() + 30_000; Date.now() < limite; await dormir(50)) {
      if (this.fils !== fils) break;
      // Sa porte d'état, pas l'autre : une demande arrivée avant qu'il ait lu la base attendrait une seconde de trop.
      // catch-attendu : il n'écoute pas encore.
      const reponse = await fetch(`http://127.0.0.1:${portDEtat}/ready`).catch(() => null);
      if (reponse?.ok) return;
    }
    throw new Error(`L'accès aux données ne répond pas : ${dit.trim()}`);
  }

  get vit(): boolean {
    return this.fils !== null;
  }

  async arreter(): Promise<void> {
    const fils = this.fils;
    this.fils = null;
    if (fils && fils.exitCode === null) {
      const fini = new Promise<void>((rendre) => fils.once("exit", () => rendre()));
      fils.kill();
      await Promise.race([fini, dormir(3000)]);
    }
    rmSync(join(this.dossier, FICHIER), { force: true });
  }
}

/** Celui qu'un arrêt brutal a laissé. Le nom est vérifié avec le numéro : le système a pu le redonner à un autre programme. */
export async function ramasserLAncien(pieces: Pieces, dossier: string): Promise<boolean> {
  const fichier = join(dossier, FICHIER);
  if (!existsSync(fichier)) return false;
  const pid = Number(readFileSync(fichier, "utf8"));
  if (Number.isInteger(pid) && pid > 1) {
    if (process.platform === "win32") {
      const commande = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
      await executer(commande, ["/F", "/FI", `PID eq ${pid}`, "/FI", `IMAGENAME eq ${NOM}`], { env: environnement(pieces) });
    } else if (existsSync(`/proc/${pid}/comm`) && readFileSync(`/proc/${pid}/comm`, "utf8").trim() === NOM) process.kill(pid, "SIGKILL");
  }
  rmSync(fichier, { force: true });
  return true;
}
