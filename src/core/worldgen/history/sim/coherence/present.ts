import { capaciteDuTerroir } from "../../../milieu";
import type { AbstractWorld } from "../../../world";
import type { Simulation } from "../pas";
import type { Mesure, Verification } from "./banc";
import { racineAdmise } from "./histoire";

/**
 * V4-266 (specs/histoire-du-monde.md §34.5) — les invariants du présent :
 * un monde ne doit ni se vider ni se figer. Le banc les juge dans les deux
 * modes (présent de la carte, présent libre) ; la création d'une partie les
 * relit avant de livrer un monde au présent libre (`histoireDuMonde.ts`).
 */
type Histoire = { world: AbstractWorld; sim: Pick<Simulation, "state" | "journal" | "startYear"> };

export interface InvariantDuPresent {
  cle: string;
  libelle: string;
  min?: number;
  max?: number;
  pourcent?: true;
  mesure: (h: Histoire) => Mesure;
}

/** Les siècles que des vivants se rappellent, et les années où la carte réglait ses comptes. */
const DEUX_SIECLES = 200;
const DERNIERES_ANNEES = 10;

/** Les villes vivantes que tient chaque État vivant. */
function villesParEtat({ sim }: Histoire): Map<number, number> {
  const out = new Map<number, number>();
  sim.state.sites.forEach((s, i) => {
    const e = sim.state.politique.maitre[i]!;
    if (s.founded && e >= 0) out.set(e, (out.get(e) ?? 0) + 1);
  });
  return out;
}
const vivantes = ({ sim }: Histoire): number => sim.state.sites.filter((s) => s.founded).length;

/** V5-81 — combien de villes vivantes chaque peuple tient : celui qui y compte le plus de gens. `null` sans berceaux. */
function villesParPeuple({ world, sim }: Histoire): Map<number, number> | null {
  if (!world.cultures.some((c) => c.cradleSiteId !== undefined)) return null;
  const { parts, nbParts } = sim.state.population;
  const out = new Map<number, number>();
  sim.state.sites.forEach((s, i) => {
    if (!s.founded) return;
    const ici = parts.slice(i * nbParts, (i + 1) * nbParts);
    const k = ici.indexOf(Math.max(...ici));
    out.set(k, (out.get(k) ?? 0) + 1);
  });
  return out;
}

const habitants = ({ sim }: Histoire): number => sim.state.population.pop.reduce((a, p, i) => a + (sim.state.sites[i]!.founded ? p : 0), 0);

