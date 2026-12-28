"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { resumeMouvement, type JetonPlan, type MouvementRecu, type Point, type Surcharge } from "@/lib/ui/planCombat";
import type { CorpsDeMur } from "@/lib/ui/planCombatApi";

export interface MouvementDuTour {
  id: string;
  nom: string;
  deplace: number;
  vitesse: number;
  depasse: boolean;
}

/**
 * V4-208 — ce que le plan envoie : un jeton déplacé (UNE requête, au lâcher, docs/QUOTAS.md) et un mur posé ou
 * retourné, avec le message d'un refus. Le jeton se montre tout de suite où on l'a lâché (`surcharges`).
 */
export function useEnvoisDuPlan({ jetons, onDeplacer, onMur, actifId }: { jetons: readonly JetonPlan[]; onDeplacer?: (id: string, position: Point | null) => Promise<MouvementRecu | null>; onMur?: (corps: CorpsDeMur) => Promise<void>; actifId: string | null }) {
  const t = useTranslations("planCombat");
  const [surcharges, setSurcharges] = useState<Record<string, Surcharge>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [mouvement, setMouvement] = useState<MouvementDuTour | null>(null);

  // Le mouvement lu vaut pour le tour d'une créature : il s'efface quand la main passe à une autre.
  const [actifVu, setActifVu] = useState(actifId);
  if (actifVu !== actifId) {
    setActifVu(actifId);
    setMouvement(null);
  }

  // « Tout ranger » enchaîne les requêtes : chacune part de la position la plus récente, pas de celle du clic.
  const jetonsRef = useRef<readonly JetonPlan[]>(jetons);
  useEffect(() => {
    jetonsRef.current = jetons;
  });

  async function poser(id: string, position: Point | null) {
    if (!onDeplacer) return;
    const jeton = jetonsRef.current.find((j) => j.id === id);
    if (!jeton) return;
    setErreur(null);
    setSurcharges((s) => ({ ...s, [id]: { base: jeton.pos, pos: position } }));
    try {
      const mv = resumeMouvement(await onDeplacer(id, position));
      setMouvement(mv ? { id, nom: jeton.label, ...mv } : null);
    } catch (e) {
      // Refus ou réseau : le jeton revient où il était, et la raison s'affiche telle que la route l'a donnée.
      setSurcharges((s) => Object.fromEntries(Object.entries(s).filter(([cle]) => cle !== id)));
      setErreur(e instanceof Error ? e.message : t("erreurDeplacement"));
    }
  }

  // V4-143 : le mur posé ou retourné ; le plan relit ses zones (l'appelant) et le jeton suit au temps réel.
  async function envoyerMur(corps: CorpsDeMur) {
    if (!onMur) return;
    setErreur(null);
    try {
      await onMur(corps);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : t("murErreur"));
    }
  }

  return { surcharges, erreur, mouvement, poser, envoyerMur };
}
