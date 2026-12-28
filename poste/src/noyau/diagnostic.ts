import { questionAuTemoin, temoinAbsent, type Temoin } from "./temoins";

/**
 * V4-5 — ce qui empêche de jouer, vérifié pendant que le serveur démarre.
 * Une panne se dit en une phrase, avec le geste qui la répare.
 */
export type Etat = "prete" | "sans-internet" | "base-injoignable" | "base-ancienne";
export type Panne = Exclude<Etat, "prete"> | "serveur" | "fenetre";
export type Message = { readonly titre: string; readonly phrase: string; readonly continuer: boolean };

export const MESSAGES: Readonly<Record<Panne, Message>> = {
  "sans-internet": {
    titre: "Pas de connexion à Internet",
    phrase: "Tes mondes sont en ligne : vérifie ta connexion, puis réessaie.",
    continuer: false,
  },
  "base-injoignable": {
    titre: "La base en ligne ne répond pas",
    phrase: "Internet marche, mais pas la base où vivent tes mondes. Réessaie dans quelques minutes.",
    continuer: false,
  },
  "base-ancienne": {
    titre: "La base en ligne est plus ancienne que l'app",
    phrase: "Une mise à jour de la base n'a pas encore été appliquée. Tu peux continuer, mais certains écrans risquent d'échouer.",
    continuer: true,
  },
  serveur: {
    titre: "L'app n'a pas pu démarrer",
    phrase: "Réessaie. Si cela recommence, le journal dit ce qui a coincé.",
    continuer: false,
  },
  fenetre: {
    titre: "La fenêtre s'est arrêtée",
    phrase: "Rien n'est perdu : tes mondes sont enregistrés en ligne. Réessaie pour y revenir.",
    continuer: false,
  },
};

type Base = { readonly url: string; readonly clePublique: string };
type Appel = (adresse: string, options: { headers?: Record<string, string>; method?: string; signal: AbortSignal }) => Promise<{ status: number; json(): Promise<unknown> }>;

/** Une requête par témoin, sans lire une seule ligne : huit réponses vides par démarrage (docs/QUOTAS.md). */
export async function verifierLaBase(appeler: Appel, base: Base, portail: string, temoins: readonly Temoin[], delaiMs = 8000): Promise<{ etat: Etat; manquants: Temoin[] }> {
  const signal = AbortSignal.timeout(delaiMs);
  const demander = async (temoin: Temoin) => {
    const reponse = await appeler(base.url + questionAuTemoin(temoin), { headers: { apikey: base.clePublique }, signal });
    // Un projet en pause ou en panne répond 5xx, sans dire si la table existe.
    if (reponse.status >= 500) throw new Error(`base ${reponse.status}`);
    if (reponse.status < 400) return false;
    return temoinAbsent(reponse.status, await reponse.json());
  };
  try {
    const absents = await Promise.all(temoins.map(demander));
    const manquants = temoins.filter((_, i) => absents[i]);
    return { etat: manquants.length > 0 ? "base-ancienne" : "prete", manquants };
  } catch {
    // catch-attendu : la base n'a pas répondu ; le portail dit si c'est elle ou Internet.
    const internet = await appeler(portail, { method: "HEAD", signal: AbortSignal.timeout(4000) }).then(
      () => true,
      () => false,
    );
    return { etat: internet ? "base-injoignable" : "sans-internet", manquants: [] };
  }
}
