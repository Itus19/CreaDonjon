"use client";

import { useMemo, useState } from "react";
import { lireObstacles, memesObstacles, peindreCase, type OutilDePeinture } from "@/lib/ui/obstaclesPlan";
import type { Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import type { OutilDeLEcran } from "./plan/outilDuPlan";

/**
 * V4-161 : la peinture des obstacles du MJ, partagée par l'écran de bataille et le plan du petit écran (mode Plan).
 * `brouillon` n'existe qu'en peinture ; quitter sans « Terminé » le jette, le plan redevient celui du serveur.
 * Rend les trois props de `PlanCombat` : `obstacles`, `onObstacles`, et `outil` pendant la peinture.
 */
export function usePeintureDesObstacles(brutes: unknown, enregistrer: (obstacles: readonly Obstacle[]) => Promise<void>, erreurParDefaut: string): { obstacles: Obstacle[]; onObstacles: () => void; outil?: OutilDeLEcran } {
  const posees = useMemo(() => lireObstacles(brutes), [brutes]);
  const [brouillon, setBrouillon] = useState<Obstacle[] | null>(null);
  const [outil, setOutil] = useState<OutilDePeinture>("wall");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function terminer() {
    if (brouillon === null) return;
    if (memesObstacles(brouillon, posees)) {
      setBrouillon(null);
      return;
    }
    setOccupe(true);
    setErreur(null);
    try {
      await enregistrer(brouillon);
      setBrouillon(null);
    } catch (e) {
      console.error("Enregistrement des obstacles en échec", e);
      setErreur(e instanceof Error ? e.message : erreurParDefaut);
    } finally {
      setOccupe(false);
    }
  }

  return {
    obstacles: brouillon ?? posees,
    onObstacles: () => {
      setErreur(null);
      setBrouillon([...posees]);
    },
    ...(brouillon !== null
      ? {
          outil: {
            genre: "obstacles" as const,
            outil,
            onOutil: setOutil,
            onPeindre: (c: number, r: number) => setBrouillon((b) => (b === null ? b : peindreCase(b, c, r, outil))),
            onTermine: () => void terminer(),
            onAnnuler: () => {
              setBrouillon(null);
              setErreur(null);
            },
            occupe,
            erreur,
          },
        }
      : {}),
  };
}
