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
  const maitres = vivantes.map((s) => parSite.get(s.id)?.maitre ?? null);
  const vivants = new Set(monde.etats.map((e) => e.stateId));

  const state = view.cells.state.map((present, c) => {
    // Hors des États du présent (mer, terres sans maître), rien ne change.
    if (present === null || vivantes.length === 0) return null;
    const x = view.cells.center[2 * c]!;
    const y = view.cells.center[2 * c + 1]!;
    let plusProche = 0;
    let d = Infinity;
    for (let k = 0; k < vivantes.length; k++) {
      const dd = (vivantes[k]!.x - x) ** 2 + (vivantes[k]!.y - y) ** 2;
      if (dd < d) {
        d = dd;
        plusProche = k;
      }
    }
    const maitre = maitres[plusProche] ?? null;
    return maitre !== null && vivants.has(maitre) ? maitre : null;
  });

  return {
    ...view,
    sites,
    ruines,
    teintes: true,
    states: monde.etats.map((e) => ({ id: e.stateId, name: e.name })),
    cells: { ...view.cells, state },
  };
}