export const INVARIANTS_DU_PRESENT: readonly InvariantDuPresent[] = [
  {
    cle: "present_population",
    libelle: "Population du présent, sur celle de la carte",
    min: 1 / 3,
    max: 2.5,
    // V5-17 : là où la terre décide, la carte ne donne plus de tailles ; c'est `present_remplissage` qui juge.
    mesure: ({ world, sim }) => ({
      compte: habitants({ world, sim }),
      total: world.terreLibre ? 0 : world.sites.reduce((a, s) => a + (s.mapPopulation ?? s.settlement.population), 0),
    }),
  },
  {
    cle: "present_remplissage",
    libelle: "Population des villes, sur ce que leurs terres nourrissent (sans objet quand la carte donne les tailles)",
    min: 0.35,
    max: 0.9,
    pourcent: true,
    mesure: ({ world, sim }) => ({
      compte: habitants({ world, sim }),
      total: world.terreLibre ? [...world.sites, ...(world.freeSites ?? [])].reduce((a, s) => a + (s.land ? capaciteDuTerroir(s.land) : 0), 0) : 0,
    }),
  },
  {
    cle: "present_plus_grande_ville",
    libelle: "La plus grande ville, sur la ville médiane (sans objet quand la carte donne les tailles)",
    min: 3,
    max: 25,
    mesure: ({ world, sim }) => {
      const tailles = sim.state.sites.flatMap((s, i) => (s.founded ? [sim.state.population.pop[i]!] : [])).sort((a, b) => a - b);
      return { compte: tailles.at(-1) ?? 0, total: world.terreLibre ? (tailles[tailles.length >> 1] ?? 0) : 0 };
    },
  },
  {
    cle: "present_etats",
    libelle: "États vivants au présent, sur la moitié de ceux de la carte (deux au moins)",
    min: 1,
    mesure: (h) => ({ compte: villesParEtat(h).size, total: Math.max(2, h.world.states.length / 2) }),
  },
  {
    cle: "present_etats_par_ville",
    libelle: "États vivants au présent, par ville vivante",
    max: 0.2,
    pourcent: true,
    // Une poignée de villes ne dit rien du morcellement.
    mesure: (h) => ({ compte: villesParEtat(h).size, total: vivantes(h) < 50 ? 0 : vivantes(h) }),
  },
  {
    cle: "present_plus_grand_etat",
    libelle: "Part des villes que tient le plus grand État",
    max: 0.7,
    pourcent: true,
    mesure: (h) => ({ compte: Math.max(0, ...villesParEtat(h).values()), total: vivantes(h) }),
  },
  {
    cle: "present_villes_passees",
    libelle: "Villes de la carte qui ont changé de maître dans les deux derniers siècles",
    min: 0.1,
    max: 0.85,
    pourcent: true,
    mesure: ({ world, sim }) => {
      const carte = new Set(world.sites.map((s) => s.id));
      const depuis = sim.state.presentYear - DEUX_SIECLES;
      const passees = sim.state.sites.filter((s, i) => carte.has(s.id) && sim.state.politique.maitres[i]!.some(([annee], k) => k > 0 && annee >= depuis));
      return { compte: passees.length, total: world.sites.length };
    },
  },
  {
    cle: "present_ruines",
    libelle: "Villes en ruine au présent, sur toutes celles qui ont vécu",
    max: 1 / 3,
    pourcent: true,
    mesure: ({ sim }) => {
      const ruines = sim.state.sites.filter((s, i) => !s.founded && sim.state.population.ruinee[i] !== null).length;
      return { compte: ruines, total: ruines + sim.state.sites.filter((s) => s.founded).length };
    },
  },
  {
    cle: "present_habites",
    libelle: "Emplacements habités un jour (sans objet quand la carte donne les peuples)",
    min: 0.5,
    max: 0.95,
    pourcent: true,
    mesure: (h) => ({ compte: h.sim.state.population.fondeeEn.filter((y) => y !== null).length, total: villesParPeuple(h) ? h.sim.state.sites.length : 0 }),
  },
  {
    cle: "present_plus_grand_peuple",
    libelle: "Part des villes que tient le peuple le plus répandu (sans objet quand la carte donne les peuples)",
    max: 0.5,
    pourcent: true,
    mesure: (h) => {
      const villes = villesParPeuple(h);
      return { compte: Math.max(0, ...(villes?.values() ?? [])), total: villes ? vivantes(h) : 0 };
    },
  },
  {
    cle: "present_peuples",
    libelle: "Peuples qui tiennent encore une ville, sur trois (sans objet quand la carte donne les peuples)",
    min: 1,
    mesure: (h) => {
      const villes = villesParPeuple(h);
      return { compte: villes?.size ?? 0, total: villes ? 3 : 0 };
    },
  },
  {
    cle: "present_sans_reglement",
    libelle: "Événements de règlement des dix dernières années (sans objet quand la carte dit le présent)",
    max: 0,
    mesure: ({ world, sim }) => ({
      compte: sim.journal.filter((e) => e.cause?.kind === "reglement" && e.year >= sim.state.presentYear - DERNIERES_ANNEES && e.kind !== "road_built" && e.kind !== "road_lost").length,
      total: world.presentLibre ? 1 : 0,
    }),
  },
  {
    cle: "present_sans_cause",
    libelle: "Faits des deux derniers siècles sans cause au journal ; genres en faute",
    max: 0,
    pourcent: true,
    mesure: ({ sim }) => {
      const recents = sim.journal.filter((e) => e.year >= sim.state.presentYear - DEUX_SIECLES && !racineAdmise(e, sim.startYear));
      const sans = recents.filter((e) => e.cause === undefined);
      return { compte: sans.length, total: recents.length, ...(sans.length > 0 ? { detail: [...new Set(sans.map((e) => e.kind))].sort().join(", ") } : {}) };
    },
  },
];

/** Les invariants que ce monde ne tient pas (leurs clés). */
export function ecartsDuPresent(h: Histoire): string[] {
  return INVARIANTS_DU_PRESENT.filter(({ mesure, min, max }) => {
    const { compte, total } = mesure(h);
    if (total <= 0) return false;
    const valeur = compte / total;
    return (min !== undefined && valeur < min) || (max !== undefined && valeur > max);
  }).map((v) => v.cle);
}

/** Les mêmes au banc : le pire monde doit les tenir. */
export const VERIFICATIONS_PRESENT: readonly Verification[] = INVARIANTS_DU_PRESENT.map((v) => ({ ...v, agregat: v.max === undefined ? undefined : "max" }) as Verification);
