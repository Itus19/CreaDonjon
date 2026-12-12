"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { VueCombatJoueur } from "@/lib/ui/combatJoueur";
import { useCombatJoueur } from "./useCombatJoueur";

/**
 * V4-163 — la vue du combat de la joueuse, tenue UNE fois pour toute la
 * coquille joueuse. Avant, seule la page Personnage écoutait le combat ; or la
 * barre du bas (l'entrée « Combat » et sa pastille) et la fenêtre « C'est ton
 * tour » doivent le savoir depuis n'importe quelle page. Le fournisseur monte
 * donc le seul canal temps réel de `useCombatJoueur` (docs/QUOTAS.md Q3) et le
 * partage ; la page Personnage le lit ici au lieu d'ouvrir le sien (le nombre
 * de canaux ne change pas). La vue initiale arrive avec le layout (C1).
 */

export interface ContexteCombatJoueuse {
  campaignId: string;
  /** La fiche qu'elle a réclamée (`null` : aucune, ni pastille ni fenêtre). */
  entityId: string | null;
  vue: VueCombatJoueur;
  relire: () => Promise<void>;
}

const Contexte = createContext<ContexteCombatJoueuse | null>(null);

export function FournisseurCombatJoueuse({
  campaignId,
  entityId,
  vueInitiale,
  children,
}: {
  campaignId: string;
  entityId: string | null;
  vueInitiale: VueCombatJoueur;
  children: ReactNode;
}) {
  const { vue, relire } = useCombatJoueur(campaignId, vueInitiale);
  const valeur = useMemo(() => ({ campaignId, entityId, vue, relire }), [campaignId, entityId, vue, relire]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

/** La vue partagée ; `null` hors de la coquille joueuse (ou sans campagne). */
export function useCombatJoueuse(): ContexteCombatJoueuse | null {
  return useContext(Contexte);
}
