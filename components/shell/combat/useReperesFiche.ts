"use client";

import { useEffect, useState } from "react";
import type { ReperesFiche } from "@/lib/ui/ecranJoueuse";

/**
 * V4-163 — la classe d'armure et la vitesse de son personnage, tirées de la fiche
 * que la page calcule déjà (promesse partie avec elle, ADR 0056). Aucune lecture
 * ici. `null` d'ici l'arrivée de la promesse, ou si elle échoue : l'écran montre
 * alors un bouclier creux, jamais une valeur provisoire fausse (docs/CABLAGE.md C6).
 */
export function useReperesFiche(promesse: Promise<ReperesFiche | null> | null): ReperesFiche | null {
  const [reperes, setReperes] = useState<ReperesFiche | null>(null);
  useEffect(() => {
    let vivant = true;
    void promesse?.then((r) => {
      if (vivant) setReperes(r);
    });
    return () => {
      vivant = false;
    };
  }, [promesse]);
  return reperes;
}
