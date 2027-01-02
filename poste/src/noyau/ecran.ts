import type { Message } from "./diagnostic";

/** Ce que montre l'écran de démarrage (`pages/demarrage.html`) : une étape, ou une panne. Du texte, jamais du HTML. */
export type Ecran = {
  readonly texte: string;
  readonly detail?: string;
  /** L'avancement, de 0 à 1. `null` : on ne sait pas combien de temps. */
  readonly part: number | null;
  /** Propose « Jouer sans attendre ». */
  readonly passer?: boolean;
};
export type Etat = Ecran | { readonly panne: Message };

export const DEMARRAGE: Ecran = { texte: "Démarrage de l'app…", part: null };
export const RETARD: Ecran = { ...DEMARRAGE, detail: "Le premier lancement d'une version est plus long : Windows vérifie ses fichiers." };
export const CONNEXION: Ecran = { texte: "Connexion à la base en ligne…", part: null };
/** La base de la machine (V5-70, V5-71) : à la première ouverture, et après une mise à jour. */
export const BASE_DU_POSTE = {
  "mise-a-niveau": { texte: "Préparation de tes parties sur cet ordinateur…", part: null },
  regles: { texte: "Installation des règles du jeu…", detail: "Une seule fois, puis quand elles changent.", part: null },
} satisfies Record<string, Ecran>;
export const OUVERTURE: Ecran = { texte: "Ouverture de tes mondes…", part: null };

/** Le temps que reste chaque illustration du carrousel, fondu compris. */
export const DUREE_D_UN_FOND_MS = 7000;

/** Un ordre neuf à chaque lancement (Fisher-Yates), sans répétition avant la fin du tour. */
export function melanger<T>(liste: readonly T[], hasard: () => number): T[] {
  const melangee = [...liste];
  for (let i = melangee.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    [melangee[i], melangee[j]] = [melangee[j]!, melangee[i]!];
  }
  return melangee;
}
