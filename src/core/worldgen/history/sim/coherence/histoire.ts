import type { SimEvent } from "../journal";
import { indexDuJournal } from "../journal";
import type { Couche } from "../couches";
import { ecartsDesMoeurs } from "../moeurs";
import { admetUneFormeDure, ADMISE, RANG_DE_FORME } from "../../../servitude";
import { aSaFoire } from "../foires";
import { passagesDe } from "../passages";
import type { CranDuTrafic } from "../crans";
import { traficDuLien } from "../mesures";
import { divergenceDesReponses } from "../reponses";
import type { Mesure, Passage, Verification } from "./banc";

/**
 * V4-223 — les vérifications du thème « histoire » : celles du ticket
 * (migrations, causes, famines, guerres, ruines par région), les cibles de
 * réglage de `specs/histoire-du-monde.md` §12.8 et le budget du §12.9.
 * Chaque thème suivant (07, 08, 09, 11) écrit sa propre liste à côté.
 */

/**
 * Les genres qui ont le droit de ne pas avoir de cause : les tirages du
 * climat et des catastrophes naturelles, et la fin d'un règne (sa durée est
 * tirée). Liste fermée ; tout autre genre sans cause est un écart.
 */
export const GENRES_SANS_CAUSE: ReadonlySet<SimEvent["kind"]> = new Set<SimEvent["kind"]>(["drought", "storm", "earthquake", "eruption", "locusts", "climate_era", "ruler_death"]);

/**
 * Un événement qui a le droit de ne pas avoir de cause : un genre de
 * `GENRES_SANS_CAUSE`, une fondation de la première année (les villes du
 * plan de départ) ou une guerre imposée par la carte.
 */
export function racineAdmise(e: SimEvent, startYear: number): boolean {
  if (GENRES_SANS_CAUSE.has(e.kind)) return true;
  if (e.kind === "founding") return e.year === startYear;
  return e.kind === "war" && e.imposed;
}

/** Les années d'avant-guerre où l'on cherche la richesse de référence d'une ville. */
const AVANT_GUERRE = 10;
/** Sous cette richesse, une ville qui remonte se relève : elle ne profite pas de la guerre. */
const SORTIE_DE_LA_MISERE = 0.5;

const par = (compte: number, total: number, detail?: string): Mesure => (detail ? { compte, total, detail } : { compte, total });
const de = <K extends SimEvent["kind"]>(journal: readonly SimEvent[], kind: K) => journal.filter((e): e is Extract<SimEvent, { kind: K }> => e.kind === kind);

/** Le maître d'une ville à une année, d'après sa mémoire `[année, État]` (−1 : libre). */
function maitreEn(maitres: readonly (readonly [number, number])[], annee: number): number {
  let e = -1;
  for (const [y, m] of maitres) {
    if (y > annee) break;
    e = m;
  }
  return e;
}

/** Les villes de la carte (pas les emplacements libres), par indice du monde simulé. */
function villesDeLaCarte(p: Passage): number[] {
  const carte = new Set(p.world.sites.map((s) => s.id));
  return p.sim.monde.siteIds.flatMap((id, i) => (carte.has(id) ? [i] : []));
}

/** V4-217 — la part de consommateurs de chaque ville habitée. */
const consommateursDesVilles = (sim: Passage["sim"]): number[] => (sim.state.vice?.consommateurs ?? []).filter((_, i) => sim.state.sites[i].founded);

/** V4-264 : un temps se juge en étalons (`etalon.ts`), jamais en millisecondes, qui ne diraient que la vitesse de la machine. */
const budget = (couches: readonly Couche[], max: number | null, cle: string, libelle: string): Verification => ({
  cle,
  libelle,
  ...(max === null ? {} : { max }),
  chrono: true,
  mesure: (p) => par(couches.reduce((a, c) => a + (p.chrono?.[c] ?? 0), 0), p.etalon ?? 0),
});

