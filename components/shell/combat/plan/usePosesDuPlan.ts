"use client";

import { useState } from "react";
import { ajouterUnCoude, arrondiPose, type JetonPlan, type Point, type ZoneDurable } from "@/lib/ui/planCombat";
import type { CorpsDeMur } from "@/lib/ui/planCombatApi";
import { apercuDeLaPoussee } from "@/src/core/rules/zones";
import type { OutilDeLEcran, OutilDuPlan, PoseDuPlan } from "./outilDuPlan";

/**
 * V4-208 — l'outil en cours du plan. Celui de l'écran (`impose`) l'emporte ; sinon la pose que le plan tient
 * lui-même : un mur, un vent, une poussée. `toucher` dit ce qu'une touche sur le fond fait à cet outil.
 */
export function usePosesDuPlan({ impose, jetons, zones, onEnvoyer }: { impose: OutilDeLEcran | null; jetons: readonly JetonPlan[]; zones: readonly ZoneDurable[]; onEnvoyer: (corps: CorpsDeMur) => void }) {
  const [pose, setPose] = useState<PoseDuPlan | null>(null);
  const outil: OutilDuPlan | null = impose ?? pose;

  // V4-181 : les créatures du plan (sans les jetons qui portent un mur ou une zone).
  const creatures = jetons.filter((j) => !zones.some((z) => z.ancreId === j.id));
  const pris = outil?.genre === "poussee" ? apercuDeLaPoussee(outil.mur, outil.a, outil.b, creatures, outil.retournes) : [];

  /** Une touche sur le fond ; `true` : l'outil l'a prise. */
  function toucher(p: Point): boolean {
    switch (outil?.genre) {
      case "vent": {
        const vers = arrondiPose(p);
        setPose(null);
        onEnvoyer(outil.lanterneDe ? { lanterneDe: outil.lanterneDe, vers } : { zoneId: outil.id, vers });
        return true;
      }
      case "mur": {
        const point = arrondiPose(p);
        if (outil.coudes && outil.tailleMax !== undefined) {
          setPose({ ...outil, coudes: ajouterUnCoude(outil.coudes, point, outil.tailleMax) });
          return true;
        }
        if (!outil.a) {
          setPose({ ...outil, a: point });
          return true;
        }
        const corps = { zoneId: outil.id, a: outil.a, b: point };
        // V4-181 : un mur qui repousse qui est pris dedans attend que le lanceur choisisse le côté de chacun.
        const mur = zones.find((z) => z.id === outil.id)?.mur;
        if (mur?.repousseALaPose && apercuDeLaPoussee(mur, corps.a, corps.b, creatures, []).length > 0) {
          setPose({ genre: "poussee", ...corps, label: outil.label, mur, retournes: [] });
          return true;
        }
        setPose(null);
        onEnvoyer(corps);
        return true;
      }
      case "poussee":
        return true;
      case "zone":
        if (!outil.etape) return false;
        outil.onPoser(outil.etape, arrondiPose(p));
        return true;
      default:
        return false;
    }
  }

  /** V4-181 : pendant l'aperçu de la poussée, toucher une créature prise dans le mur retourne son côté ; `true` : la touche est prise. */
  function toucherJeton(id: string): boolean {
    if (outil?.genre !== "poussee") return false;
    if (pris.some((x) => x.id === id)) setPose({ ...outil, retournes: outil.retournes.includes(id) ? outil.retournes.filter((r) => r !== id) : [...outil.retournes, id] });
    return true;
  }

  return {
    outil,
    poser: setPose,
    pris,
    toucher,
    toucherJeton,
    /** V4-187 (esquisse A) : la ligne de vent suit le doigt ou la souris depuis son porteur. */
    viser: outil?.genre === "vent" ? (p: Point) => setPose({ ...outil, visee: p }) : null,
  };
}
