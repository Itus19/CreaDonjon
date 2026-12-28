import type { BilanDePeinture } from "@/lib/ui/plan/peinture";

/**
 * V4-208 — l'outil en cours sur le plan : UN seul à la fois. Une peinture, tenue par l'écran qui accueille le plan
 * (`PeintureDuPlan`, la prop `outil`), ou une pose (`PoseDuPlan`, `lib/ui/plan/poses.ts`, V4-209).
 */

/**
 * V4-210 : les outils « Terrain » et « Pièges » peignent des cases du même geste. L'écran du MJ tient le brouillon ;
 * le plan dessine, relaie les touches et montre les pinceaux, rien de plus.
 */
export interface PeintureDuPlan {
  genre: "terrain" | "pieges";
  /** Ce qu'on peut peindre : les sortes de case et la gomme, ou les pièges du lieu. */
  pinceaux: readonly { id: string; nom: string }[];
  pinceauId: string;
  onPinceau: (id: string) => void;
  /** Une case touchée (un clic, ou chaque case traversée d'un glissé). */
  onPeindre: (c: number, r: number) => void;
  /** Ce qui change si on valide. */
  bilan: BilanDePeinture;
  onValider: () => void;
  onAnnuler: () => void;
  occupe: boolean;
  erreur: string | null;
}

/** V4-96 (esquisse C) : un piège posé sur le plan, tel que le MJ seul le voit (hachuré ; repéré par la table, il est aussi dans `obstacles`). */
export interface PiegeSurLePlan {
  id: string;
  nom: string;
  cases: readonly { c: number; r: number }[];
  etat: "arme" | "neutralise" | "inerte";
}

/** V4-166 : une aura à dessiner autour du jeton `porteurId` ; `nom` est celui de son porteur. */
export interface AuraDuPlan {
  porteurId: string;
  nom: string;
  rayonM: number;
}
