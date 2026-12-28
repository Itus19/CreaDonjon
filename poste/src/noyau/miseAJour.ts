/**
 * V4-6 — ce que l'app dit d'une mise à jour. Le téléchargement et la
 * vérification du fichier sont faits par `electron-updater` ; ici, seulement
 * les phrases et les choix, purs.
 */
export type Question = { readonly titre: string; readonly phrase: string; readonly oui: string; readonly non: string };

/** Le temps laissé à GitHub pour répondre au démarrage (spec §6). */
export const DELAI_DE_REPONSE_MS = 3000;

function mo(octets: number | undefined): string {
  return octets ? ` (${Math.round(octets / 1e6)} Mo)` : "";
}

export function proposer(version: string, octets?: number): Question {
  return {
    titre: `La version ${version} est disponible`,
    phrase: `La télécharger maintenant${mo(octets)} ? Tu peux continuer à jouer pendant ce temps.`,
    oui: "Télécharger",
    non: "Plus tard",
  };
}

export function installer(version: string): Question {
  return {
    titre: `La version ${version} est prête`,
    phrase: "Redémarrer l'app pour l'installer ? Sinon, elle s'installera quand tu fermeras la fenêtre.",
    oui: "Redémarrer",
    non: "À la fermeture",
  };
}

export const ECHEC: Omit<Question, "non"> = {
  titre: "La mise à jour n'a pas abouti",
  phrase: "Ta version actuelle continue de marcher. L'app réessaiera au prochain démarrage.",
  oui: "D'accord",
};
