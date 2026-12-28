import { azgaarToAbstractWorld, zAzgaarExport } from "./import";
import { azgaarToMapGeometry } from "./geometry";
import { historyYears } from "./toWorldExport";
import { mapViewOf, type MapView } from "../mapView";

/**
 * V4-245 — ce que l'écran « Nouvelle partie » dit d'une carte tout juste
 * générée, sans simuler son histoire.
 *
 * Le dessin ne porte que les terres, les eaux et les reliefs : ni ville, ni
 * route, ni frontière. La personne qui joue découvre le reste en jeu.
 */
export interface ApercuDeCarte {
  nom: string;
  villes: number;
  etats: number;
  peuples: number;
  anneePresente: number;
  /** La durée d'histoire la plus courte qui couvre la plus vieille guerre de la carte. */
  dureeMinimum: number;
  /** `null` si la carte n'a pas de quoi être dessinée. */
  terres: MapView | null;
}

export function apercuDeLaCarte(json: unknown): ApercuDeCarte {
  const lue = zAzgaarExport.parse(json);
  const monde = azgaarToAbstractWorld(lue);
  const geometrie = azgaarToMapGeometry(json, monde);
  const vue = geometrie && mapViewOf(geometrie, monde, { kind: "all" });
  return {
    nom: lue.info.mapName?.trim() || "Monde Azgaar",
    villes: monde.sites.length,
    etats: monde.states.length,
    peuples: monde.cultures.length,
    anneePresente: monde.presentYear,
    dureeMinimum: historyYears(monde.presentYear, monde.anchors.map((a) => a.startYear), 0),
    terres: vue && { ...vue, sites: [], states: [], routes: [], cells: { ...vue.cells, state: vue.cells.state.map(() => null) } },
  };
}
