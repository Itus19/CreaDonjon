"use client";

import { useEffect, useId, useState, useSyncExternalStore, type RefObject } from "react";
import { abonnerAuxHotes, inscrireUnPlan, poseConfiee } from "@/lib/ui/hotesDuPlan";
import { corpsDeLaPose, poseDemandee, rendreALaRangee, toucherJetonEnPose, toucherPose, type DemandeDePose, type JetonPlan, type Point, type PoseDuPlan, type ZoneDurable } from "@/lib/ui/planCombat";
import type { CorpsDeMur } from "@/lib/ui/planCombatApi";

/**
 * V4-209 — la pose en cours : celle qu'une rangée demande (par la prop, ou confiée à ce plan par `hotesDuPlan`),
 * sinon celle ouverte depuis la barre. Pendant une peinture, le plan ne prend aucune demande.
 */
export function usePoseDuPlan({
  demande: demandeDirecte,
  combatId,
  enPeinture,
  conteneur,
  jetons,
  zones,
  onMur,
  onSauter,
}: {
  demande: DemandeDePose | null;
  combatId: string | null;
  enPeinture: boolean;
  conteneur: RefObject<HTMLElement | null>;
  jetons: readonly JetonPlan[];
  zones: readonly ZoneDurable[];
  onMur: (corps: CorpsDeMur) => void;
  onSauter: (id: string, vers: Point) => void;
}) {
  const hoteId = useId();
  const confiee = useSyncExternalStore(abonnerAuxHotes, () => poseConfiee(hoteId), () => null);
  const demande = demandeDirecte ?? confiee;
  const accueille = demandeDirecte === null && !enPeinture ? combatId : null;
  useEffect(() => {
    if (accueille === null) return;
    return inscrireUnPlan({
      id: hoteId,
      combatId: accueille,
      visible: () => (conteneur.current?.getClientRects().length ?? 0) > 0,
      montrer: () => conteneur.current?.scrollIntoView({ block: "nearest" }),
    });
  }, [accueille, hoteId, conteneur]);

  const [pose, setPose] = useState<PoseDuPlan | null>(null);
  // Une demande nouvelle ouvre sa pose ; la même, remise à jour (l'envoi, un refus), garde ce qui est touché ; retirée, elle se ferme.
  const [cleVue, setCleVue] = useState<string | null>(null);
  const cle = demande?.cle ?? null;
  if (cle !== cleVue) {
    setCleVue(cle);
    setPose(demande ? poseDemandee(demande) : null);
  }
  const enCours: PoseDuPlan | null = enPeinture ? null : aJour(pose, demande);
  const ou = { jetons, zones };

  return {
    pose: enCours,
    ouvrir: setPose,
    toucher: (p: Point) => enCours && setPose(toucherPose(enCours, p, ou)),
    toucherJeton: (id: string, p: Point) => enCours && setPose(toucherJetonEnPose(enCours, id, p, ou)),
    /** V4-187 : la direction suit le doigt ou la souris tant que rien n'est touché. */
    viser: enCours?.genre === "direction" && !enCours.vers ? (p: Point) => setPose({ ...enCours, visee: p }) : null,
    annuler: () => {
      if (enCours?.genre === "zone" || enCours?.genre === "teleportation") enCours.demande.onAnnuler();
      else setPose(null);
    },
    valider: () => {
      if (!enCours) return;
      if (enCours.genre === "zone" || enCours.genre === "teleportation") return rendreALaRangee(enCours, ou);
      setPose(null);
      if (enCours.genre === "saut") {
        if (enCours.vers) onSauter(enCours.jetonId, enCours.vers);
        return;
      }
      const corps = corpsDeLaPose(enCours, zones);
      if (corps) onMur(corps);
    },
  };
}

function aJour(pose: PoseDuPlan | null, demande: DemandeDePose | null): PoseDuPlan | null {
  if (pose?.genre === "zone") return demande?.genre === "zone" ? { ...pose, demande } : null;
  if (pose?.genre === "teleportation") return demande?.genre === "teleportation" ? { ...pose, demande } : null;
  return pose;
}
