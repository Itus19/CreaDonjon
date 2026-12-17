import { abriParLesObstacles, caseDe, zObstacles, type Obstacle, type ObstacleKind } from "@/src/core/rules/obstaclesDuCombat";
import type { CoverLevel } from "@/src/core/worldgen/spacePlan";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";

/**
 * V4-161 (ADR 0167) — la logique pure des obstacles et abris sur l'écran : la
 * peinture des cases (une liste d'obstacles qu'on édite sans jamais la muter),
 * l'abri que l'outil de dés montre, et le champ `cover` que le MJ envoie quand
 * il corrige ce que le plan donne. Le serveur reste seul juge : ce qu'on calcule
 * ici n'est qu'un affichage, il relit les cases et tranche à l'attaque (règle 8).
 */

/** L'outil de peinture : une sorte de case, ou la gomme. */
export type OutilDePeinture = Exclude<ObstacleKind, "trap"> | "erase";

/** Dans l'ordre de la barre de la maquette. */
export const OUTILS_DE_PEINTURE: readonly OutilDePeinture[] = ["wall", "three_quarters", "half", "difficult", "water", "sheer", "void", "low", "high", "erase"];

/** Les cases du combat telles que le serveur les a envoyées ; une donnée illisible se lit vide. */
export function lireObstacles(brut: unknown): Obstacle[] {
  const lu = zObstacles.safeParse(brut);
  return lu.success ? lu.data : [];
}

/** Pose la sorte choisie sur une case (elle remplace celle qui y était), ou la retire avec la gomme. */
export function peindreCase(obstacles: readonly Obstacle[], c: number, r: number, outil: OutilDePeinture): Obstacle[] {
  const sans = obstacles.filter((o) => !(o.c === c && o.r === r));
  if (outil === "erase") return sans.length === obstacles.length ? [...obstacles] : sans;
  if (obstacles.some((o) => o.c === c && o.r === r && o.k === outil)) return [...obstacles];
  return [...sans, { c, r, k: outil }];
}

/** Même case qu'au moment du dessin : le point du plan (mètres) → la case qui le contient. */
export const caseDuPoint = caseDe;

/** Deux listes disent-elles la même chose ? (« Terminé » n'envoie rien si rien n'a changé.) */
export function memesObstacles(a: readonly Obstacle[], b: readonly Obstacle[]): boolean {
  if (a.length !== b.length) return false;
  const cle = (o: Obstacle) => `${o.c}:${o.r}:${o.k}`;
  const vus = new Set(a.map(cle));
  return b.every((o) => vus.has(cle(o)));
}

/** Le décompte de la légende : « 4 cases de mur… ». */
export function compteParSorte(obstacles: readonly Obstacle[]): Record<ObstacleKind, number> {
  const n: Record<ObstacleKind, number> = { wall: 0, three_quarters: 0, half: 0, difficult: 0, water: 0, sheer: 0, void: 0, low: 0, high: 0, trap: 0 };
  for (const o of obstacles) n[o.k] += 1;
  return n;
}

const etatsDe = (p: CombatParticipantRow): string[] => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);
const posDe = (p: CombatParticipantRow) => (p.pos_x !== null && p.pos_y !== null ? { x: Number(p.pos_x), y: Number(p.pos_y) } : null);

/**
 * L'abri que le plan donne à la cible, comme le serveur le lit (`abriDuPlan`) :
 * les cases peintes et les autres créatures debout sur la ligne (ni à 0 PV, ni À terre).
 * `null` : l'un des deux n'est pas posé sur le plan, rien ne se mesure.
 */
export function abriLuSurLePlan(obstacles: readonly Obstacle[], participants: readonly CombatParticipantRow[], attaquantId: string, cibleId: string): CoverLevel | null {
  const attaquant = participants.find((p) => p.id === attaquantId);
  const cible = participants.find((p) => p.id === cibleId);
  if (!attaquant || !cible) return null;
  const de = posDe(attaquant);
  const vers = posDe(cible);
  if (!de || !vers) return null;
  const autres = participants
    .filter((l) => l.id !== attaquant.id && l.id !== cible.id && (l.hp_current === null || l.hp_current > 0) && !etatsDe(l).includes("prone"))
    .flatMap((l) => {
      const p = posDe(l);
      return p ? [p] : [];
    });
  return abriParLesObstacles(obstacles, de, vers, autres);
}

/**
 * V4-161 (limite comblée) : le même abri, lu depuis la vue de la joueuse (positions, blessure, états ; jamais de PV
 * d'adversaire). Un aperçu : le serveur relit le plan, et ajoute l'abri d'une aura, au moment du jet.
 */
export function abriLuSurLePlanJoueur(obstacles: readonly Obstacle[], vue: readonly PlayerCombatParticipant[], attaquantId: string, cibleId: string): CoverLevel | null {
  const attaquant = vue.find((p) => p.id === attaquantId);
  const cible = vue.find((p) => p.id === cibleId);
  if (!attaquant?.position || !cible?.position) return null;
  const autres = vue
    .filter((l) => l.id !== attaquant.id && l.id !== cible.id && l.spellObject !== true && l.wound !== "down" && !l.conditions.includes("prone"))
    .flatMap((l) => (l.position ? [l.position] : []));
  return abriParLesObstacles(obstacles, attaquant.position, cible.position, autres);
}

/** Ce que le MJ a choisi dans la fenêtre : ce que le plan donne, ou son ignorer, ou un abri ajouté. */
export type ChoixDAbri = "auto" | "ignorer" | "half" | "three_quarters";

/** Le champ `cover` du corps de l'attaque ; `undefined` (rien envoyé) : le serveur lit le plan tout seul. */
export function coverDuChoix(choix: ChoixDAbri): "none" | "half" | "three_quarters" | undefined {
  if (choix === "ignorer") return "none";
  if (choix === "half" || choix === "three_quarters") return choix;
  return undefined;
}

/** L'abri qui s'affichera : celui du plan, sauf si le MJ l'a corrigé. */
export function abriAffiche(lu: CoverLevel, choix: ChoixDAbri): CoverLevel {
  if (lu === "total") return "total";
  if (choix === "ignorer") return "none";
  if (choix === "half" || choix === "three_quarters") return choix;
  return lu;
}

/** La clé de libellé (`outilDes.abri.*`) d'un niveau d'abri. */
export function cleDAbri(niveau: CoverLevel): "aucun" | "partiel" | "important" | "total" {
  return niveau === "half" ? "partiel" : niveau === "three_quarters" ? "important" : niveau === "total" ? "total" : "aucun";
}
