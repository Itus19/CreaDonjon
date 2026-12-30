import type { FormeDeSociete, VilleDeForme } from "../../groupes";
import { constructsAuTravail, mortsAuTravail, negoceDeLaVille, partDesPossedants, SECTEURS, type Bras, type Secteur, type VilleDuTravail } from "../../travail";
import { CRANS } from "../../coutumes";
import { jugementsDeLAnnee, PRATIQUES_JUGEES_PAR_LA_SIMULATION } from "./scandales";
import { CLES_DE_TRACES } from "../../reponses";
import { CAPACITE_PAR_HABITANT } from "./monde";
import { USURE_MAX } from "./terres";
import type { MondeSim } from "./monde";
import type { WorldSimState } from "./etat";

/**
 * V4-332 (`specs/societes.md` §5.3 et §5.4) — la ville `i` de l'histoire lue
 * comme une ville qui travaille : les mêmes tables que sa page, sur ce que
 * l'état garde déjà (la forme, les édits de son État, sa loi de servitude). Rien
 * n'est gardé : un monde où le travail est resté simple n'appelle jamais ceci.
 */
export function villeDuTravailDeLHistoire(state: WorldSimState, monde: MondeSim, i: number, v: VilleDeForme, forme: FormeDeSociete): VilleDuTravail | null {
  const secteurs = monde.secteurs;
  if (secteurs === undefined) return null;
  const e = state.politique.maitre[i]!;
  const bras = brasDe(state, monde, i, state.year);
  const poids = Object.fromEntries(SECTEURS.map((s, k) => [s, secteurs[i * SECTEURS.length + k]!])) as Record<Secteur, number>;
  poids.trade += negoceDeLaVille(v.population);
  return {
    forme,
    valeurs: v.valeurs,
    population: v.population,
    emprise: v.emprise,
    institutions: v.institutions,
    politiques: e < 0 ? [] : (state.edits?.enVigueur[e] ?? []).map((x) => ({ policy: x.politique, family: x.famille })),
    servitude: e < 0 ? null : (state.servitude?.formes[e] ?? null),
    asservis: v.asservis,
    poids,
    ...lesLoisDuTravail(state, i),
    ...(bras ? { bras } : {}),
    ...(mortsIci(state, monde, i, v) ? { mortsAuTravail: true } : {}),
    ...(constructsAuTravail(v, v.richesse) ? { constructs: true } : {}),
  };
}

const RELEVER = PRATIQUES_JUGEES_PAR_LA_SIMULATION.indexOf("animate_dead");
const [FROWNED, ECOLE] = [CRANS.indexOf("frowned"), CLES_DE_TRACES.indexOf("magic_school")];
/** §5.9 : relever les morts y est au plus mal vu, et quelqu'un sait le faire (une école, une école de magie). */
function mortsIci(state: WorldSimState, monde: MondeSim, i: number, v: VilleDeForme): boolean {
  const savoir = v.institutions.some((x) => x.cle === "school") || (state.reponses?.traces[i] ?? []).some((x) => x[0] === ECOLE);
  if (!savoir || RELEVER < 0 || state.moeurs?.valeurs === undefined) return false;
  const rang = jugementsDeLAnnee(state, monde, i, state.year)[RELEVER]!;
  return mortsAuTravail(rang <= FROWNED ? (rang === FROWNED ? "mal_vue" : "admise") : "interdite", savoir);
}

const [PLAFOND, ENCLOSURE] = [CLES_DE_TRACES.indexOf("wage_cap"), CLES_DE_TRACES.indexOf("enclosure")];
export function lesLoisDuTravail(state: WorldSimState, i: number): Pick<VilleDuTravail, "lois"> | Record<string, never> {
  const traces = state.reponses?.traces[i];
  if (!traces || traces.length === 0) return {};
  const wage_cap = traces.some((x) => x[0] === PLAFOND);
  const enclosure = traces.some((x) => x[0] === ENCLOSURE);
  return wage_cap || enclosure ? { lois: { ...(wage_cap ? { wage_cap } : {}), ...(enclosure ? { enclosure } : {}) } } : {};
}

/** Un cinquième des gens perdu en dix ans : les bras manquent (§5.6). */
const PERTE_QUI_MANQUE = 0.2;
const ANS_DE_LA_PERTE = 10;
/** La ville est à saturation, la terre lasse : les bras abondent ; elle manque à qui possède. Les seuils de la parenté (`sim/parente.ts`). */
const CHARGE_PLEINE = 0.9;
const TERRE_FATIGUEE = 0.5;

/** La charge de la terre de la ville : ce qu'elle nourrit, rapporté à ce qu'elle porte. */
const chargeDe = (state: WorldSimState, monde: MondeSim, i: number) => (state.population.pop[i]! * CAPACITE_PAR_HABITANT * monde.facteurTerre[i]!) / monde.capacite[i]!;

/**
 * Les gens de chaque ville au fil des pas de la société (tous les cinq ans),
 * pour savoir ce qu'elle a perdu en dix ans. Hors de l'instantané, comme le
 * cache des jugements (`scandales.ts`) : une histoire reprise d'un instantané
 * relit, le temps de dix ans, le plus haut de la ville et son année.
 */
const RELEVES = new WeakMap<WorldSimState, { annee: number; pop: Float64Array }[]>();
export function releverLesBras(state: WorldSimState, year: number): void {
  const l = RELEVES.get(state) ?? [];
  if (l.at(-1)?.annee === year) return;
  l.push({ annee: year, pop: Float64Array.from(state.population.pop) });
  while (l.length > 0 && year - l[0]!.annee > ANS_DE_LA_PERTE) l.shift();
  RELEVES.set(state, l);
}

/** Les bras de la ville `i` cette année : `short`, `plenty`, ou ni l'un ni l'autre. */
export function brasDe(state: WorldSimState, monde: MondeSim, i: number, year: number): Bras | undefined {
  const p = state.population;
  const releves = RELEVES.get(state);
  let avant = 0;
  if (releves && releves.length > 0 && year - releves[0]!.annee >= ANS_DE_LA_PERTE / 2) for (const r of releves) avant = Math.max(avant, r.pop[i] ?? 0);
  else if (p.popMaxAnnee[i] != null && year - p.popMaxAnnee[i]! <= ANS_DE_LA_PERTE) avant = p.popMax[i]!;
  if (avant > 0 && p.pop[i]! < (1 - PERTE_QUI_MANQUE) * avant) return "short";
  return chargeDe(state, monde, i) >= CHARGE_PLEINE ? "plenty" : undefined;
}

/** La terre manque : la ville est pleine et sa terre lasse (§5.7, ce qui fait réclamer l'enclosure). */
export function terreManque(state: WorldSimState, monde: MondeSim, i: number): boolean {
  return chargeDe(state, monde, i) >= CHARGE_PLEINE && (state.terres?.usure[i] ?? 0) / USURE_MAX >= TERRE_FATIGUEE;
}

/**
 * La part des possédants de la ville, au centième : la page la garde ainsi, et
 * l'histoire lit la même valeur qu'elle. `undefined` là où le travail ne se lit pas.
 */
export function possedantsDeLHistoire(state: WorldSimState, monde: MondeSim, i: number, v: VilleDeForme, forme: FormeDeSociete): number | undefined {
  const t = villeDuTravailDeLHistoire(state, monde, i, v, forme);
  return t === null ? undefined : Math.round(100 * partDesPossedants(t)) / 100;
}

