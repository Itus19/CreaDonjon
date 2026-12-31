import type { Ecran } from "./ecran";

/**
 * V4-6, ADR 0189 et 0217 — la mise à jour, avant d'ouvrir le jeu : chercher,
 * télécharger, installer, sans question. Le téléchargement et la vérification
 * du fichier sont faits par `electron-updater` ; ici, l'ordre des gestes et ce
 * que l'écran de démarrage en dit, purs.
 *
 * Rien n'empêche jamais d'ouvrir : sans réponse, sur un échec, ou si la
 * personne préfère jouer, l'app s'ouvre dans sa version actuelle.
 */
/**
 * Sans Internet, l'échec est immédiat. Ce délai sert au réseau qui se tait et à
 * la machine lente : juste après l'ouverture, la première demande peut prendre
 * plus de trois secondes à elle seule. « Jouer sans attendre » l'écourte.
 */
export const DELAI_DE_REPONSE_MS = 15_000;

export type Avance = { readonly pourcent: number; readonly recus: number; readonly total: number };
export type Issue = { readonly suite: "ouvrir" | "installe"; readonly avis?: string };

export type Outils = {
  /** La version plus récente, ou rien : à jour, hors ligne, ou GitHub se tait. */
  readonly chercher: () => Promise<string | null>;
  readonly telecharger: (avancer: (avance: Avance) => void) => Promise<void>;
  /** Ferme l'app, la remplace et la rouvre. */
  readonly installer: () => Promise<void>;
  readonly montrer: (ecran: Ecran) => Promise<void>;
  /** Tenue quand la personne choisit « Jouer sans attendre ». */
  readonly passer: Promise<void>;
  /** La dernière version que ce poste a essayé d'installer. */
  readonly tentee: string | null;
  readonly retenir: (version: string) => void;
};

export const RECHERCHE: Ecran = { texte: "Recherche d'une nouvelle version…", part: null, passer: true };

export function telechargement(version: string, avance: Avance | null): Ecran {
  const mo = (octets: number) => Math.round(octets / 1e6);
  return {
    texte: `Téléchargement de la version ${version}`,
    detail: avance && avance.total > 0 ? `${mo(avance.recus)} Mo sur ${mo(avance.total)}` : undefined,
    part: avance ? Math.min(1, Math.max(0, avance.pourcent / 100)) : null,
    passer: true,
  };
}

export function installation(version: string): Ecran {
  return { texte: `Installation de la version ${version}`, detail: "La fenêtre se ferme, puis l'app se rouvre seule d'ici une à deux minutes.", part: 1 };
}

export async function mettreAJour(o: Outils): Promise<Issue> {
  await o.montrer(RECHERCHE);
  const version = await Promise.race([o.chercher(), o.passer.then(() => null)]);
  if (!version) return { suite: "ouvrir" };
  // Déjà installée, et pourtant pas en place : recommencer tournerait en rond à chaque lancement.
  if (version === o.tentee) return { suite: "ouvrir", avis: `La version ${version} n'a pas pu s'installer. L'app essaiera la suivante.` };

  let passee = false;
  await o.montrer(telechargement(version, null));
  const arrivee = o
    .telecharger((avance) => {
      // catch-attendu : la fenêtre peut se fermer entre deux avancées ; l'affichage seul est perdu.
      if (!passee) o.montrer(telechargement(version, avance)).catch(() => undefined);
    })
    .then(
      () => "arrivee" as const,
      // catch-attendu : déjà au journal, par l'écouteur d'erreur d'`electron-updater`.
      () => "echec" as const,
    );
  const issue = await Promise.race([arrivee, o.passer.then(() => "passee" as const)]);
  passee = true;
  // Le téléchargement continue derrière le jeu, et s'installe à la fermeture.
  if (issue === "passee") return { suite: "ouvrir" };
  if (issue === "echec") return { suite: "ouvrir", avis: "La mise à jour n'a pas abouti. L'app réessaiera au prochain lancement." };

  o.retenir(version);
  await o.montrer(installation(version));
  await o.installer();
  return { suite: "installe" };
}
