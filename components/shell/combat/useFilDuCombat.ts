"use client";

import { useEffect, useRef, useState } from "react";
import type { FilItem } from "@/lib/solo/types";
import { lireFilDuCombat } from "@/lib/ui/filDuCombatApi";
import { recollerFil } from "@/lib/solo/recollerFil";

/**
 * V4-158 — le fil de la session pour l'onglet « Journal ». Il se lit quand
 * l'onglet est ouvert (`actif`), puis chaque fois que `cle` change (le tour, un
 * pas sur le plan : le même signal que le plan). Aucun sondage. Après la
 * première lecture, seule la fin du fil est relue (`apres`).
 */
export function useFilDuCombat(campaignId: string, actif: boolean, cle: string, debut: string | null, parDefaut: string): { items: FilItem[]; erreur: string | null } {
  const [items, setItems] = useState<FilItem[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const connus = useRef<FilItem[] | null>(null);

  useEffect(() => {
    if (!actif) return;
    let vivant = true;
    const apres = connus.current && connus.current.length > 0 ? Math.max(...connus.current.map((i) => i.seq)) : null;
    lireFilDuCombat(campaignId, apres, debut, parDefaut)
      .then(({ items: lus, depuis }) => {
        if (!vivant) return;
        const suite = recollerFil(connus.current, lus, depuis, apres !== null);
        connus.current = suite;
        setItems(suite);
        setErreur(null);
      })
      .catch((e: unknown) => {
        console.error("Fil du combat illisible", e);
        if (vivant) setErreur(e instanceof Error ? e.message : parDefaut);
      });
    return () => {
      vivant = false;
    };
  }, [campaignId, actif, cle, debut, parDefaut]);

  return { items, erreur };
}
