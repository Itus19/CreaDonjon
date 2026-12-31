import { cadreDe } from "./cadre";
import { batirLesChemins, type Porte } from "./chemins";
import { batirLEau, LOIN } from "./eau";
import { batirLesHabitats, type Habitat } from "./habitats";
import { lieuxDeLaCellule, type LieuPose } from "./lieux";
import type { MondeDeLaContree } from "./monde";
import { batirLeSol, type Socle } from "./sol";
import { batirLeTerrain } from "./terrain";
import { batirLesVoies, VOIE } from "./voies";

/**
 * V5-11 (ADR 0222, specs/generation-du-monde.md §12.3) — le tirage d'une
 * cellule du monde, à la maille du kilomètre : les sept bâtisseurs dans
 * l'ordre. Même graine, même cellule ; rien n'est stocké. Aucune fonction ne
 * prend une fenêtre en entrée : une fenêtre n'est qu'un assemblage de
 * cellules (`fenetre.ts`).
 */
export interface TirageDeCellule {
  numero: number;
  socle: Socle;
  /** Voir `SOL` ; `SOL.hors` : la case est d'une autre cellule. */
  sol: Uint8Array;
  /** Voir `VOIE`, les chemins compris. */
  voie: Uint8Array;
  cultures: string[];
  habitats: Habitat[];
  portes: Porte[];
  lieux: LieuPose[];
}

/** Assez de marge pour que les distances à l'eau et aux voies soient justes jusqu'au bord. */
const MARGE = LOIN;

export function socleDe(monde: MondeDeLaContree, cadre: ReturnType<typeof cadreDe>): Socle {
  const terrain = batirLeTerrain(monde, cadre);
  const eaux = batirLEau(monde, terrain);
  return { terrain, eaux, voies: batirLesVoies(monde, terrain, eaux) };
}

export function tirerLaCellule(monde: MondeDeLaContree, numero: number, lieux: readonly LieuPose[] = []): TirageDeCellule {
  const c = monde.cellules[numero]!;
  const socle = socleDe(monde, cadreDe(c.bornes, MARGE));
  const { sol, cultures } = batirLeSol(monde, numero, socle);
  const habitats = batirLesHabitats(monde, numero, socle, { sol, cultures });
  const { chemin, portes } = batirLesChemins(monde, numero, socle, sol, habitats);
  const voie = Uint8Array.from(socle.voies.voie, (v, k) => (v === VOIE.aucune && chemin[k] ? VOIE.chemin : v));
  return { numero, socle, sol, voie, cultures, habitats, portes, lieux: lieuxDeLaCellule(numero, socle, lieux) };
}
