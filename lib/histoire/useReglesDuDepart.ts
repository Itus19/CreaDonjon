"use client";

import { useEffect, useState } from "react";
import { chargerLesRegles, type ReglesDuDepart } from "./especes";

/**
 * V4-419, V4-417 — les espèces et le profil du jeu de règles choisi, lus une
 * fois par ruleset tant que l'écran est ouvert, et seulement quand le départ a
 * des peuples (`actif`). `null` : pas encore lus.
 */
export function useReglesDuDepart(rulesetId: string, actif: boolean): ReglesDuDepart | null {
  const [lues, setLues] = useState<Readonly<Record<string, ReglesDuDepart>>>({});
  const manque = actif && rulesetId !== "" && lues[rulesetId] === undefined;
  useEffect(() => {
    if (!manque) return;
    let parti = false;
    void chargerLesRegles(rulesetId).then((regles) => {
      if (!parti) setLues((avant) => ({ ...avant, [rulesetId]: regles }));
    });
    return () => {
      parti = true;
    };
  }, [manque, rulesetId]);
  return lues[rulesetId] ?? null;
}
