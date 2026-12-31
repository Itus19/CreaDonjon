"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DemandeDeCalcul, MessageDAvancement } from "@/src/core/worldgen/history/calculEnFond";
import { suivre } from "./friseDuCalcul";
import { calculerLHistoire, CalculAnnule, type CalculEnCours } from "./calculerLHistoire";

/**
 * V3.2-197 — le calcul de l'histoire vu d'un écran : `lancer` rend le monde
 * importable, ou `null` s'il a été annulé ; `avancements` alimente la frise.
 * Quitter l'écran annule le calcul en cours (rien n'est écrit).
 */
export function useCalculDeLHistoire() {
  const [avancements, setAvancements] = useState<MessageDAvancement[]>([]);
  const [enCours, setEnCours] = useState(false);
  const calcul = useRef<CalculEnCours | null>(null);

  const annuler = useCallback(() => {
    calcul.current?.annuler();
    calcul.current = null;
  }, []);

  useEffect(() => annuler, [annuler]);

  const lancer = useCallback(
    async (demande: DemandeDeCalcul) => {
      annuler();
      setAvancements([]);
      setEnCours(true);
      const c = calculerLHistoire(demande, (m) => setAvancements((avant) => suivre(avant, m)));
      calcul.current = c;
      try {
        return await c.resultat;
      } catch (e) {
        if (e instanceof CalculAnnule) return null;
        throw e;
      } finally {
        // Un calcul relancé entre-temps garde son état : seul le dernier dit qu'il est fini.
        if (calcul.current === c || calcul.current === null) {
          calcul.current = null;
          setEnCours(false);
        }
      }
    },
    [annuler]
  );

  return { lancer, annuler, avancements, enCours };
}
