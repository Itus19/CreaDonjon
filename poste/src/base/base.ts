import type { Server } from "node:http";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { cleDuRole } from "../noyau/baseLocale";
import { clefsDe, repondreAuxComptes, sqlDeLaCleDuMoteur, sqlDInscription } from "../noyau/comptes";
import { ouvrirLAiguilleur } from "./aiguilleur";
import { portLibre, programme, type Pieces } from "./commandes";
import { AccesAuxDonnees, ramasserLAncien } from "./donnees";
import { Fichiers, type Compartiment } from "./fichiers";
import { finirLaRemise, mettreAuNiveau } from "./migrations";
import { Postgres } from "./postgres";
import { poserLesRegles } from "./regles";

/**
 * V5-67 (ADR 0232) — la base installée avec l'app : Postgres, l'accès aux
 * données et l'aiguilleur, ouverts et fermés ensemble. Aucun import d'Electron :
 * `scripts/essayer-base.mjs` la lance telle quelle.
 */
export type Ouverture = {
  readonly pieces: Pieces;
  readonly dossier: string;
  /** Le dossier des migrations livrées avec l'app. */
  readonly migrations: string;
  /** Le fichier des règles officielles livré avec l'app ; `null` pour la base d'où on le tire. */
  readonly regles: string | null;
  readonly secret: string;
  /** Choisi par l'app avant d'ouvrir, pour le dire aussi à son serveur ; absent : un port libre. */
  readonly port?: number;
  readonly noter: (texte: string) => void;
  /** Ce qui prend du temps, pour l'écran de démarrage. */
  readonly dire?: (travail: "mise-a-niveau" | "regles") => void;
};

export type Base = {
  readonly url: string;
  /** `comptes` et `moteur` vont au serveur de l'app, jamais à la page. */
  readonly cles: { readonly anon: string; readonly service: string; readonly comptes: string; readonly moteur: string };
  /** Pour les scripts : d'un bloc, avec les droits du propriétaire. */
  sql(texte: string): Promise<string>;
  fermer(): Promise<void>;
};

/** Une pièce qui retombe sans cesse ne se relève plus : on le dit au lieu de tourner en rond. */
const CHUTES_PAR_MINUTE = 5;

export const lesPiecesSontLa = (pieces: Pieces) => existsSync(programme(pieces, "postgres")) && existsSync(programme(pieces, "postgrest"));

/**
 * Ce qu'un arrêt brutal a laissé tourner. À appeler avant une mise à jour :
 * Windows refuse de remplacer un programme en marche.
 */
export async function ramasser(pieces: Pieces, dossier: string): Promise<void> {
  if (!lesPiecesSontLa(pieces)) return;
  await ramasserLAncien(pieces, dossier);
  // Le secret ne sert pas à arrêter : n'importe lequel convient.
  await new Postgres(pieces, dossier, "0".repeat(64)).arreter();
}

