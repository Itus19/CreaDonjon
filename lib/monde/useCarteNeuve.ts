"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ApercuDeCarte } from "@/src/core/worldgen/azgaar/apercu";
import type { ReglagesDeCarte } from "./reglagesDeCarte";

/**
 * V4-245 — la carte d'un monde neuf vue d'un écran : `generer` la tire d'une
 * graine dans le navigateur (V4-244). Rien n'est écrit en base. Un nouveau
 * tirage ou le départ de l'écran arrête le précédent.
 */
export type CarteNeuve =
  | { phase: "rien" }
  | { phase: "attente"; graine: number }
  | { phase: "prete"; graine: number; reglages: ReglagesDeCarte; json: unknown; apercu: ApercuDeCarte }
  | { phase: "echec"; graine: number };

export function useCarteNeuve() {
  const [carte, setCarte] = useState<CarteNeuve>({ phase: "rien" });
  const enCours = useRef<AbortController | null>(null);

  const arreter = useCallback(() => {
    enCours.current?.abort();
    enCours.current = null;
  }, []);
  useEffect(() => arreter, [arreter]);

  const generer = useCallback(
    async (graine: number, reglages: ReglagesDeCarte): Promise<ApercuDeCarte | null> => {
      arreter();
      const tirage = new AbortController();
      enCours.current = tirage;
      setCarte({ phase: "attente", graine });
      try {
        // Chargés à la demande : l'écran s'ouvre sans eux.
        const [{ genererLaCarte }, { apercuDeLaCarte }] = await Promise.all([import("./genererLaCarte"), import("@/src/core/worldgen/azgaar/apercu")]);
        const json = await genererLaCarte({ graine, reglages, signal: tirage.signal });
        const apercu = apercuDeLaCarte(json);
        if (tirage.signal.aborted) return null;
        setCarte({ phase: "prete", graine, reglages, json, apercu });
        return apercu;
      } catch (e) {
        if (tirage.signal.aborted) return null;
        console.error("Carte non générée", e);
        setCarte({ phase: "echec", graine });
        return null;
      }
    },
    [arreter]
  );

  const annuler = useCallback(() => {
    arreter();
    setCarte((avant) => (avant.phase === "attente" ? { phase: "rien" } : avant));
  }, [arreter]);

  return { carte, generer, annuler };
}
