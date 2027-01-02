import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { join } from "node:path";
import { ACCES_SANS_MOT_DE_PASSE, argumentsDeCreation, exigerSecret, reglagesDePostgres, seRepareEncore, sqlDesMotsDePasse, sqlDuSocle } from "../noyau/baseLocale";
import { environnement, executer, exigerReussite, portLibre, programme, type Pieces } from "./commandes";

/**
 * V5-67 — le Postgres de la machine : le créer, l'ouvrir, lui parler, l'arrêter.
 *
 * Tout passe par `pg_ctl` : sous Windows, Postgres refuse un compte
 * d'administration, et `pg_ctl` lui en retire les droits. La base n'est donc
 * pas notre fils : elle nous survit si l'app est tuée, et `arreter` sert aussi
 * à ramasser celle de la fois d'avant.
 */
export class Postgres {
  port = 0;
  readonly donnees: string;
  private readonly journal: string;

  constructor(
    private readonly pieces: Pieces,
    private readonly dossier: string,
    private readonly secret: string,
  ) {
    exigerSecret(secret);
    this.donnees = join(dossier, "donnees");
    this.journal = join(dossier, "postgres.log");
  }

  existe(): boolean {
    return existsSync(join(this.donnees, "PG_VERSION"));
  }

  /** Crée les fichiers de la base à côté, puis les met en place : une création interrompue recommence de zéro. */
  async creer(): Promise<void> {
    mkdirSync(this.dossier, { recursive: true });
    const provisoire = `${this.donnees}-neuves`;
    const motDePasse = join(this.dossier, "creation");
    rmSync(provisoire, { recursive: true, force: true });
    writeFileSync(motDePasse, this.secret, { mode: 0o600 });
    try {
      await exigerReussite("La création de la base", executer(programme(this.pieces, "initdb"), ["-D", provisoire, ...argumentsDeCreation(process.platform), `--pwfile=${motDePasse}`], { env: environnement(this.pieces) }));
    } finally {
      rmSync(motDePasse, { force: true });
    }
    renameSync(provisoire, this.donnees);
  }

  private pgCtl(...args: string[]) {
    return executer(programme(this.pieces, "pg_ctl"), ["-D", this.donnees, ...args], { env: environnement(this.pieces), muette: true });
  }

  async enMarche(): Promise<boolean> {
    return this.existe() && (await this.pgCtl("status")).code === 0;
  }

  /** Quelqu'un répond-il au port de la base ? Plus sûr que le numéro du processus, que le système peut redonner. */
  repond(): Promise<boolean> {
    return new Promise((rendre) => {
      const prise = connect({ host: "127.0.0.1", port: this.port, timeout: 2000 });
      const dire = (oui: boolean) => {
        prise.destroy();
        rendre(oui);
      };
      prise.once("connect", () => dire(true));
      prise.once("timeout", () => dire(false));
      // catch-attendu : une connexion refusée est la réponse « non ».
      prise.once("error", () => dire(false));
    });
  }

  /** `port` : garder celui d'avant quand on relève une base tombée, ses clients le connaissent. */
  async demarrer(port?: number): Promise<void> {
    this.port = port ?? (await portLibre());
    writeFileSync(join(this.donnees, "postgresql.conf"), reglagesDePostgres(this.port));
    // Un journal par démarrage : le seul qui serve à comprendre une panne.
    rmSync(this.journal, { force: true });
    const { code } = await this.pgCtl("-l", this.journal, "-w", "-t", "120", "start");
    if (code !== 0) throw new Error(`La base n'a pas démarré (code ${code}) : ${existsSync(this.journal) ? readFileSync(this.journal, "utf8").slice(-800) : "aucun journal"}`);
    await this.attendreLaReparation();
  }

  /**
   * Après un arrêt brutal, Postgres rejoue son journal, et `pg_ctl -w` peut rendre
   * la main avant la fin. Une base qui se répare fait patienter ; toute autre
   * réponse, même un refus du mot de passe, dit qu'elle est ouverte.
   */
  private async attendreLaReparation(): Promise<void> {
    for (const fin = Date.now() + 120_000; ; await new Promise((r) => setTimeout(r, 100))) {
      try {
        await this.sql("select 1");
        return;
      } catch (erreur) {
        if (!seRepareEncore(String(erreur))) return;
        if (Date.now() > fin) throw erreur;
      }
    }
  }

  /** Propre d'abord ; une base qui traîne est arrêtée net, et se répare à l'ouverture suivante. */
  async arreter(): Promise<void> {
    if (!(await this.enMarche())) return;
    if ((await this.pgCtl("-m", "fast", "-w", "-t", "10", "stop")).code === 0) return;
    await this.pgCtl("-m", "immediate", "-w", "-t", "10", "stop");
  }

  /** Exécute du SQL, d'un bloc : tout passe ou rien. `enUnBloc: false` : le texte ouvre et ferme ses propres transactions. */
  sql(texte: string, { enUnBloc = true } = {}): Promise<string> {
    const args = ["-h", "127.0.0.1", "-p", String(this.port), "-U", "postgres", "-d", "postgres", "-X", "-q", "-At", "-w", ...(enUnBloc ? ["-1"] : []), "-v", "ON_ERROR_STOP=1", "-f", "-"];
    const env = environnement(this.pieces, { PGPASSWORD: this.secret, PGCLIENTENCODING: "UTF8", PGOPTIONS: "-c client_min_messages=warning" });
    return exigerReussite("Une instruction", executer(programme(this.pieces, "psql"), args, { env, entree: texte }));
  }

  async poserLeSocle(): Promise<void> {
    if ((await this.sql("select count(*) from pg_roles where rolname = 'authenticator'")).trim() === "0") await this.sql(sqlDuSocle(this.secret));
  }

  /** Seul un refus du mot de passe répond « non » ; toute autre panne se dit. */
  async connaitLeSecret(): Promise<boolean> {
    try {
      await this.sql("select 1");
      return true;
    } catch (erreur) {
      if (String(erreur).includes("password authentication failed")) return false;
      throw erreur;
    }
  }

  /**
   * Le secret a été retiré au sort alors que la base existe : Windows ne
   * savait plus lire l'ancien (mot de passe réinitialisé, dossier venu d'un
   * autre ordinateur). Les parties sont là ; on leur donne le nouveau.
   */
  async redonnerLeSecret(): Promise<void> {
    const acces = join(this.donnees, "pg_hba.conf");
    const avant = readFileSync(acces, "utf8");
    // La copie d'abord : coupée au milieu, la fois suivante retrouve la règle d'accès d'origine.
    const copie = join(this.dossier, "acces-d-origine");
    if (!existsSync(copie)) writeFileSync(copie, avant);
    writeFileSync(acces, ACCES_SANS_MOT_DE_PASSE);
    try {
      await this.demarrer();
      await this.sql(sqlDesMotsDePasse(this.secret));
    } finally {
      await this.arreter();
      this.remettreLAcces();
    }
  }

  /** Après une coupure pendant `redonnerLeSecret`, la base s'ouvrirait sans mot de passe : on referme d'abord. */
  remettreLAcces(): void {
    const copie = join(this.dossier, "acces-d-origine");
    if (!existsSync(copie)) return;
    writeFileSync(join(this.donnees, "pg_hba.conf"), readFileSync(copie));
    rmSync(copie);
  }
}
