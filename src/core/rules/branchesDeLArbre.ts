import { distance, type Point } from "./geometry";
import { caseDe, type Obstacle } from "./obstaclesDuCombat";
import { MARQUE_IMMOBILISE } from "./objetsJetes";
import type { Activation, EventOperation } from "../schemas/rule-blocks/playable";
import { freePlaces } from "./scenePositions";
import { vuDansLaPiece } from "./teleportation";
import type { SpacePlan } from "../worldgen/spacePlan";

/**
 * V4-197 (Branches de l'arbre, opération `pull_near`) — quand une créature commence son tour à portée du barbare qui
 * la voit, sa Réaction : la créature fait une sauvegarde ; sur un échec, elle est téléportée dans un espace inoccupé
 * à `within_m` mètres de lui (sinon dans l'espace inoccupé le plus proche), et sa Vitesse peut tomber à 0 jusqu'à la
 * fin de ce tour. Fonctions PURES : la place d'arrivée, l'issue du jet et la phrase du journal.
 */
export type OpAttirer = Extract<EventOperation, { op: "pull_near" }>;

/** L'opération `pull_near` d'une activation, ou rien. */
export function opDAttirer(a: Pick<Activation, "event_operations"> | null | undefined): OpAttirer | null {
  return (a?.event_operations ?? []).find((o): o is OpAttirer => o.op === "pull_near") ?? null;
}

/** La marque posée sur la ligne de la créature attirée : la Vitesse 0 qui tombe au début de son prochain tour. */
export const MARQUE_DES_BRANCHES = MARQUE_IMMOBILISE;

/** Les cases peintes où l'on n'arrive pas (la table) : mur, paroi, vide, obstacle haut, abri aux trois quarts. */
const INTERDITES: ReadonlySet<Obstacle["k"]> = new Set(["wall", "sheer", "void", "high", "three_quarters"]);

/** Une place permise par les cases peintes du MJ (V4-161). */
export function permiseParLesObstacles(obstacles: readonly Obstacle[]): (q: Point) => boolean {
  const barre = new Set(obstacles.filter((o) => INTERDITES.has(o.k)).map((o) => `${o.c}:${o.r}`));
  return (q) => {
    const c = caseDe(q);
    return !barre.has(`${c.c}:${c.r}`);
  };
}

/**
 * La place d'arrivée de la créature attirée, case par case (1,5 m) autour du barbare : d'abord les places à
 * `rayonM` de lui, libres (aucune autre créature à moins de 1,5 m) et permises, la plus proche de là où elle est ;
 * sinon l'anneau suivant (« l'espace inoccupé le plus proche »). `null` : déjà à `rayonM` de lui, elle reste
 * où elle est ; ou rien de libre à 60 m.
 */
export function placeAupresDe(p: { pres: Point; depuis: Point; autres: readonly Point[]; rayonM: number; pas?: number; permis?: (q: Point) => boolean }): Point | null {
  const pas = p.pas ?? 1.5;
  const libre = (q: Point) => p.autres.every((o) => distance(o, q) >= pas - 1e-9) && distance(p.pres, q) >= pas - 1e-9 && (p.permis ? p.permis(q) : true);
  if (distance(p.pres, p.depuis) <= p.rayonM + 1e-9) return null;
  const anneauMax = Math.ceil(60 / pas);
  for (let anneau = 1; anneau <= anneauMax; anneau += 1) {
    const candidats: Point[] = [];
    for (let i = -anneau; i <= anneau; i += 1)
      for (let j = -anneau; j <= anneau; j += 1) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== anneau) continue;
        // Le premier anneau : « à 1,50 m de vous » (les cases voisines, en diagonale aussi).
        candidats.push({ x: p.pres.x + i * pas, y: p.pres.y + j * pas });
      }
    const libres = candidats.filter(libre).sort((a, b) => distance(a, p.depuis) - distance(b, p.depuis));
    if (libres[0]) return libres[0];
  }
  return null;
}

/** L'issue de la sauvegarde, déjà lancée par le serveur (règle 8) : réussie si le total atteint le DD. */
export function sauvegardeReussie(jet: { total: number; dd: number }): boolean {
  return jet.total >= jet.dd;
}

/** La phrase du journal : le jet, puis ce qui arrive à la créature. */
export function phraseDesBranches(p: { nom: string; reacteur: string; cible: string; caracteristique: string; jet: { d20: number; total: number; dd: number }; vitesseZero: boolean; deplacee: boolean }): string {
  const jet = `sauvegarde de ${p.caracteristique} ${p.jet.total} (d20 ${p.jet.d20}) contre DD ${p.jet.dd}`;
  if (sauvegardeReussie(p.jet)) return `${p.nom} : ${p.reacteur} convoque les branches autour de ${p.cible}, qui résiste (${jet}).`;
  const ou = p.deplacee ? `est téléportée près de ${p.reacteur}` : `reste près de ${p.reacteur}`;
  return `${p.nom} : les branches saisissent ${p.cible} (${jet}), qui ${ou}${p.vitesseZero ? " ; sa Vitesse tombe à 0 jusqu'à la fin du tour" : ""}.`;
}

/**
 * En solo, la place d'arrivée dans le plan de la pièce : une place libre (à un mètre au moins de chaque autre
 * créature) que le barbare voit, à `rayonM` de lui (la diagonale d'une case comprise), la plus proche de la créature ;
 * sinon la place libre vue la plus proche de lui. `null` : déjà à `rayonM`, un des deux n'est pas posé, ou rien de libre.
 */
export function placeAupresDansLaPiece(p: { plan: SpacePlan; at: Readonly<Record<string, Point>>; presId: string; cibleId: string; rayonM: number }): Point | null {
  const pres = p.at[p.presId];
  const depuis = p.at[p.cibleId];
  if (!pres || !depuis || distance(pres, depuis) <= p.rayonM + 1e-9) return null;
  const autres = Object.entries(p.at).filter(([id]) => id !== p.cibleId).map(([, q]) => q);
  const places = freePlaces(p.plan, { ...p.at }, p.cibleId).filter((q) => autres.every((o) => distance(o, q) >= 1 - 1e-9) && vuDansLaPiece(p.plan, pres, q));
  if (places.length === 0) return null;
  const aPortee = places.filter((q) => distance(q, pres) <= p.rayonM * Math.SQRT2 + 1e-9);
  const choix = aPortee.length > 0 ? aPortee.sort((a, b) => distance(a, depuis) - distance(b, depuis)) : places.sort((a, b) => distance(a, pres) - distance(b, pres));
  return choix[0] ?? null;
}
