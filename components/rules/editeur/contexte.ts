"use client";

import { createContext, useContext } from "react";
import type { BlocDeFiche } from "@/src/core/rules/editeurDeFiche";
import type { EntryType } from "@/src/core/schemas/rule-blocks";
import type { RuleEntrySummary } from "@/src/server/services/rules";

/**
 * V4-63 — ce que la coquille de l'éditeur de fiche partage avec les éditeurs
 * de bloc : les règles du monde (classes, états, sorts) lues une fois, le
 * passage sélectionné dans le texte de la règle (pour « Citer »), et les
 * autres blocs du brouillon (la montée en puissance lit le niveau du sort).
 */
export interface ContexteEditeurValeur {
  worldSlug: string;
  /** Le type de la fiche (V4-63, PR 5 : le bloc d'objet montre la rareté d'un objet magique, la capacité d'une monture). */
  entryType: EntryType;
  regles: readonly RuleEntrySummary[];
  selection: string | null;
  blocs: readonly BlocDeFiche[];
  /**
   * Écrit d'un coup plusieurs blocs voisins (`null` : le bloc s'enlève). Pour
   * un éditeur qui tient un groupe de blocs liés (« Ce que la règle fait » :
   * ressources, utilisations, lacunes, échecs forcés, modificateurs).
   */
  majBlocs: (changes: Readonly<Record<string, unknown>>) => void;
}

const Contexte = createContext<ContexteEditeurValeur | null>(null);
export const FournisseurEditeur = Contexte.Provider;

export function useContexteEditeur(): ContexteEditeurValeur {
  const c = useContext(Contexte);
  if (!c) throw new Error("useContexteEditeur hors de l'éditeur de fiche.");
  return c;
}

/** Ce que reçoit l'éditeur d'un bloc : sa donnée, et deux retours (la nouvelle donnée, ou ce qui l'empêche d'être valide). */
export interface PropsEditeurDeBloc {
  data: unknown;
  onChange: (data: unknown) => void;
  onErreurs: (erreurs: string[]) => void;
}
