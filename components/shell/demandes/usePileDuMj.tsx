"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import PileDeDemandes from "@/components/shared/demande/PileDeDemandes";
import { creerPile, type DemandeDeTable, type PileDeLaTable } from "@/lib/ui/pileDeLaTable";

export interface PileDuMj {
  pile: PileDeLaTable;
  /** Tout ce qui attend une réponse, dans l'ordre de la pile. */
  demandes: readonly DemandeDeTable[];
  /** L'identifiant de la demande sous les yeux du MJ, ou `null` si la fenêtre est fermée. */
  ouverte: string | null;
  ouvrir: (id: string) => void;
  fenetre: ReactNode;
}

/**
 * V4-203 — la pile d'un outil du MJ : ses demandes se lisent en liste (« Répondre »), et s'ouvrent dans la fenêtre
 * commune quand IL le décide ; elle reste ouverte et passe à la suivante, pour répondre d'affilée aux sauvegardes
 * de dix monstres. Seule exception, `imposees` : une chute ouvre la fenêtre d'elle-même, une seule fois (V4-182).
 */
export function usePileDuMj(imposees: readonly string[] = []): PileDuMj {
  const [pile] = useState(() => creerPile());
  const { ouvertes, courante, suite } = useSyncExternalStore(pile.abonner, pile.lire, pile.lire);
  const [ouverteParLui, setOuverteParLui] = useState(false);
  /** Les demandes imposées déjà refermées par « Plus tard ». */
  const [rangees, setRangees] = useState<ReadonlySet<string>>(() => new Set());
  const vide = ouvertes.length === 0 && suite === null;
  // La fenêtre finie ne doit pas se rouvrir toute seule à la demande suivante.
  if (ouverteParLui && vide) setOuverteParLui(false);
  // Une chute résolue s'oublie : la même créature peut retomber de la même hauteur.
  if ([...rangees].some((id) => !imposees.includes(id))) setRangees(new Set([...rangees].filter((id) => imposees.includes(id))));
  const imposee = imposees.find((id) => !rangees.has(id) && ouvertes.some((d) => d.vue.id === id)) ?? null;
  if (imposee && !ouverteParLui) setOuverteParLui(true);
  useEffect(() => {
    if (imposee) pile.choisir(imposee);
  }, [pile, imposee]);
  useEffect(() => {
    pile.lueExpres(ouverteParLui);
    return () => pile.lueExpres(false);
  }, [pile, ouverteParLui]);

  const ouvrir = useCallback(
    (id: string) => {
      pile.fermerLaSuite();
      pile.choisir(id);
      setOuverteParLui(true);
    },
    [pile]
  );
  const fermer = () => {
    setRangees(new Set(imposees));
    setOuverteParLui(false);
  };
  return {
    pile,
    demandes: ouvertes,
    ouverte: ouverteParLui ? (courante?.vue.id ?? null) : null,
    ouvrir,
    fenetre: ouverteParLui && !vide ? <PileDeDemandes variante="modale" pile={pile} onFermer={fermer} /> : null,
  };
}
