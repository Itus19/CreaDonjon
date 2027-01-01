import { portraitsDe, type Portrait } from "../../../portraits";
import { presentDe, presentPourLaVille } from "../../present";
import { resumeDeLHistoire } from "../resume";
import type { Mesure, Passage, Verification } from "./banc";

/**
 * V4-270 (ticket, `specs/societes.md` §1.8) — les portraits de société au
 * banc : calculés pour chaque État vivant sur la page de sa capitale, comme
 * le jeu les calcule. Le banc demande au moins un portrait par monde, et
 * aucun porté par plus d'un tiers des États, à un État près.
 */

const PORTRAITS_DES_ETATS = new WeakMap<Passage, Portrait[][]>();

/** Les portraits de chaque État vivant, lus sur sa capitale, une seule fois par passage. */
function portraitsDesEtats(p: Passage): Portrait[][] {
  const deja = PORTRAITS_DES_ETATS.get(p);
  if (deja) return deja;
  const resume = resumeDeLHistoire(p.sim, p.world, { globalAnomalyC: 0, centuryTrendC: 0 });
  const sites = new Map(p.world.sites.map((s) => [s.id, s]));
  const out: Portrait[][] = [];
  for (const e of p.sim.state.states) {
    if (!e.founded) continue;
    const site = sites.get(e.capitalSiteId);
    const present = site ? presentDe(site.id, resume, site.regionId) : null;
    if (!site || !present) continue;
    out.push(portraitsDe({ ...site.settlement, history_present: presentPourLaVille(present) }));
  }
  PORTRAITS_DES_ETATS.set(p, out);
  return out;
}

/** Le tiers ne se juge qu'à partir de tant d'États vivants. */
const ETATS_MIN = 6;

const par = (compte: number, total: number, detail?: string): Mesure => ({ compte, total, ...(detail ? { detail } : {}) });

export const VERIFICATIONS_COUTUMES: readonly Verification[] = [
  {
    cle: "portrait_par_monde",
    libelle: "Mondes où au moins un État porte un portrait de société",
    min: 1,
    pourcent: true,
    mesure: (p) => par(portraitsDesEtats(p).some((x) => x.length > 0) ? 1 : 0, 1),
  },
  {
    cle: "portrait_le_plus_porte",
    libelle: "Part des États qui portent le portrait le plus répandu",
    // Un tiers, et un État de plus (quatre sur neuf). V5-64 : c'est le pire de dix mondes, et il passe le tiers d'un État au hasard des tirages, sans qu'un réglage ait bougé.
    max: 0.45,
    pourcent: true,
    agregat: "max",
    mesure: (p) => {
      const etats = portraitsDesEtats(p);
      // Sous six États, un tiers ne veut rien dire (deux États sur trois qui se ressemblent) : sans objet.
      if (etats.length < ETATS_MIN) return par(0, 0);
      const compte = new Map<Portrait, number>();
      for (const x of etats) for (const q of x) compte.set(q, (compte.get(q) ?? 0) + 1);
      const [pire, n] = [...compte].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
      return par(n, etats.length, pire ?? undefined);
    },
  },
];
