"use client";

import { useId } from "react";
import PoseSurLePlan from "@/components/shell/combat/plan/PoseSurLePlan";
import type { AreaPlacement } from "@/src/core/rules/geometry";
import type { JetonPlan, Point } from "@/lib/ui/planCombat";

/**
 * V3.1-170 (ADR 0077) — la zone qu'un sort ou une capacité de la fiche demande : le point (sphère, cube, origine
 * « point ») et/ou la direction (cône, ligne), et qui est dedans AVANT de valider. Le serveur recalcule les cibles
 * à partir de la même géométrie ; le MJ peut en décocher (la joueuse aussi, pour une zone à créatures choisies).
 * V4-209 : tout se passe dans le mode de pose commun du plan (`BandeauDePose`).
 */
export default function PoseZone({
  jetons,
  lanceurId,
  objetDOrigine,
  spec,
  portee,
  choisir,
  envoi,
  erreur = null,
  combatId = null,
  onValider,
  onAnnuler,
}: {
  jetons: readonly JetonPlan[];
  lanceurId: string;
  /** V4-197 (esquisse A) : le jeton de l'objet de sort du lanceur (la réplique) ; une zone qui part du lanceur peut partir de lui. */
  objetDOrigine?: string;
  spec: AreaPlacement;
  portee?: number;
  /** V4-167 (Aval de la terre) : décocher des créatures du dedans (le MJ ; la joueuse quand la zone vise « les créatures choisies »). */
  choisir: boolean;
  envoi: boolean;
  erreur?: string | null;
  /** Le combat du plan : s'il est à l'écran, c'est lui qui prend la pose. */
  combatId?: string | null;
  onValider: (area: { point?: Point; aim?: Point; origin?: "own_object" }, ciblesRetenues: string[]) => void;
  onAnnuler: () => void;
}) {
  const cle = useId();
  return <PoseSurLePlan jetons={jetons} combatId={combatId} demande={{ cle, genre: "zone", lanceurId, spec, choisir, envoi, erreur, onValider, onAnnuler, ...(portee !== undefined ? { portee } : {}), ...(objetDOrigine ? { objetDOrigine } : {}) }} />;
}
