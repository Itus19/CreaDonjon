import type { SeededRng } from "../../../dice/rng";
import type { WorldVolcano } from "../../world";
import { gauss, uniform } from "./couches";
import type { WorldSimState } from "./etat";
import type { HistoryEvent } from "../simulate";

/**
 * V3.2-187 (specs/histoire-du-monde.md §5.1) — La couche climat. Un écart
 * global lent (siècles froids et siècles doux), des éruptions qui refroidissent
 * le monde un à trois ans, et, par région, un écart rapide et des sécheresses
 * de deux à six ans. Les réglages sont des ordres de grandeur à revoir à
 * l'aperçu (`npm run apercu:histoire`), pas des mesures.
 */

/** L'écart lent garde 99,5 % de sa valeur d'une année à l'autre : il dérive sur des siècles. */
const SLOW_MEMORY = 0.995;
/** Son bruit annuel, en °C : écart type à l'équilibre de 0,4 à 0,7 °C selon les graines. */
const SLOW_NOISE = 0.04;
/** Un âge froid commence sous cet écart lent, et finit au-dessus du second. */
const COLD_ERA_START = -0.6;
const COLD_ERA_END = -0.3;
/** Un volcan entre en éruption une année sur tant (une fois tous les deux à cinq siècles). */
const ERUPTION_ODDS = 350;
/** Le refroidissement volcanique perd la moitié de sa force chaque année. */
const VOLCANIC_DECAY = 0.5;
/** L'écart régional garde la moitié de sa valeur d'une année à l'autre. */
const REGION_MEMORY = 0.5;
const REGION_TEMP_NOISE = 0.5;
const REGION_PREC_NOISE = 0.12;
/** Une région sans sécheresse en commence une, une année sur tant. */
const DROUGHT_ODDS = 70;
/** Une sécheresse retire tant de pluie, en fraction de la normale. */
const DROUGHT_DEFICIT = 0.35;

type Emit = (event: HistoryEvent) => void;

export function stepClimat(
  state: WorldSimState,
  year: number,
  rng: SeededRng,
  volcanoes: readonly WorldVolcano[],
  regionSites: ReadonlyMap<string, readonly string[]>,
  emit: Emit,
): void {
  const c = state.climat;
  const founded = new Set(state.sites.filter((s) => s.founded).map((s) => s.id));

  // 1. L'écart global lent, et l'âge froid qu'il dessine.
  c.slow = SLOW_MEMORY * c.slow + SLOW_NOISE * gauss(rng);
  if (c.coldEraStart === null && c.slow < COLD_ERA_START) c.coldEraStart = year;
  else if (c.coldEraStart !== null && c.slow > COLD_ERA_END) {
    emit({ kind: "cold_era", year: c.coldEraStart, endYear: year });
    c.coldEraStart = null;
  }

  // 2. Les volcans : le refroidissement passé s'efface, une éruption peut en ajouter un.
  c.volcanic *= VOLCANIC_DECAY;
  for (const [siteId, years] of [...c.volcanoHit]) {
    if (years <= 1) c.volcanoHit.delete(siteId);
    else c.volcanoHit.set(siteId, years - 1);
  }
  for (const volcano of volcanoes) {
    if (rng.nextInt(ERUPTION_ODDS) !== 0) continue;
    c.volcanic -= 0.6 + 0.6 * uniform(rng);
    const hit = volcano.siteIds.filter((id) => founded.has(id));
    for (const id of hit) c.volcanoHit.set(id, 1 + rng.nextInt(3));
    emit({ kind: "eruption", year, volcanoId: volcano.id, name: volcano.name, siteIds: hit });
  }
  c.global = c.slow + c.volcanic;
  c.series.push(c.global);

  // 3. Les régions, dans l'ordre de leurs identifiants.
  for (const region of c.regions.values()) {
    region.temp = REGION_MEMORY * region.temp + REGION_TEMP_NOISE * gauss(rng);
    region.prec = REGION_MEMORY * region.prec + REGION_PREC_NOISE * gauss(rng);
    if (region.drought > 0) region.drought -= 1;
    else if (rng.nextInt(DROUGHT_ODDS) === 0) {
      region.drought = 2 + rng.nextInt(5);
      const siteIds = (regionSites.get(region.id) ?? []).filter((id) => founded.has(id));
      if (siteIds.length > 0) emit({ kind: "drought", year, endYear: year + region.drought - 1, regionId: region.id, siteIds });
    }
  }
}

/** L'écart de précipitations d'une région cette année, sécheresse comprise. */
export function precipitationOf(region: { prec: number; drought: number }): number {
  return region.prec - (region.drought > 0 ? DROUGHT_DEFICIT : 0);
}

/** À la fin de la simulation : l'âge froid encore en cours s'inscrit, sans fin. */
export function finishClimat(state: WorldSimState, emit: Emit): void {
  if (state.climat.coldEraStart !== null) emit({ kind: "cold_era", year: state.climat.coldEraStart, endYear: null });
}
