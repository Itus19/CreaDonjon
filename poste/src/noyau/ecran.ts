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
export const OUVERTURE: Ecran = { texte: "Ouverture de tes mondes…", part: null };

/** Les illustrations de l'app assez sombres en bas pour porter le texte. */
export const FONDS = ["Artwork_E.webp", "Artwork_E (1).webp", "Artwork_K.webp", "Artwork_I (1).webp", "bibliotheque.webp"] as const;
