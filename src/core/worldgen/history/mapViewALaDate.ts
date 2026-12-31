import { maitresDesCellules } from "../frontieres";
import type { MapView } from "../mapView";
import type { MondeADate } from "./carteADate";

/**
 * V3.2-198 (spec §7.4, lignes directrices, esquisse A) — la carte du MJ à une
 * année passée. La carte ne connaît que les frontières du présent : chaque
 * cellule d'un État prend le maître, cette année-là, de la ville vivante la
 * plus proche. C'est une approximation voulue, pas un tracé exact. Les villes
 * pas encore fondées disparaissent, celles en ruine deviennent des croix, et
 * une capitale de l'époque reprend son rang. Pur, sans requête.
 */
export function mapViewALaDate(view: MapView, monde: MondeADate): MapView {
  const parSite = new Map(monde.villes.map((v) => [v.siteId, v]));
  const capitales = new Set(monde.etats.flatMap((e) => (e.capitale ? [e.capitale] : [])));
  const vivantes = view.sites.filter((s) => parSite.get(s.id)?.etat === "vivante");
  const ruines = view.sites.filter((s) => parSite.get(s.id)?.etat === "ruine").map(({ name, x, y }) => ({ name, x, y }));
  const sites = vivantes.map((s) => ({ ...s, zone: capitales.has(s.id) ? ("capitale" as const) : s.zone === "capitale" ? ("ville" as const) : s.zone }));
  const vivants = new Set(monde.etats.map((e) => e.stateId));
  const maitres = vivantes.map((s) => {
    const maitre = parSite.get(s.id)?.maitre ?? null;
    return maitre !== null && vivants.has(maitre) ? maitre : null;
  });

  const state = maitresDesCellules(view.cells, vivantes.map(({ x, y }, k) => ({ x, y, maitre: maitres[k]! })));

  return {
    ...view,
    sites,
    ruines,
    teintes: true,
    states: monde.etats.map((e) => ({ id: e.stateId, name: e.name })),
    cells: { ...view.cells, state },
  };
}