/** V4-214 — la part des liens de terre à un cran de trafic, au présent. */
const partDuCran = (cran: CranDuTrafic, nom: string, min: number, max: number): Verification => ({
  cle: `liens_${cran}`,
  libelle: `Liens de terre ${nom}, au présent`,
  min,
  max,
  pourcent: true,
  mesure: ({ sim }) => {
    const { liens, siteIds } = sim.monde;
    let n = 0;
    for (let l = 0; l < liens.a.length; l++) if (traficDuLien(sim.state, sim.monde, siteIds[liens.a[l]], siteIds[liens.b[l]])?.cran === cran) n += 1;
    return par(n, liens.a.length);
  },
});

/** V4-216 — la part des bandes finies de cette façon. */
const partDesFins = (fin: "dispersee" | "detruite" | "seigneur" | "engagee", nom: string, min?: number, max?: number): Verification => ({
  cle: `bandes_${fin}`,
  libelle: `Bandes ${nom}, parmi celles qui ont fini`,
  ...(min === undefined ? {} : { min }),
  ...(max === undefined ? {} : { max }),
  pourcent: true,
  mesure: ({ sim }) => {
    const finies = de(sim.journal, "band").filter((b) => b.end !== null);
    return par(finies.filter((b) => b.end === fin).length, finies.length);
  },
});

