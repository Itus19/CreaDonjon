import type { OutilDePeinture } from "@/lib/ui/obstaclesPlan";
import type { EtapeZone, Point, ZoneAPoser } from "@/lib/ui/planCombat";

/**
 * V4-208 — l'outil en cours sur le plan : UN seul à la fois. Trois sont tenus par l'écran qui accueille le plan
 * (`OutilDeLEcran`, la prop `outil`), trois par le plan lui-même, le temps de quelques touches (`PoseDuPlan`).
 * Un outil nouveau (V4-209) est une branche de plus ici, pas une prop de plus sur `PlanCombat`.
 */

/** Une zone en cours de pose (l'outil de zone de la fiche). Les jetons n'y sont pas déplaçables. */
export interface ZonePosee {
  zone: ZoneAPoser;
  point?: Point;
  aim?: Point;
  /** Ce qu'un toucher sur le plan pose maintenant ; `null` : tout est posé. */
  etape: EtapeZone | null;
  onPoser: (etape: EtapeZone, p: Point) => void;
  /** V4-113 : la portée (`zone.portee`) dessinée en cercle pointillé autour du lanceur (la téléportation). */
  cercleDePortee?: boolean;
  /** V4-113 : la consigne affichée sous le plan, à la place de celle de l'étape. */
  consigne?: string;
}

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

/** Un outil que l'écran ouvre et referme : une zone à poser, une peinture. */
export type OutilDeLEcran = ({ genre: "zone" } & ZonePosee) | ({ genre: "obstacles" } & PeintureDesObstacles) | ({ genre: "piege" } & PeintureDePiege);

/** V4-143 : le mur en cours de pose (`a`, sa première touche). V4-181 (esquisse A) : un mur à forme libre (Mur de vent) prend des coudes, jusqu'à sa longueur. */
export interface PoseDeMur {
  genre: "mur";
  id: string;
  label: string;
  forme: "ligne" | "anneau";
  a?: Point;
  coudes?: Point[];
  tailleMax?: number;
}

/** V4-187 (esquisse A) : une ligne de vent (Bourrasque) ou une lanterne sourde qu'une touche dirige. */
export interface PoseDeVent {
  genre: "vent";
  id: string;
  label: string;
  ancreId: string;
  tourner: boolean;
  /** Une lanterne sourde, tournée par la route de sa fiche. */
  lanterneDe?: string;
  /** L'aperçu qui suit le doigt ou la souris. */
  visee?: Point;
}

/** V4-181 (esquisse A) : le mur tracé mais pas encore validé, quand il repousse des créatures ; `retournes` : celles poussées de l'autre côté. */
export interface PoseDePoussee {
  genre: "poussee";
  zoneId: string;
  label: string;
  a: Point;
  b: Point;
  mur: { forme: "ligne" | "anneau"; tailleMax: number; epaisseur: number };
  retournes: string[];
}

export type PoseDuPlan = PoseDeMur | PoseDeVent | PoseDePoussee;
export type OutilDuPlan = OutilDeLEcran | PoseDuPlan;

/** En peinture, un doigt pose des cases : ni jeton déplacé, ni plan glissé. */
export function peintureEnCours(outil: OutilDuPlan | null): (PeintureDesObstacles | PeintureDePiege) | null {
  return outil?.genre === "obstacles" || outil?.genre === "piege" ? outil : null;
}

/** Une pose occupe le plan : les jetons ne se glissent pas (la peinture, elle, prend les doigts avant eux). */
export function poseEnCours(outil: OutilDuPlan | null): boolean {
  return outil !== null && peintureEnCours(outil) === null;
}

/** V4-166 : une aura à dessiner autour du jeton `porteurId` ; `nom` est celui de son porteur. */
export interface AuraDuPlan {
  porteurId: string;
  nom: string;
  rayonM: number;
}
