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
  const protegee = join(dossier, "cle-machine.protegee");
  const enClair = join(dossier, "cle-machine");

  if (existsSync(protegee)) {
    try {
      const cle = safeStorage.decryptString(readFileSync(protegee));
      if (HEXADECIMALE.test(cle)) return cle;
      noter("clé de la machine abîmée");
    } catch (erreur) {
      // Mot de passe Windows réinitialisé, dossier venu d'un autre ordinateur :
      // les clés d'IA rangées sont perdues, la page Compte demandera de les retaper.
      noterErreur("clé de la machine illisible, une neuve la remplace", erreur);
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