export async function ouvrirLaBase({ pieces, dossier, migrations, regles, secret, port: demande, noter, dire = () => undefined }: Ouverture): Promise<Base> {
  const debut = Date.now();
  const postgres = new Postgres(pieces, dossier, secret);
  const clefs = clefsDe(secret);
  await ramasser(pieces, dossier);

  await finirLaRemise(postgres.donnees);
  const neuve = !postgres.existe();
  if (neuve) await postgres.creer();
  else postgres.remettreLAcces();

  let fermee = false;
  let enSecours = false;
  let abandonnee = false;
  let secours: Promise<void> = Promise.resolve();
  const chutes: number[] = [];
  const donnees = new AccesAuxDonnees(pieces, dossier, secret, clefs.jetons, (code) => {
    noter(`l'accès aux données s'est arrêté (code ${code})`);
    relever();
  });
  let serveur: Server | null = null;

  /** Un signalement peut être faux, ou arriver quand tout est déjà relevé : on regarde avant d'agir. */
  async function remettreDebout(): Promise<void> {
    const debout = await postgres.repond();
    if (fermee || (debout && donnees.vit)) return;
    const maintenant = Date.now();
    while (chutes[0] !== undefined && chutes[0] < maintenant - 60_000) chutes.shift();
    if (chutes.push(maintenant) > CHUTES_PAR_MINUTE) {
      abandonnee = true;
      return noter("la base retombe sans cesse, on ne la relève plus");
    }
    if (!debout) {
      noter("la base s'est arrêtée");
      // Ce qui reste d'elle, s'il en reste : Postgres refuse de s'ouvrir deux fois.
      await postgres.arreter();
      await postgres.demarrer(postgres.port);
      // Sans cela il attendrait de plus en plus longtemps avant de la retrouver.
      await donnees.arreter();
    }
    await donnees.demarrer(postgres.port);
    noter(`base relevée en ${Date.now() - maintenant} ms`);
  }

  function relever(): void {
    if (fermee || abandonnee || enSecours) return;
    enSecours = true;
    secours = remettreDebout()
      .catch((erreur: unknown) => noter(`la base ne se relève pas : ${String(erreur)}`))
      .finally(() => (enSecours = false));
  }

  const fermer = async () => {
    const depuis = Date.now();
    fermee = true;
    serveur?.closeAllConnections();
    serveur?.close();
    // Un secours en cours rouvrirait derrière nous.
    await secours;
    await donnees.arreter();
    const sansDonnees = Date.now();
    await postgres.arreter();
    noter(`base fermée en ${Date.now() - depuis} ms, dont ${sansDonnees - depuis} pour l'accès aux données`);
  };

  try {
    await postgres.demarrer();
    if (!(await postgres.connaitLeSecret())) {
      await postgres.arreter();
      await postgres.redonnerLeSecret();
      noter("la base a reçu un nouveau secret");
      await postgres.demarrer();
    }
    await postgres.poserLeSocle();
    await mettreAuNiveau({ postgres, dossier, livrees: migrations, neuve, noter, avant: () => dire("mise-a-niveau") });
    const avantLesRegles = Date.now();
    if (regles && (await poserLesRegles(postgres, regles, () => dire("regles")))) noter(`règles officielles posées en ${Date.now() - avantLesRegles} ms`);
    await postgres.sql(sqlDeLaCleDuMoteur(clefs.moteur));
    await donnees.demarrer(postgres.port);
    const port = demande ?? (await portLibre());
    const portDesDonnees = () => secours.then(() => donnees.port);
    const compartiments = JSON.parse(await postgres.sql("select coalesce(json_agg(b), '[]') from (select id, file_size_limit, allowed_mime_types from storage.buckets) b")) as Compartiment[];
    const fichiers = new Fichiers({ dossier: join(dossier, "fichiers"), cle: clefs.fichiers, compartiments, donnees: portDesDonnees });
    serveur = await ouvrirLAiguilleur({ port, donnees: portDesDonnees, fichiers: (req, res, adresse) => fichiers.repondre(req, res, adresse), auSecours: relever, comptes: (demande) => repondreAuxComptes(demande, clefs, async (personne) => void (await postgres.sql(sqlDInscription(personne)))) });
    noter(`base ${neuve ? "créée" : "ouverte"} en ${Date.now() - debut} ms`);
    return {
      ...accesALaBase(secret, port),
      sql: (texte) => postgres.sql(texte),
      fermer,
    };
  } catch (erreur) {
    await fermer();
    throw erreur;
  }
}

/** Le dossier de la base, dans celui des réglages de la personne. */
/** L'adresse et les clés de la base, connues avant qu'elle ne soit ouverte : le serveur de l'app démarre en même temps qu'elle. */
export function accesALaBase(secret: string, port: number) {
  const clefs = clefsDe(secret);
  return { url: `http://127.0.0.1:${port}`, cles: { anon: cleDuRole("anon", clefs.jetons), service: cleDuRole("service_role", clefs.jetons), comptes: clefs.comptes, moteur: clefs.moteur } };
}

export const dossierDeLaBase = (dossier: string) => join(dossier, "base");
