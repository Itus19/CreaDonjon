"use client";

import { createContext, useContext } from "react";
import type { PendingRequest } from "@/lib/solo/types";
import type { GameTime } from "@/src/core/rules/scene";
import type { JaugesBande } from "@/lib/ui/solo";

/**
 * V3.1-36 — Ce que la coquille solo (`SoloShell`) et ses colonnes se disent.
 *
 * Les colonnes sont des arbres React voisins, posés par la page serveur : la
 * coquille ne peut pas leur passer de fonction ni de prop calculée. Ce contexte
 * porte les deux seuls échanges nécessaires :
 * - vers la fiche : « tu es repliée en bande » (`replie`, ordinateur seulement) ;
 * - depuis la fiche : ses jauges (`publier`), que la bande du Jeu, sur
 *   téléphone, relit — la fiche reste l'UNIQUE endroit qui charge et sonde
 *   la feuille du personnage (un seul sondage, docs/QUOTAS.md) ;
 * - la demande en cours (`demande`) : la fiche la publie à chaque réponse
 *   de son sondage, la barre d'intention la pose dès que le serveur la rend
 *   (`definirDemande`). Le Jeu ne sonde plus `/sheet` lui-même : deux
 *   sondages de la même route toutes les 4 s doublaient la charge ;
 * - `rechargerFiche` : après un geste du Jeu (tour encaissé, conséquence
 *   appliquée), la fiche se recharge tout de suite au lieu d'attendre son
 *   prochain tick. La fiche s'y inscrit (`inscrireRecharge`).
 * - V3.2-12 — l'onglet du Monde (`ongletMonde`) : il vit ici, et non dans
 *   `ColonneMonde`, parce que la bande du Monde replié rouvre le volet SUR un
 *   onglet (`deplierMonde`) alors qu'elle est un arbre voisin de la colonne.
 * - V3.2-14 — `interlocuteur` : le nom du PNJ qui a parlé au dernier tour,
 *   publié par le Jeu (il lit le fil), relu par la bande du Monde (halo).
 * - ADR 0120 (V3.2-56) — `voletDeJeu` : la colonne gauche est le volet de
 *   consultation, commandé par le rail de jeu ; le Monde y perd ses onglets.
 * - `heure` : l'heure de jeu rendue par le dernier tour (V3.2-18). Le bandeau
 *   est rendu par la page serveur et ne se recharge pas après un tour ; la
 *   barre d'intention pose l'heure ici (`definirHeure`), le bandeau la relit
 *   (`HeureScene`). `null` : aucun tour depuis l'ouverture, l'heure de la
 *   page fait foi.
 * - V3.2-214 — `sceneOuverte` : le bouton « Scène » du bandeau (rendu par la
 *   page serveur) ouvre le changement de scène, que le Jeu affiche.
 */
export type OngletMonde = "wiki" | "quetes" | "presents" | "regles" | "changements" | "carte" | "plan" | "notes" | "reglages" | "combat" | "reputation";

interface SoloContexteValeur {
  replie: boolean;
  jauges: JaugesBande | null;
  publier: (jauges: JaugesBande | null) => void;
  demande: PendingRequest | null;
  definirDemande: (demande: PendingRequest | null) => void;
  rechargerFiche: () => void;
  inscrireRecharge: (recharger: (() => void) | null) => void;
  ongletMonde: OngletMonde;
  choisirOngletMonde: (onglet: OngletMonde) => void;
  /** Déplie le Monde (s'il est replié) et l'ouvre sur cet onglet. */
  deplierMonde: (onglet: OngletMonde) => void;
  interlocuteur: string | null;
  definirInterlocuteur: (nom: string | null) => void;
  heure: GameTime | null;
  definirHeure: (heure: GameTime) => void;
  voletDeJeu: boolean;
  /** ADR 0120 (V3.2-60) : ouvre le volet sur une personne présente (identifiant de fiche ou d'esquisse). */
  ouvrirPersonne: (id: string) => void;
  /** V3.2-67 : le combat en cours (identifiant), relu par le fil ; `null` hors combat. */
  combatActif: string | null;
  /** V3.2-67 : le dernier élément du fil pendant un combat, pour relire le volet Combat quand un tour s'y ajoute. */
  repereCombat: number | null;
  definirCombat: (combatId: string | null, repere: number | null) => void;
  /** V3.2-214 : le changement de scène à la main (outil du MJ), ouvert par le bouton du bandeau, montré par le Jeu. */
  sceneOuverte: boolean;
  basculerScene: (ouverte?: boolean) => void;
}

const SoloContexte = createContext<SoloContexteValeur>({
  replie: false,
  jauges: null,
  publier: () => {},
  demande: null,
  definirDemande: () => {},
  rechargerFiche: () => {},
  inscrireRecharge: () => {},
  ongletMonde: "wiki",
  choisirOngletMonde: () => {},
  deplierMonde: () => {},
  interlocuteur: null,
  definirInterlocuteur: () => {},
  heure: null,
  definirHeure: () => {},
  voletDeJeu: false,
  ouvrirPersonne: () => {},
  combatActif: null,
  repereCombat: null,
  definirCombat: () => {},
  sceneOuverte: false,
  basculerScene: () => {},
});

export const SoloContexteProvider = SoloContexte.Provider;

export function useSoloContexte(): SoloContexteValeur {
  return useContext(SoloContexte);
}
