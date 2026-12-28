import type { OutilDePeinture } from "@/lib/ui/obstaclesPlan";

/**
 * V4-208 — l'outil en cours sur le plan : UN seul à la fois. Une peinture, tenue par l'écran qui accueille le plan
 * (`OutilDeLEcran`, la prop `outil`), ou une pose (`PoseDuPlan`, `lib/ui/plan/poses.ts`, V4-209).
 */

/** V4-161 : la peinture des obstacles et abris, tenue par l'écran du MJ (le plan dessine et relaie les clics, rien de plus). */
export interface PeintureDesObstacles {
  outil: OutilDePeinture;
  onOutil: (o: OutilDePeinture) => void;
  /** Une case touchée (un clic, ou chaque case traversée d'un glissé) : l'écran pose la sorte choisie. */
  onPeindre: (c: number, r: number) => void;
  onTermine: () => void;
  onAnnuler: () => void;
  occupe: boolean;
  erreur: string | null;
}

/** V4-96 (esquisse C) : la peinture des cases d'un piège du bloc « Pièges », tenue par l'écran du MJ (un clic pose ou enlève une case). */
export interface PeintureDePiege {
  choix: readonly { id: string; nom: string }[];
  piegeId: string;
  onChoisir: (id: string) => void;
  onPeindre: (c: number, r: number) => void;
  onTermine: () => void;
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

/** Une peinture, que l'écran ouvre et referme. */
export type OutilDeLEcran = ({ genre: "obstacles" } & PeintureDesObstacles) | ({ genre: "piege" } & PeintureDePiege);

/** V4-166 : une aura à dessiner autour du jeton `porteurId` ; `nom` est celui de son porteur. */
export interface AuraDuPlan {
  porteurId: string;
  nom: string;
  rayonM: number;
}
