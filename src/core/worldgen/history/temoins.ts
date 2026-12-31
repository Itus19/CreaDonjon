import { villeDuResume, type HistorySummary } from "../../schemas/blocks/historySummary";
import type { SettlementHistoryPresent } from "../../schemas/blocks/settlement";
import { deriveSeed } from "../seed";
import { ageAdulte, aPuVoir, VIE_DE_REFERENCE, type EspeceDePeuple } from "../longevite";
import type { Occupant } from "../occupants";
import { marquesDuResume } from "./present";

/**
 * V4-41 (spec §22.4) — ce que l'on peut avoir vu de ses yeux. La page d'une
 * ville garde les derniers faits de son histoire qu'une personne en vie peut
 * avoir connus ; en partie, le moteur sait qui, parmi les présents, est assez
 * âgé et d'ici pour en être témoin. Le récit reçoit la liste, il n'en déduit
 * rien. Module PUR.
 */

/** Au plus tant de faits par ville : le bloc Ville voyage avec la scène. */
export const FAITS_DE_MEMOIRE_MAX = 12;
/** Au plus tant de témoins et de faits par témoin dans un tour. */
const TEMOINS_MAX = 2;
const FAITS_PAR_TEMOIN = 3;

const FLEAUX: Readonly<Record<string, string>> = {
  epidemic: "une épidémie",
  famine: "une famine",
  flood: "une crue",
  storm: "une tempête",
  earthquake: "un séisme",
  fire: "un incendie",
  locusts: "les sauterelles",
  eruption: "une éruption",
  ruin: "l'abandon de la ville",
  land_ruined: "la terre qui a cédé",
};

type Memoire = NonNullable<SettlementHistoryPresent["memory"]>;
type Especes = NonNullable<SettlementHistoryPresent["species"]>;

/** Les faits de la ville dont quelqu'un peut se souvenir : aussi loin que vit l'espèce la plus âgée de ses habitants. */
export function memoireDeLaVille(resume: HistorySummary, siteId: string, especes: Especes): Memoire {
  const brut = resume.towns.find((t) => t[0] === siteId);
  if (!brut) return [];
  const v = villeDuResume(brut);
  const nomDEtat = new Map(resume.states.map((e) => [e[0], e[1]]));
  const debut = resume.presentYear - Math.max(VIE_DE_REFERENCE, ...especes.map((e) => e.lifespan));
  const faits: Memoire = [];
  v.masters.forEach(([annee, maitre], k) => {
    if (k === 0) return;
    const nom = maitre === null ? null : nomDEtat.get(maitre);
    if (maitre === null) faits.push([annee, "la ville devenue libre"]);
    else if (nom) faits.push([annee, `la ville passée à ${nom}`]);
  });
  for (const f of v.scourges) if (FLEAUX[f.kind]) faits.push([f.year, FLEAUX[f.kind]]);
  // V4-50 : ce que la violence a marqué, en un mot ; le détail se dit à part, selon les réglages de la partie.
  for (const m of marquesDuResume(resume, siteId)) faits.push([m.year, { sack: "la ville mise à sac", massacre: "le massacre d'une minorité", purge: "une purge" }[m.form]]);
  if (v.refoundedYear !== null) faits.push([v.refoundedYear, "la ville refondée"]);
  for (const [site, annee, nom] of resume.oldNames ?? []) if (site === siteId) faits.push([annee, `la ville perdre son ancien nom, ${nom}`]);
  return faits
    .filter(([annee]) => annee >= debut && annee <= resume.presentYear)
    .sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]))
    .slice(-FAITS_DE_MEMOIRE_MAX);
}

/** Les espèces des peuples d'une ville, pour ceux que la carte en a dotés. */
export function especesDeLaVille(peuples: readonly string[], especes: ReadonlyMap<string, EspeceDePeuple>): Especes {
  return peuples.flatMap((p) => {
    const e = especes.get(p);
    return e ? [{ people: p, name: e.name, lifespan: e.lifespan, adult: e.adult, ...(e.births ? { births: e.births } : {}) }] : [];
  });
}

/** L'espèce d'une personne calculée, d'après son peuple. */
export function especeDe(o: Pick<Occupant, "people">, especes: Especes | undefined): Especes[number] | undefined {
  return o.people === null ? undefined : especes?.find((e) => e.people === o.people);
}

/** Les bornes d'âge d'une tranche, en part de la vie de l'espèce. */
const TRANCHES: Readonly<Record<Occupant["ageBand"], readonly [number, number]>> = { young: [0.2, 0.33], adult: [0.38, 0.6], elder: [0.7, 0.92] };

/** L'âge d'une personne calculée : le même à chaque visite, à la mesure de son espèce, jamais sous l'âge adulte. */
export function ageDeLOccupant(o: Pick<Occupant, "people" | "ageBand" | "seed">, especes: Especes | undefined): number {
  const e = especeDe(o, especes);
  const vie = e?.lifespan ?? VIE_DE_REFERENCE;
  const [min, max] = TRANCHES[o.ageBand];
  const u = (deriveSeed(o.seed, "age") % 1_000) / 1_000;
  return Math.max(e?.adult ?? ageAdulte(VIE_DE_REFERENCE), Math.round(vie * (min + (max - min) * u)));
}

/** Une personne présente qui vit ici, avec son âge. */
export interface PresentDIci {
  name: string;
  age: number;
}

/**
 * Qui, parmi les présents d'ici, a vu quoi : les deux plus âgés, trois faits
 * chacun, les plus anciens d'abord (ce sont ceux que les autres ne tiennent
 * que par ouï-dire). Personne quand nul n'a l'âge.
 */
export function temoinsParmi(presents: readonly PresentDIci[], memoire: Memoire | undefined, annee: number | null): { name: string; age: number; faits: [number, string][] }[] {
  if (!memoire || memoire.length === 0 || annee === null) return [];
  return [...presents]
    .sort((a, b) => b.age - a.age || a.name.localeCompare(b.name))
    .map((p) => ({ name: p.name, age: p.age, faits: memoire.filter(([y]) => aPuVoir(annee - p.age, y, annee)).slice(0, FAITS_PAR_TEMOIN) }))
    .filter((t) => t.faits.length > 0)
    .slice(0, TEMOINS_MAX);
}