export const VERIFICATIONS_HISTOIRE: readonly Verification[] = [
  // — Le ticket V4-223 —
  {
    cle: "migrations_conservent",
    libelle: "Population perdue ou créée par les migrations (part de la population, rejouées tous les cent ans)",
    max: 1e-9,
    invariant: true,
    mesure: (p) => par(p.releve.migrationsEcart, p.releve.migrationsAvant),
  },
  {
    cle: "evenements_sans_cause",
    libelle: "Événements sans cause (hors tirages du climat et des catastrophes, fins de règne, plan de départ, guerres de la carte) ; genres en faute",
    max: 0,
    pourcent: true,
    mesure: (p) => {
      const manque = new Map<string, number>();
      let total = 0;
      for (const e of p.sim.journal) {
        if (racineAdmise(e, p.sim.startYear)) continue;
        total += 1;
        if (e.cause === undefined) manque.set(e.kind, (manque.get(e.kind) ?? 0) + 1);
      }
      const n = [...manque.values()].reduce((a, b) => a + b, 0);
      return par(n, total, n > 0 ? [...manque.keys()].sort().join(", ") : undefined);
    },
  },
  {
    cle: "causes_introuvables",
    libelle: "Causes qui nomment un événement absent du journal",
    max: 0,
    pourcent: true,
    invariant: true,
    mesure: (p) => {
      const index = indexDuJournal(p.sim.journal);
      let liens = 0;
      let perdus = 0;
      for (const e of p.sim.journal) {
        if (e.cause === undefined || !("because" in e.cause)) continue;
        for (const id of e.cause.because) {
          liens += 1;
          if (!index.has(id)) perdus += 1;
        }
      }
      return par(perdus, liens);
    },
  },
  {
    cle: "famine_pres_de_greniers_pleins",
    libelle: "Famines nées dans une ville aux liens ouverts, à côté d'une voisine aux greniers pleins",
    max: 0,
    pourcent: true,
    mesure: (p) => par(p.releve.faminesPresDeGreniersPleins, p.releve.faminesNees),
  },
  {
    cle: "guerre_sans_morts",
    libelle: "Guerres d'au moins une année jouée qui n'ont tué personne",
    max: 0,
    pourcent: true,
    mesure: (p) => {
      const vues = [...p.releve.guerresVues.values()];
      return par(vues.filter((t) => t === 0).length, vues.length);
    },
  },
  {
    cle: "enrichie_en_guerre_perdue",
    libelle: "Villes d'un vaincu enrichies de plus de 10 % pendant sa guerre (sur leur meilleure année des dix d'avant), sans âge d'or",
    max: 0,
    pourcent: true,
    mesure: (p) => {
      const { sim, releve } = p;
      const indice = new Map(sim.state.states.map((s, e) => [s.id, e]));
      const ors = de(sim.journal, "economic_era").filter((e) => e.tone === "age_d_or");
      let vues = 0;
      let enrichies = 0;
      for (const fin of de(sim.journal, "war_end")) {
        if (fin.winner === null) continue;
        const vaincus = (fin.winner === "attackers" ? fin.defenders : fin.attackers).flatMap((id) => (indice.has(id) ? [indice.get(id) ?? -1] : []));
        const k0 = fin.warYear - sim.startYear;
        const k1 = fin.year - sim.startYear;
        if (k0 < 0 || k1 >= p.annees || k1 <= k0) continue;
        for (let i = 0; i < releve.n; i++) {
          const m = sim.state.politique.maitres[i];
          const e = maitreEn(m, fin.warYear);
          // Restée au vaincu toute la guerre : une ville partie puis reprise a passé ce temps hors de la guerre.
          if (!vaincus.includes(e) || m.some(([annee]) => annee > fin.warYear && annee <= fin.year)) continue;
          // La meilleure des dix années d'avant : une ville qui se relève d'une famine ne s'enrichit pas de la guerre.
          let avant = 0;
          for (let k = Math.max(0, k0 - AVANT_GUERRE); k <= k0; k++) avant = Math.max(avant, releve.richesse[k * releve.n + i]);
          const apres = releve.richesse[k1 * releve.n + i];
          if (avant <= 0 || apres <= 0) continue;
          vues += 1;
          const etat = sim.state.states[e]?.id;
          const dOr = ors.some((o) => o.stateId === etat && o.year <= fin.year && (o.endYear ?? Infinity) >= fin.warYear);
          // Une ville encore à moins de la moitié de l'ordinaire sort de la misère, elle ne s'enrichit pas (V4-219 : un cas sur 240 000, de 0,38 à 0,43).
          if (apres > 1.1 * avant && apres >= SORTIE_DE_LA_MISERE && !dOr) enrichies += 1;
        }
      }
      return par(enrichies, vues);
    },
  },
  {
    cle: "regions_en_ruine",
    libelle: "Régions d'au moins trois villes dont plus de la moitié est en ruine au présent (lecture, sans fourchette)",
    pourcent: true,
    mesure: (p) => {
      const { monde, state } = p.sim;
      let regions = 0;
      let ruinees = 0;
      for (const villes of monde.regionVilles) {
        if (villes.length < 3) continue;
        regions += 1;
        const ruines = villes.filter((i) => !state.sites[i].founded && state.population.ruinee[i] !== null).length;
        if (ruines * 2 > villes.length) ruinees += 1;
      }
      return par(ruinees, regions);
    },
  },
  {
    cle: "ruines_nees_d_un_fleau",
    libelle: "Ruines du présent nées d'un fléau plutôt que du vidage de la convergence (lecture, sans fourchette)",
    pourcent: true,
    mesure: (p) => {
      const ruines = de(p.sim.journal, "ruin");
      return par(ruines.filter((r) => r.reason !== "exode").length, ruines.length);
    },
  },

  // — Les cibles de réglage du §12.8 —
  {
    cle: "famines_par_ville_et_siecle",
    libelle: "Famines vécues par une ville, par siècle",
    min: 0.5,
    max: 2,
    mesure: (p) => par(100 * de(p.sim.journal, "famine").reduce((n, e) => n + e.siteIds.length, 0), p.releve.villesAnnees),
  },
  {
    cle: "famines_longues",
    libelle: "Part des famines de plus d'un an",
    min: 0.3,
    max: 0.5,
    pourcent: true,
    mesure: (p) => {
      const f = de(p.sim.journal, "famine");
      return par(f.filter((e) => (e.endYear ?? p.sim.state.presentYear) > e.year).length, f.length);
    },
  },
  {
    cle: "ages_du_climat",
    libelle: "Âges froids ou doux, par monde",
    court: { min: 0, max: 1 },
    long: { min: 2, max: 6 },
    mesure: (p) => par(de(p.sim.journal, "climate_era").length, 1),
  },
  {
    cle: "eruptions_par_volcan",
    libelle: "Éruptions par volcan",
    court: { min: 0, max: 2 },
    long: { min: 4, max: 10 },
    mesure: (p) => par(de(p.sim.journal, "eruption").length, p.world.volcanoes?.length ?? 0),
  },
  {
    cle: "grandes_epidemies_par_siecle",
    libelle: "Grandes épidémies (plus d'une ville sur dix), par siècle",
    min: 0.5,
    max: 1.5,
    mesure: (p) => par(100 * de(p.sim.journal, "epidemic").filter((e) => e.siteCount > p.world.sites.length / 10).length, p.annees),
  },
  {
    cle: "part_du_temps_en_guerre",
    libelle: "Part du temps qu'un État passe en guerre",
    min: 0.15,
    max: 0.3,
    pourcent: true,
    mesure: (p) => par(p.releve.enGuerre.reduce((a, b) => a + b, 0), p.annees),
  },
  {
    cle: "duree_des_guerres",
    libelle: "Durée moyenne d'une guerre (ans)",
    min: 2,
    max: 6,
    mesure: (p) => {
      const paix = de(p.sim.journal, "war_end");
      return par(paix.reduce((a, e) => a + (e.year - e.warYear + 1), 0), paix.length);
    },
  },
  {
    cle: "ruines_au_present",
    libelle: "Ruines au présent, en part des villes de la carte",
    court: { min: 0.03, max: 0.08 },
    long: { min: 0.2, max: 0.4 },
    pourcent: true,
    mesure: (p) => {
      const { state } = p.sim;
      return par(state.sites.filter((s, i) => !s.founded && state.population.ruinee[i] !== null).length, p.world.sites.length);
    },
  },
  {
    cle: "royaumes_disparus",
    libelle: "Royaumes disparus, par monde",
    court: { min: 0, max: 3 },
    long: {},
    mesure: (p) => par(p.sim.state.states.filter((s) => s.mort !== null).length, 1),
  },
  {
    cle: "royaumes_disparus_sur_vivants",
    libelle: "Royaumes disparus, pour un État vivant au présent",
    court: {},
    long: { min: 1 },
    mesure: (p) => {
      const etats = p.sim.state.states;
      return par(etats.filter((s) => s.mort !== null).length, etats.filter((s) => s.founded && s.mort === null).length);
    },
  },
  {
    cle: "villes_changees_de_maitre",
    libelle: "Villes de la carte ayant changé de maître au moins une fois",
    court: { min: 0.1, max: 0.3 },
    long: { min: 0.6, max: 0.9 },
    pourcent: true,
    mesure: (p) => {
      const carte = villesDeLaCarte(p);
      return par(carte.filter((i) => p.sim.state.politique.maitres[i].length > 1).length, carte.length);
    },
  },
  {
    cle: "villes_a_plusieurs_peuples",
    libelle: "Villes à plusieurs peuples (minorité de plus de 10 %)",
    court: { min: 0.05, max: 0.15 },
    long: { min: 0.3, max: 0.6 },
    pourcent: true,
    mesure: (p) => {
      const { state } = p.sim;
      const K = state.population.nbParts;
      const melees = villesDeLaCarte(p).filter((i) => {
        if (!state.sites[i].founded) return false;
        const parts = state.population.parts.slice(i * K, i * K + K).sort((a, b) => b - a);
        return (parts[1] ?? 0) > 0.1;
      }).length;
      return par(melees, p.world.sites.length);
    },
  },
  {
    cle: "pire_chute_en_un_siecle",
    libelle: "Pire chute de la population du monde en un siècle (le pire monde)",
    max: 0.35,
    pourcent: true,
    agregat: "max",
    mesure: (p) => {
      const pop = p.releve.pop;
      let pire = 0;
      for (let y = 100; y < pop.length; y++) if (pop[y - 100] > 0) pire = Math.max(pire, 1 - pop[y] / pop[y - 100]);
      return par(pire, 1);
    },
  },

  // — Les drogues et le vice (V4-217, §13.9) —
  {
    cle: "consommateurs_de_drogue",
    libelle: "Part médiane de la population qui consomme une drogue",
    min: 0.02,
    max: 0.06,
    pourcent: true,
    mesure: (p) => {
      const parts = consommateursDesVilles(p.sim).sort((a, b) => a - b);
      return par(parts[Math.floor(parts.length / 2)] ?? 0, 1);
    },
  },
  {
    cle: "villes_droguees",
    libelle: "Villes où plus de 15 % consomment",
    min: 0.02,
    max: 0.08,
    pourcent: true,
    mesure: (p) => {
      const parts = consommateursDesVilles(p.sim);
      return par(parts.filter((c) => c > 0.15).length, parts.length);
    },
  },

  // — Les mœurs (V4-35, §14.6) —
  {
    cle: "moeurs_des_villes_reliees",
    libelle: "Écart de mœurs entre villes reliées, en part de l'écart entre villes d'États différents",
    max: 0.7,
    pourcent: true,
    mesure: (p) => {
      const { proche, loin } = ecartsDesMoeurs(p.sim);
      return par(proche, loin);
    },
  },

  // — Les routes (V4-214, §13.9) —
  partDuCran("desert", "déserts", 0.1, 0.25),
  partDuCran("peu_frequente", "peu fréquentés", 0.25, 0.4),
  partDuCran("ordinaire", "ordinaires", 0.25, 0.4),
  partDuCran("frequente", "fréquentés", 0.08, 0.2),
  partDuCran("grand_axe", "grands axes", 0.02, 0.08),
  {
    cle: "routes_qui_changent",
    libelle: "Changements de genre par siècle, pour cent routes de la carte (elle interdit aux autres liens d'en devenir une)",
    min: 0.02,
    max: 0.08,
    pourcent: true,
    mesure: (p) => {
      const n = de(p.sim.journal, "road_built").length + de(p.sim.journal, "road_lost").length;
      return par(n, (p.sim.monde.liens.route.reduce((a, r) => a + r, 0) * p.annees) / 100);
    },
  },
  // — Les réponses aux crises (V4-36, §15.6) —
  {
    cle: "capitales_aux_traces_differentes",
    libelle: "Part des lois, coutumes et savoirs que deux capitales ne partagent pas",
    min: 0.5,
    pourcent: true,
    mesure: (p) => {
      const { entreCapitales, paires } = divergenceDesReponses(p.sim);
      return par(entreCapitales * paires, paires);
    },
  },

  // — La servitude (V4-219, §13.9) —
  {
    cle: "servitude_sans_entree",
    libelle: "Hausses de la part asservie d'une ville sans entrée datée de l'année",
    max: 0,
    pourcent: true,
    invariant: true,
    mesure: (p) => par(p.releve.haussesSansEntree, p.releve.haussesDeServitude),
  },
  {
    cle: "etats_qui_admettent_la_servitude",
    libelle: "États qui ont admis une forme dure de servitude, à un moment de leur histoire",
    min: 0.2,
    max: 0.6,
    pourcent: true,
    mesure: (p) => {
      const { states, servitude } = p.sim.state;
      const revenus = new Set([...de(p.sim.journal, "abolition"), ...de(p.sim.journal, "servitude_restored")].map((e) => e.stateId));
      const nes = states.map((s, e) => ({ s, e })).filter(({ s }) => s.naissance !== null);
      return par(nes.filter(({ s, e }) => revenus.has(s.id) || admetUneFormeDure(servitude?.formes[e] ?? [])).length, servitude === undefined ? 0 : nes.length);
    },
  },
  {
    cle: "part_asservie",
    libelle: "Part asservie d'une ville d'un État esclavagiste, au présent",
    min: 0.05,
    max: 0.3,
    pourcent: true,
    mesure: (p) => {
      const { sites, politique, servitude: s } = p.sim.state;
      const villes = sites.flatMap((x, i) => (x.founded && s?.formes[politique.maitre[i]]?.[RANG_DE_FORME.chattel] === ADMISE ? [i] : []));
      return par(villes.reduce((a, i) => a + s!.asservis[i], 0), villes.length);
    },
  },
  {
    cle: "revoltes_serviles",
    libelle: "Révoltes serviles, par siècle et pour vingt États",
    max: 2,
    mesure: (p) => {
      const vivants = p.sim.state.states.reduce((a, s) => a + (s.naissance === null ? 0 : (s.mort ?? p.sim.state.presentYear) - s.naissance), 0);
      return par(2_000 * de(p.sim.journal, "servile_revolt").length, vivants);
    },
  },
  {
    cle: "mondes_qui_ont_aboli",
    libelle: "Mondes qui ont connu au moins une abolition",
    long: { min: 0.75 },
    court: {},
    pourcent: true,
    mesure: (p) => par(de(p.sim.journal, "abolition").length > 0 ? 1 : 0, 1),
  },

  // — La société (V4-39, §27) —
  {
    cle: "institutions_par_ville",
    libelle: "Institutions d'une ville de 3 000 âmes ou plus, au présent",
    min: 1,
    max: 3,
    mesure: (p) => {
      const { sites, population, societe } = p.sim.state;
      const villes = sites.flatMap((x, i) => (x.founded && population.pop[i] >= 3_000 ? [i] : []));
      return par(villes.reduce((a, i) => a + (societe?.villes[i].length ?? 0), 0), societe === undefined ? 0 : villes.length);
    },
  },
  {
    cle: "institutions_seculaires",
    libelle: "Institutions du présent qui ont plus de deux siècles",
    long: { min: 0.1, max: 0.6 },
    court: {},
    pourcent: true,
    mesure: (p) => {
      const toutes = p.sim.state.societe?.villes.flat() ?? [];
      return par(toutes.filter((x) => p.sim.state.presentYear - x[2] > 200).length, toutes.length);
    },
  },

  // — Les passages (V4-215, §13.3 et §13.9) —
  {
    cle: "villes_a_foire",
    libelle: "Villes vivantes qui ont leur foire, au présent",
    min: 0.03,
    max: 0.1,
    pourcent: true,
    mesure: ({ sim }) => {
      const vivantes = sim.state.sites.flatMap((s, i) => (s.founded ? [i] : []));
      return par(vivantes.filter((i) => aSaFoire(sim.state, i)).length, vivantes.length);
    },
  },
  {
    cle: "pelerinages_vers_une_religion_eteinte",
    libelle: "Pèlerinages vers une religion éteinte, au présent",
    invariant: true,
    max: 0,
    mesure: ({ sim, world }) => {
      const morts = new Set(sim.state.religions?.ids.filter((_, k) => sim.state.religions!.mort[k] !== null));
      return par(passagesDe(world, sim.monde, sim.state).filter((p) => p.religionId !== undefined && morts.has(p.religionId)).length, 1);
    },
  },

  // — Les bandes (V4-216, §13.4 et §13.9) —
  {
    cle: "bandes_vivantes",
    libelle: "Bandes vivantes pour cent villes, moyenne sur les cinq cents dernières années",
    min: 100 / 40,
    max: 100 / 15,
    mesure: (p) => {
      const fin = p.sim.state.presentYear;
      const debut = Math.max(p.sim.startYear, fin - 500);
      const annees = de(p.sim.journal, "band").reduce((n, b) => n + Math.max(0, (b.endYear ?? fin) - Math.max(debut, b.year)), 0);
      return par((100 * annees) / (fin - debut), p.sim.state.sites.filter((s) => s.founded).length);
    },
  },
  {
    cle: "duree_d_une_bande",
    libelle: "Durée de vie médiane d'une bande (ans)",
    min: 5,
    max: 25,
    mesure: (p) => {
      const durees = de(p.sim.journal, "band").flatMap((b) => (b.endYear === null ? [] : [b.endYear - b.year])).sort((a, b) => a - b);
      return par(durees[Math.floor(durees.length / 2)] ?? 0, durees.length > 0 ? 1 : 0);
    },
  },
  partDesFins("dispersee", "dispersées", 0.5, 0.7),
  partDesFins("detruite", "détruites", 0.2, 0.35),
  partDesFins("seigneur", "devenues seigneurs", 0.01, 0.05),
  partDesFins("engagee", "engagées par un État (lecture : le reste)"),
  {
    cle: "bandes_chez_les_vaincus",
    libelle: "Naissances dans les cinq ans après une défaite, chez le vaincu, rapportées au taux de tous les États",
    min: 2,
    mesure: (p) => {
      const { state, journal, startYear } = p.sim;
      const bandes = de(journal, "band").filter((b) => b.stateId !== null);
      const apres = new Map<string, Set<number>>();
      for (const e of de(journal, "war_end")) {
        if (e.winner === null) continue;
        // Le chef vaincu : c'est lui que la défaite touche (`guerres.defaiteEn`).
        const vaincu = (e.winner === "attackers" ? e.defenders : e.attackers)[0];
        const annees = apres.get(vaincu) ?? new Set<number>();
        for (let y = e.year + 1; y <= e.year + 5 && y < state.presentYear; y++) annees.add(y);
        apres.set(vaincu, annees);
      }
      const chezLui = bandes.filter((b) => apres.get(b.stateId!)?.has(b.year)).length;
      const anneesVaincues = [...apres.values()].reduce((n, s) => n + s.size, 0);
      const anneesDEtat = state.states.reduce((n, s) => n + (s.naissance === null ? 0 : (s.mort ?? state.presentYear) - Math.max(startYear, s.naissance)), 0);
      return par(anneesVaincues === 0 || bandes.length === 0 ? 0 : (chezLui / anneesVaincues) * (anneesDEtat / bandes.length), bandes.length === 0 ? 0 : 1);
    },
  },
  {
    cle: "famines_nees_d_une_bande",
    libelle: "Famines dont la seule cause est une bande",
    max: 0,
    invariant: true,
    pourcent: true,
    mesure: ({ sim }) => {
      const famines = de(sim.journal, "famine") as SimEvent[];
      return par(famines.filter((f) => f.cause !== undefined && "because" in f.cause && f.cause.because.length > 0 && f.cause.because.every((id) => id.startsWith("band:"))).length, famines.length);
    },
  },

  // — Le budget du §12.9 (Anteau, 2 000 ans, moteur chaud, en étalons) : la plus lente des mesures de V4-264, plus un quart —
  budget(["climat"], 0.8, "temps_climat", "Temps de la couche climat (étalons)"),
  budget(["catastrophes"], 2.5, "temps_catastrophes", "Temps de la couche catastrophes (étalons)"),
  budget(["recoltes"], 4, "temps_recoltes", "Temps de la couche récoltes (étalons)"),
  budget(["population"], 14, "temps_population", "Temps de la couche population (étalons)"),
  budget(["economie"], 2.5, "temps_economie", "Temps de la couche économie (étalons)"),
  budget(["routes"], 0.8, "temps_routes", "Temps de la couche des routes (étalons)"),
  budget(["bandes"], 1.5, "temps_bandes", "Temps de la couche des bandes (étalons)"),
  budget(["monnaie"], 0.8, "temps_monnaie", "Temps de la monnaie et de la dette (étalons)"),
  budget(["edits"], 0.8, "temps_edits", "Temps des édits sur le commerce (étalons)"),
  budget(["vice"], 0.8, "temps_vice", "Temps des drogues et du vice (étalons)"),
  budget(["politique", "guerres", "convergence"], 8, "temps_politique", "Temps de la politique, des guerres et de la convergence (étalons)"),
  budget(["religions"], 3, "temps_religions", "Temps des religions (étalons)"),
  budget(["courants"], 2, "temps_courants", "Temps des courants religieux (étalons)"),
  budget(["moeurs"], 3.5, "temps_moeurs", "Temps de la couche des mœurs (étalons)"),
  budget(["reponses"], 3.5, "temps_reponses", "Temps de la couche des réponses aux crises (étalons)"),
  budget(["puissances"], 1.7, "temps_puissances", "Temps de la couche des puissances et de la magie (étalons)"),
  budget(["terres"], 0.8, "temps_terres", "Temps de la couche des terres (étalons)"),
  budget(["violences"], 0.8, "temps_violences", "Temps de la couche des violences (étalons)"),
  budget(["societe"], 2, "temps_societe", "Temps de la couche de la société (étalons)"),
  budget(["servitude"], 0.8, "temps_servitude", "Temps de la couche de la servitude (étalons)"),
  budget(["climat", "terres", "catastrophes", "recoltes", "population", "nature", "economie", "routes", "bandes", "monnaie", "edits", "vice", "politique", "regnes", "guerres", "religions", "moeurs", "puissances", "reponses", "violences", "servitude", "societe", "courants", "convergence"], 45, "temps_total", "Temps de toute l'histoire (étalons)"),
  budget(["nature"], 1, "temps_nature", "Temps de la couche nature (étalons)"),
];
