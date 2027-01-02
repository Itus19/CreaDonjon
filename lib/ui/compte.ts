import type { ReglesSurLaMachine } from "@/lib/ui/copieDesRegles";
import type { VersionPubliee } from "@/src/core/poste/versionPubliee";
import { repartirMondes, type MondeAccueil } from "@/lib/ui/accueil";

/**
 * La page Compte (V3.1-80) : ce que le serveur lui donne avec la page
 * (docs/CABLAGE.md, C1), et sa logique pure. Le numéro (`handleTag`) n'est
 * envoyé qu'ici : il n'apparaît qu'en Identité.
 */
export interface DonneesCompte {
  displayName: string;
  /** Le nom de connexion et son numéro (comptes « tag ») ; `null` pour un compte à email sans nom de connexion. */
  handle: { name: string; tag: string } | null;
  /** L'email réel ; `null` pour un compte sans email (adresse synthétique, jamais montrée). */
  email: string | null;
  /** Le lien d'invitation par lequel on a rejoint ; `null` si l'on n'a pas rejoint par un lien. */
  invite: { id: string; hasPassword: boolean } | null;
  locale: "fr" | "en";
  /** Les mondes dont on est propriétaire, supprimés avec le compte. */
  mondesPossedes: string[];
  contexte: { mene: number; joue: number; solo: number };
  /** V4-7 : l'app à installer ; `null` quand rien n'est à proposer à cette personne. */
  appAInstaller: VersionPubliee | null;
  /** V5-72 : la page vient de la base de la machine ; le nom, le mot de passe et la suppression du compte se font en ligne. */
  surLaMachine: boolean;
  /** V5-73 : ses règles copiées sur cette machine ; `null` ailleurs que sur la machine. */
  reglesDeLaTable: ReglesSurLaMachine | null;
}

export function compteDuContexte(mondes: MondeAccueil[]): DonneesCompte["contexte"] {
  const { jeMene, jeJoue, enSolo } = repartirMondes(mondes);
  return { mene: jeMene.length, joue: jeJoue.length, solo: enSolo.length };
}

/**
 * V4-7 — l'app installée sert à mener une table ou à jouer en solo : qui joue
 * seulement à la table d'une autre personne reste dans son navigateur. Sur un
 * poste, elle est déjà là et se met à jour seule.
 */
export function proposerLApp(contexte: DonneesCompte["contexte"], surUnPoste: boolean): boolean {
  return !surUnPoste && (contexte.mene > 0 || contexte.solo > 0);
}

export type SectionCompte = "identite" | "connexion" | "ia" | "regles" | "app" | "invitation" | "apparence" | "langue" | "suppression";

/** Les sections dans l'ordre décidé ; « Mon lien d'invitation » seulement pour qui a rejoint par un lien, « L'app sur ton ordinateur » seulement s'il y en a une à proposer. */
export function sectionsCompte(params: { aRejointParUnLien: boolean; avecApp: boolean; surLaMachine?: boolean }): SectionCompte[] {
  // V3.1-224 : « Mon fournisseur d'IA » juste après la connexion — c'est un réglage du compte, pas un goût d'affichage.
  const toutes: SectionCompte[] = ["identite", "connexion", "ia", "regles", "app", "invitation", "apparence", "langue", "suppression"];
  return toutes.filter((s) => (s !== "invitation" || params.aRejointParUnLien) && (s !== "app" || params.avecApp) && (s !== "regles" || params.surLaMachine === true) && !(params.surLaMachine && (s === "connexion" || s === "suppression")));
}
