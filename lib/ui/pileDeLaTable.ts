import type { ReactNode } from "react";
import { ErreurDeReponse, estUnRefusDejaRepondu } from "./demandesDeReponse";
import type { ReponseChoisie, VueDeDemande } from "./demande";

/**
 * V4-203 — la pile des demandes de la table (specs/grammaire-des-mecaniques.md §2.1) : ce qui attend, ce qui a été
 * remis à plus tard, la réponse en route et ce qu'elle a donné. Chaque écran DÉPOSE ses demandes (sauvegardes,
 * fenêtres de jet, offres du combat…) ; une seule fenêtre les montre, dans l'ordre des rangs.
 *
 * Pur JavaScript, testé sans React : aucune requête ici (docs/CABLAGE.md), c'est `envoyer` qui appelle la route de
 * chaque genre, inchangée. Le serveur reste seul juge (règle 8) : la première réponse gagne, l'autre lit un refus.
 */

/** Ce qu'une réponse a donné, montré quelques secondes au-dessus de la demande suivante. */
export interface SuiteDeReponse {
  titre: string;
  lignes?: readonly string[];
  ton?: "reussite" | "echec";
  /** Un résultat qui se dessine (les dés de l'Initiative). */
  contenu?: ReactNode;
  onFermee?: () => void;
}

export interface DemandeDeTable {
  vue: VueDeDemande;
  /** Appelle la route ; lève une erreur au refus, avec le message à montrer. Rend ce qu'il y a à lire, ou rien. */
  envoyer: (reponse: ReponseChoisie) => Promise<SuiteDeReponse | null>;
  /** Ce qui s'écrit quand l'autre côté a répondu le premier. */
  dejaRepondu: string;
  note?: string;
  /** Ce que la carte propose se lit encore : la réponse attend. */
  enLecture?: boolean;
}

/** L'ordre de passage : un jet en suspens d'abord, puis ce qui tient un mouvement ou un événement, puis le reste. */
export const RANGS = { fenetre: 0, initiative: 1, offre: 2, chute: 3, sauvegarde: 4, vigilant: 5 } as const;
export type SourceDeDemandes = keyof typeof RANGS;

export interface EtatDeLaPile {
  ouvertes: readonly DemandeDeTable[];
  courante: DemandeDeTable | null;
  /** Remises à plus tard : elles attendent toujours, un bouton les rouvre. */
  ecartees: readonly DemandeDeTable[];
  occupe: boolean;
  /** L'erreur de la demande courante. */
  erreur: string | null;
  /** `n` : une suite nouvelle relance son décompte. */
  suite: (SuiteDeReponse & { n: number }) | null;
}

export interface PileDeLaTable {
  lire: () => EtatDeLaPile;
  abonner: (rappel: () => void) => () => void;
  /** La liste entière de cette source, à chaque changement ; `[]` quand elle s'en va. */
  deposer: (source: SourceDeDemandes, demandes: readonly DemandeDeTable[]) => void;
  choisir: (id: string) => void;
  plusTard: (id: string) => void;
  rouvrir: () => void;
  repondre: (id: string, reponse: ReponseChoisie) => Promise<void>;
  annoncer: (suite: SuiteDeReponse) => void;
  fermerLaSuite: () => void;
  /** Le MJ a ouvert la fenêtre : si la demande qu'il lit s'en va sans lui, elle dit pourquoi au lieu de disparaître. */
  lueExpres: (oui: boolean) => void;
}

