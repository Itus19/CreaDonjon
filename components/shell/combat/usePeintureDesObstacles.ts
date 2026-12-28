"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { OUTILS_DE_PEINTURE, lireObstacles, memesObstacles, peindreCase, type OutilDePeinture } from "@/lib/ui/obstaclesPlan";
import { bilanDePeinture } from "@/lib/ui/plan/peinture";
import type { Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import type { PeintureDuPlan } from "./plan/outilDuPlan";

const LIBELLE: Record<OutilDePeinture, string> = { wall: "wall", three_quarters: "troisQuarts", half: "moitie", difficult: "difficile", water: "eau", sheer: "paroi", void: "vide", low: "bas", high: "haut", erase: "gomme" };

/**
 * V4-161 : la peinture des obstacles du MJ, partagée par l'écran de bataille et le plan du petit écran (mode Plan).
 * `brouillon` n'existe qu'en peinture ; quitter sans « Valider » le jette, le plan redevient celui du serveur.
 * Rend les trois props de `PlanCombat` : `obstacles`, `onTerrain`, et `outil` pendant la peinture (V4-210).
 */
export function usePeintureDesObstacles(brutes: unknown, enregistrer: (obstacles: readonly Obstacle[]) => Promise<void>, erreurParDefaut: string): { obstacles: Obstacle[]; onTerrain: () => void; outil?: PeintureDuPlan } {
  const t = useTranslations("planCombat");
  const posees = useMemo(() => lireObstacles(brutes), [brutes]);
  const [brouillon, setBrouillon] = useState<Obstacle[] | null>(null);
  const [pinceau, setPinceau] = useState<OutilDePeinture>("wall");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  function fermer() {
    setBrouillon(null);
    setErreur(null);
  }

  async function valider() {
    if (brouillon === null) return;
    if (memesObstacles(brouillon, posees)) return fermer();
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
    onTerrain: () => {
      setErreur(null);
      setBrouillon([...posees]);
    },
    ...(brouillon !== null
      ? {
          outil: {
            genre: "terrain" as const,
            pinceaux: OUTILS_DE_PEINTURE.map((o) => ({ id: o, nom: t(`obstacles.outil.${LIBELLE[o]}`) })),
            pinceauId: pinceau,
            onPinceau: (id: string) => {
              const choisi = OUTILS_DE_PEINTURE.find((o) => o === id);
              if (choisi) setPinceau(choisi);
            },
            onPeindre: (c: number, r: number) => setBrouillon((b) => (b === null ? b : peindreCase(b, c, r, pinceau))),
            bilan: bilanDePeinture(posees, brouillon),
            onValider: () => void valider(),
            onAnnuler: fermer,
            occupe,
            erreur,
          },
        }
      : {}),
  };
}
