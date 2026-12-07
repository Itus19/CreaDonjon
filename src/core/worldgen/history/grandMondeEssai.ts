import type { AbstractWorld, WorldSite } from "../world";

/** Un monde de la taille d'Anteau (681 villes, 9 États, des provinces de cinq villes), écrit par une boucle  : pour le tamis (V3.2-193) et la suite de l'histoire (V3.2-196). */
export function grandMonde(): AbstractWorld {
  const sites: WorldSite[] = [];
  for (let i = 0; i < 681; i++) {
    const state = i % 9;
    sites.push({
      id: `b-${i}`,
      name: `Ville ${i}`,
      stateId: i % 13 === 0 ? null : `s-${state}`,
      cultureId: null,
      notable: i < 9,
      regionId: `p-${Math.floor(i / 5)}`,
      river: i % 4 === 0,
      settlement: {
        __v: 1,
        seed: i,
        population: 200 + ((i * 7919) % 20_000),
        zone: "bourg",
        wealth: "modeste",
        biome: i % 3 === 0 ? "grassland" : "temperate_deciduous_forest",
        climate: { mean_temp_c: 2 + (i % 20), precipitation: 10 + ((i * 37) % 90) },
        peoples: [],
        trades: [],
      },
    });
  }
  for (let s = 0; s < 9; s++) sites[s] = { ...sites[s], stateId: `s-${s}` };
  return {
    __v: 1,
    seed: 936_788_045,
    presentYear: 1200,
    cultures: [],
    states: Array.from({ length: 9 }, (_, s) => ({ id: `s-${s}`, name: `État ${s}`, cultureId: null, capitalSiteId: `b-${s}` })),
    sites,
    links: sites.slice(1).map((site, k) => ({ a: sites[k].id, b: site.id, distanceKm: 30, kind: "road" as const })),
    anchors: [],
    regions: Array.from({ length: Math.ceil(681 / 5) }, (_, r) => ({ id: `p-${r}`, name: `Province ${r}` })),
  };
}

