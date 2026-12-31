"use client";

import { useEffect, useState } from "react";
import type { EspeceDePeuple } from "@/src/core/worldgen/longevite";
import { chargerLesEspeces } from "./especes";

/**
 * V4-419 — les espèces du jeu de règles choisi, lues une fois par ruleset tant
 * que l'écran est ouvert, et seulement quand le départ a des peuples (`actif`).
 * `null` : pas encore lues.
 */
export function useEspeces(rulesetId: string, actif: boolean): EspeceDePeuple[] | null {
  const [lues, setLues] = useState<Readonly<Record<string, EspeceDePeuple[]>>>({});
  const manque = actif && rulesetId !== "" && lues[rulesetId] === undefined;
  useEffect(() => {
    if (!manque) return;
    let parti = false;
    void chargerLesEspeces(rulesetId).then((especes) => {
      if (!parti) setLues((avant) => ({ ...avant, [rulesetId]: especes }));
    });
    return () => {
      parti = true;
    };
  }, [manque, rulesetId]);
  return lues[rulesetId] ?? null;
}
