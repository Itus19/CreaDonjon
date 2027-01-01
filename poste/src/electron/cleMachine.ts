import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { safeStorage } from "electron";
import { noter, noterErreur } from "./journal";

/**
 * V4-5 (ADR 0188) — la clé qui chiffre les clés d'IA de la machine, confiée à
 * Windows (DPAPI, par `safeStorage`) : seule la session Windows de la personne
 * peut l'ouvrir. Une copie du dossier — sauvegarde, disque volé — ne suffit
 * donc plus à lire les clés.
 *
 * Avant l'installateur, cette clé vivait en clair dans `cle-machine` (ADR
 * 0187) : on la reprend, puis on efface le fichier en clair.
 *
 * `null` : Windows refuse son coffre. Le serveur garde alors sa clé dans un
 * fichier, comme avant.
 */
const HEXADECIMALE = /^[0-9a-f]{64}$/i;

export function ouvrirCleMachine(dossier: string): string | null {
  if (!safeStorage.isEncryptionAvailable()) {
    noter("coffre de Windows indisponible : la clé de la machine reste dans son fichier");
    return null;
  }
  // Perdue, les clés d'IA rangées le sont aussi : la page Compte demandera de les retaper.
  return ouvrirAuCoffre(dossier, "cle-machine");
}

/**
 * V5-67 — le secret de la base de la machine, gardé de la même façon. Perdu,
 * rien n'est perdu : la base en reçoit un nouveau (`redonnerLeSecret`).
 */
export function ouvrirSecretDeLaBase(dossier: string): string {
  if (safeStorage.isEncryptionAvailable()) return ouvrirAuCoffre(dossier, "secret-de-la-base");
  noter("coffre de Windows indisponible : le secret de la base reste dans son fichier");
  const fichier = join(dossier, "secret-de-la-base");
  const garde = existsSync(fichier) ? readFileSync(fichier, "utf8").trim() : "";
  if (HEXADECIMALE.test(garde)) return garde;
  const valeur = randomBytes(32).toString("hex");
  writeFileSync(fichier, valeur, { mode: 0o600 });
  return valeur;
}

/** Un secret confié à Windows sous ce nom, repris de son fichier en clair s'il en vient, tiré au sort sinon. */
function ouvrirAuCoffre(dossier: string, nom: string): string {
  const protegee = join(dossier, `${nom}.protegee`);
  const enClair = join(dossier, nom);

  if (existsSync(protegee)) {
    try {
      const cle = safeStorage.decryptString(readFileSync(protegee));
      if (HEXADECIMALE.test(cle)) return cle;
      noter(`${nom} : contenu abîmé`);
    } catch (erreur) {
      // Mot de passe Windows réinitialisé, dossier venu d'un autre ordinateur.
      noterErreur(`${nom} illisible, un neuf le remplace`, erreur);
    }
  }

  const reprise = existsSync(enClair) ? readFileSync(enClair, "utf8").trim() : "";
  const cle = HEXADECIMALE.test(reprise) ? reprise : randomBytes(32).toString("hex");
  writeFileSync(`${protegee}.tmp`, safeStorage.encryptString(cle), { mode: 0o600 });
  renameSync(`${protegee}.tmp`, protegee);
  // Seulement une fois la copie protégée relue : jamais de moment sans clé.
  if (safeStorage.decryptString(readFileSync(protegee)) !== cle) throw new Error("La clé protégée ne se relit pas.");
  rmSync(enClair, { force: true });
  return cle;
}
