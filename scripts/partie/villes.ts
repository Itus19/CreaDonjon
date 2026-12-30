import { lireLaCarte } from "../../src/server/services/lieuxAlentour";
import { lireLaVille } from "../../src/server/services/villeConnue";
import { listPartOfRelationsForWorld } from "../../src/server/repos/relations";
import type { OccupantPlaceType } from "../../src/core/worldgen/occupants";
import { itineraire } from "../../src/core/voyage/itineraire";
import { clientDuBanc } from "./base";
import type { Partie } from "./ecran";

/** Ce que le banc sait d'une ville : les lieux que le moteur y a fait naître (V4-363), rangés par nom. */
export interface Ville {
  id: string;
  siteId: string;
  nom: string;
  lieux: readonly { nom: string; type: OccupantPlaceType | null }[];
}

export async function lireLaVilleDuBanc(p: Partie, entite: { id: string; nom: string }): Promise<Ville> {
  const ville = await lireLaVille(clientDuBanc(), { locationId: entite.id, edges: await listPartOfRelationsForWorld(clientDuBanc(), p.world.id) });
  const siteId = ville?.settlement.siteId;
  if (!ville || !siteId) throw new Error(`${entite.nom} n'est pas une ville de la carte.`);
  if (ville.lieux.length === 0) throw new Error(`${entite.nom} n'a aucun lieu où entrer.`);
  return { id: entite.id, siteId, nom: entite.nom, lieux: ville.lieux.map((l) => ({ nom: l.name, type: l.type })).sort((a, b) => (a.nom < b.nom ? -1 : 1)) };
}

/** Les villes où la route mène à pied, de la plus proche à la plus lointaine. */
export async function villesVoisines(p: Partie, siteId: string, combien: number): Promise<{ siteId: string; nom: string; km: number }[]> {
  const carte = await lireLaCarte(clientDuBanc(), p.world.id);
  if (!carte) return [];
  return carte.map.world.sites
    .filter((s) => s.id !== siteId && s.settlement.population > 0)
    .flatMap((s) => {
      const route = itineraire(carte.map.world, siteId, s.id, { rythme: "normal", moyen: "pied", mer: false });
      return route.ok ? [{ siteId: s.id, nom: s.name, km: route.km }] : [];
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, combien);
}
