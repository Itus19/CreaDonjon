/**
 * Attendre que le serveur de l'app réponde. Au premier lancement, l'antivirus
 * lit chaque fichier avant de le laisser ouvrir : sur une machine chargée, la
 * première page peut prendre plus d'une minute. Tant que le serveur vit, on
 * attend, et on le dit ; abandonner trop tôt perd tout ce qui est déjà lu.
 */
export type Attente = {
  /** Demande la première page. Rend son statut, ou échoue. */
  readonly demander: (delaiMs: number) => Promise<number>;
  readonly enVie: () => boolean;
  readonly noter: (texte: string) => void;
  /** Appelée une fois, quand le démarrage dure. */
  readonly auRetard: () => void;
  readonly maintenant?: () => number;
  readonly dormir?: (ms: number) => Promise<void>;
};

export const RETARD_MS = 12_000;
export const LIMITE_MS = 5 * 60_000;
/** Une demande interrompue recommence de zéro : on lui laisse le temps d'aboutir. */
export const DELAI_PAR_DEMANDE_MS = 2 * 60_000;

export type Issue = "prete" | "arrete" | "trop-long";

export async function attendreLeServeur({ demander, enVie, noter, auRetard, maintenant = Date.now, dormir = (ms) => new Promise((r) => setTimeout(r, ms)) }: Attente): Promise<Issue> {
  const debut = maintenant();
  const minuteur = setTimeout(auRetard, RETARD_MS);
  let derniere = "";
  try {
    while (maintenant() - debut < LIMITE_MS) {
      if (!enVie()) return "arrete";
      let raison: string;
      try {
        const statut = await demander(Math.min(DELAI_PAR_DEMANDE_MS, LIMITE_MS - (maintenant() - debut)));
        if (statut < 500) return "prete";
        raison = `la première page répond ${statut}`;
      } catch (erreur) {
        const cause = erreur instanceof Error && erreur.cause instanceof Error ? erreur.cause : erreur;
        raison = cause instanceof Error ? `${cause.name} ${cause.message}` : String(cause);
      }
      // La même raison toutes les 100 ms n'apprend rien : on ne note que ce qui change.
      if (raison !== derniere) noter(`serveur, après ${Math.round((maintenant() - debut) / 1000)} s : ${raison}`);
      derniere = raison;
      await dormir(100);
    }
    return enVie() ? "trop-long" : "arrete";
  } finally {
    clearTimeout(minuteur);
  }
}