export function creerPile(): PileDeLaTable {
  const parSource = new Map<SourceDeDemandes, readonly DemandeDeTable[]>();
  const abonnes = new Set<() => void>();
  let ecartees = new Set<string>();
  let repondues = new Set<string>();
  let choisie: string | null = null;
  let enRoute: string | null = null;
  let erreur: { id: string; texte: string } | null = null;
  let suite: EtatDeLaPile["suite"] = null;
  let numero = 0;
  let expres = false;
  let etat: EtatDeLaPile = { ouvertes: [], courante: null, ecartees: [], occupe: false, erreur: null, suite: null };

  const toutes = () => [...parSource].sort(([a], [b]) => RANGS[a] - RANGS[b]).flatMap(([, liste]) => liste);
  const publier = () => {
    const restantes = toutes().filter((d) => !repondues.has(d.vue.id));
    const ouvertes = restantes.filter((d) => !ecartees.has(d.vue.id));
    const courante = ouvertes.find((d) => d.vue.id === choisie) ?? ouvertes[0] ?? null;
    etat = {
      ouvertes,
      courante,
      ecartees: restantes.filter((d) => ecartees.has(d.vue.id)),
      occupe: enRoute !== null,
      erreur: erreur && erreur.id === courante?.vue.id ? erreur.texte : null,
      suite,
    };
    for (const f of [...abonnes]) f();
  };
  const annoncer = (s: SuiteDeReponse) => {
    suite?.onFermee?.();
    suite = { ...s, n: ++numero };
  };

  return {
    lire: () => etat,
    abonner: (rappel) => {
      abonnes.add(rappel);
      return () => {
        abonnes.delete(rappel);
      };
    },
    deposer: (source, demandes) => {
      if (demandes.length === 0 && !parSource.get(source)?.length) return;
      const lue = etat.courante;
      parSource.set(source, demandes);
      const ids = new Set(toutes().map((d) => d.vue.id));
      // Une demande partie puis revenue (au round suivant) est une demande nouvelle.
      ecartees = new Set([...ecartees].filter((id) => ids.has(id)));
      repondues = new Set([...repondues].filter((id) => ids.has(id)));
      if (expres && lue && enRoute === null && !ids.has(lue.vue.id)) annoncer({ titre: lue.dejaRepondu });
      publier();
    },
    choisir: (id) => {
      choisie = id;
      publier();
    },
    plusTard: (id) => {
      ecartees = new Set(ecartees).add(id);
      publier();
    },
    rouvrir: () => {
      ecartees = new Set();
      publier();
    },
    repondre: async (id, reponse) => {
      const demande = toutes().find((d) => d.vue.id === id);
      if (!demande || demande.enLecture || enRoute !== null) return;
      enRoute = id;
      erreur = null;
      publier();
      try {
        const donne = await demande.envoyer(reponse);
        // Qui a choisi une demande enchaîne sur la suivante du même genre : dix sauvegardes de monstres d'affilée.
        if (choisie === id) {
          const { ouvertes } = etat;
          const rang = ouvertes.findIndex((d) => d.vue.id === id);
          const suivantes = [...ouvertes.slice(rang + 1), ...ouvertes.slice(0, Math.max(rang, 0))];
          choisie = suivantes.find((d) => d.vue.genre === demande.vue.genre)?.vue.id ?? null;
        }
        repondues = new Set(repondues).add(id);
        if (donne) annoncer(donne);
      } catch (e) {
        if (e instanceof ErreurDeReponse && estUnRefusDejaRepondu(e.statut)) {
          repondues = new Set(repondues).add(id);
          annoncer({ titre: demande.dejaRepondu });
        } else {
          console.error("Réponse à une demande en échec", e);
          erreur = { id, texte: e instanceof Error ? e.message : String(e) };
        }
      } finally {
        enRoute = null;
        // Déjà retirée par le temps réel pendant l'envoi : rien à cacher la prochaine fois qu'elle revient.
        if (!toutes().some((d) => d.vue.id === id)) repondues.delete(id);
        publier();
      }
    },
    annoncer: (s) => {
      annoncer(s);
      publier();
    },
    fermerLaSuite: () => {
      const fermee = suite;
      suite = null;
      publier();
      fermee?.onFermee?.();
    },
    lueExpres: (oui) => {
      expres = oui;
    },
  };
}

/** La pile de la page : celle des demandes qui s'ouvrent d'elles-mêmes (la joueuse, et les jets en suspens chez le MJ). */
export const pileDeLaPage = creerPile();
