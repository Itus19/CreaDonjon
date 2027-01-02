import type { AbstractWorld } from "../world";
import type { PeupleDeCarte } from "./especesDesPeuples";
import { zAzgaarExport } from "./import";
import { mondeDeLaCarte } from "./mondeDeLaCarte";
import { avecNosEmplacements } from "./nosEmplacements";
import { peuplesDuMonde } from "./peuples";
import { historyYears } from "./toWorldExport";
import { mapViewOf, type MapView } from "../mapView";

/**
 * V4-245 — ce que l'écran « Nouvelle partie » dit d'une carte tout juste
 * générée, sans simuler son histoire.
 *
 * Le dessin ne porte que les terres, les eaux et les reliefs : ni ville, ni
 * route, ni frontière. La personne qui joue découvre le reste en jeu.
 */
export interface DepartDuMonde {
  /** Des villes sur la carte, des lieux où bâtir si l'histoire part de la terre. */
  villes: number;
  etats: number;
  peuples: PeupleDeCarte[];
  /** La durée d'histoire la plus courte qui couvre la plus vieille guerre de la carte. */
  dureeMinimum: number;
}

export interface ApercuDeCarte {
  nom: string;
  anneePresente: number;
  /** Le départ que la carte dessine : ses villes, ses États, ses peuples. */
  deLaCarte: DepartDuMonde;
  /** V5-81 — celui que donne la terre seule, quand le présent sort de l'histoire ; `null` : la carte ne dit pas sa terre. */
  deLaTerre: DepartDuMonde | null;
  /** `null` si la carte n'a pas de quoi être dessinée. */
  terres: MapView | null;
}

export function apercuDeLaCarte(json: unknown): ApercuDeCarte {
  const lue = zAzgaarExport.parse(json);
  const { world: monde, geometrie } = mondeDeLaCarte(json, lue);
  const notre = geometrie && avecNosEmplacements(lue, monde, geometrie);
  const depart = (w: AbstractWorld, peuples: PeupleDeCarte[]): DepartDuMonde => ({ villes: w.sites.length, etats: w.states.length, peuples, dureeMinimum: historyYears(w.presentYear, w.anchors.map((a) => a.startYear), 0) });
  const vue = geometrie && mapViewOf(geometrie, monde, { kind: "all" });
  return {
    nom: lue.info.mapName?.trim() || "Monde Azgaar",
    anneePresente: monde.presentYear,
    deLaCarte: depart(monde, peuplesDuMonde(lue, monde)),
    deLaTerre: notre ? depart(notre.world, notre.peuples) : null,
    terres: vue && { ...vue, sites: [], states: [], routes: [], cells: { ...vue.cells, state: vue.cells.state.map(() => null) } },
  };
}
