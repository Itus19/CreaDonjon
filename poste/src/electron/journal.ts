import { appendFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/**
 * Le journal du poste : court, sans secret ni contenu de partie. Il ne garde
 * que les étapes du démarrage, les pannes et la mémoire occupée. Ce que le
 * serveur écrit n'y entre que tant qu'il n'a pas démarré : aucune partie n'est
 * alors ouverte.
 */
const TAILLE_MAX = 200_000;
let fichier: string | null = null;

export function ouvrirJournal(chemin: string): void {
  mkdirSync(dirname(chemin), { recursive: true });
  // On garde la fin quand il grossit : c'est le dernier démarrage qui compte.
  if ((statSync(chemin, { throwIfNoEntry: false })?.size ?? 0) > TAILLE_MAX) {
    writeFileSync(chemin, readFileSync(chemin, "utf8").slice(-TAILLE_MAX / 4));
  }
  fichier = chemin;
}

export function noter(texte: string): void {
  if (fichier) appendFileSync(fichier, `${new Date().toISOString()} ${texte.trimEnd()}\n`);
}

export function noterErreur(ou: string, erreur: unknown): void {
  noter(`${ou} : ${erreur instanceof Error ? `${erreur.name} ${erreur.message}` : String(erreur)}`);
}
