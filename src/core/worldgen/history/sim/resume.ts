import { SeededRng } from "../../../dice/rng";
import { deriveSeed } from "../../seed";
import { givenName } from "../noms";
import type { RecettesSim } from "./etat";
import { enversDuResume } from "./envers";
import { financesDuPresent } from "./finances";
import { travailDuPresent } from "./travailDuPresent";
import { onSeTait } from "./silence";
import { convoisDuPresent, pactesDuPresent } from "./pactes";
import { faitsDeLaParente, travailParente } from "./parente";
import { prixDuTravailDuPresent } from "./prixDuTravail";
import { possedantsDeLHistoire } from "./travail";
import { formeDeSociete } from "../../groupes";
import { languesDuPresent } from "./languesDuPresent";
import { MARCHES_AUX_CAPTIFS } from "../../servitude";
import { marcheDe } from "./servitude";
import { nomDuGroupe } from "./contestations";
import { formeLueDansLHistoire } from "./formeLue";
import { maisonPermise } from "../../guilde";
import { guildeDeLAnnee, panneauCache } from "./guilde";
import { societeDeLaVille } from "./societe";
import { CLES_D_INSTITUTIONS, ORIGINES_D_INSTITUTION, STATUTS_DE_GUILDE } from "../../societe";
import { languesDuMonde } from "../../langue";
import { FAMILLES_DE_DENREES } from "../../../economie/familles";
import { POLITIQUES } from "../../../economie/politiques";
import { FOIS_MAX, STATUTS_DE_FOI } from "../../courants";
import { ecartsHerites, faitsDesFois } from "../../doctrine";
import { NB_INTIMES } from "../../intime";
import { capitaleDe, rapportDesFois, religionPremiere } from "./religions";
import type { AbstractWorld } from "../../world";
import { GENRES_DE_FLEAU, type HistorySummary } from "../../../schemas/blocks/historySummary";
import type { Simulation } from "./pas";
import { climatsDesPeuples, ligneesDeLaVille } from "./lignees";
import { eventId, idOf } from "./journal";
import type { MondeSim } from "./monde";
import { corpsDuPresent } from "./corps";
import type { WorldSimState } from "./etat";
import { CLES_DE_TRACES, CRISES } from "../../reponses";
import { estUnSavoir } from "../../savoirs";
import { intimatesAuRang, moresAuRang, valuesAuRang } from "./moeurs";
import { passagesDe } from "./passages";
import { sousEmbargo } from "./economie";
import { resteDeLaBande } from "./mesures";
import { pille } from "./territoires";
import { CAUSES_DE_BANDE, GENRES_DE_BANDE } from "../../bandes";
import { bandeAuPresent } from "./bandeAuPresent";
import { GENRES_DE_PASSAGE } from "../../passages";
import { tracesDeLaVille } from "./reponses";
import { puissancesAuPresent } from "./puissances";
import { marquesDeLaVille } from "./violences";
import { natureAuRang } from "./nature";

/**
 * V3.2-193 (spec §7.2, lignes directrices) — le résumé compact de l'histoire,
 * lu dans l'état final de la simulation et dans son journal : par ville, ses
 * maîtres successifs, sa population la plus haute, son abandon et ses
 * fléaux ; par État, sa vie et sa plus grande étendue ; les ruines du
 * présent ; les rancunes d'États au présent. Le format est celui de
 * `zHistorySummary`, en tableaux. Ne tire aucun dé.
 */

const arrondi2 = (n: number) => Math.round(n * 100) / 100;

/** Un peuple compte au résumé dès 5 % de la ville. */
const PART_MIN_DE_PEUPLE = 0.05;

/** Les fléaux d'une ville à plat (année, rang du genre), sans doublon. */
function fleauxAPlat(fleaux: readonly (readonly [number, string, number])[]): number[] {
  const vus = new Set<string>();
  const out: number[] = [];
  for (const [annee, genre] of fleaux) {
    const rang = (GENRES_DE_FLEAU as readonly string[]).indexOf(genre);
    const cle = `${annee}:${genre}`;
    if (rang < 0 || vus.has(cle)) continue;
    vus.add(cle);
    out.push(annee, rang);
  }
  return out;
}

/** Un courant suivi par moins d'une personne sur vingt ne se voit pas. */
const FOI_VISIBLE = 0.05;

export function resumeDeLHistoire(sim: Simulation, world: AbstractWorld, climate: HistorySummary["climate"]): HistorySummary {
  const { state, monde, journal } = sim;
  const pop = state.population;
  const idEtat = (e: number) => (e >= 0 ? (state.states[e]?.id ?? null) : null);

  // Le journal dit la première fondation et la dernière refondation ; l'état ne garde que la dernière fondation.
  const premiereFondation = new Map<string, number>();
  const refondation = new Map<string, number>();
  for (const e of journal) {
    if (e.kind === "founding" && !premiereFondation.has(e.siteId)) premiereFondation.set(e.siteId, e.year);
    if (e.kind === "refounding") refondation.set(e.siteId, e.year);
  }

  const towns: HistorySummary["towns"] = [];
  monde.siteIds.forEach((siteId, i) => {
    const fondee = premiereFondation.get(siteId) ?? pop.fondeeEn[i] ?? null;
    if (fondee === null && pop.ruinee[i] === null) return;
    const peuples: Array<[string, number]> = [];
    for (let k = 0; k < monde.peupleIds.length; k++) {
      const part = arrondi2(pop.parts[i * pop.nbParts + k] ?? 0);
      if (part >= PART_MIN_DE_PEUPLE) peuples.push([monde.peupleIds[k], part]);
    }
    towns.push([
      siteId,
      fondee,
      state.politique.maitres[i].map(([annee, e]) => [annee, idEtat(e)] as [number, string | null]),
      Math.round(pop.popMax[i]),
      pop.popMaxAnnee[i],
      pop.ruinee[i],
      refondation.get(siteId) ?? null,
      fleauxAPlat(state.fleaux[i]),
      state.sites[i].founded ? peuples : [],
    ]);
  });

  const states: HistorySummary["states"] = state.states
    .filter((s) => s.naissance !== null || s.capitales.length > 0 || s.founded)
    .map((s) => [s.id, s.name, s.naissance, s.mort, s.causeDeMort, s.capitales.map(([a, v]) => [a, v] as [number, string]), [s.etendueMaxAnnee, s.etendueMax], s.mort !== null ? [...s.etendueMaxVilles] : []]);

  const noms = new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.name]));
  const libres = new Map((world.freeSites ?? []).map((f) => [f.id, f]));
  const ruins: HistorySummary["ruins"] = [];
  monde.siteIds.forEach((siteId, i) => {
    const abandon = pop.ruinee[i];
    if (state.sites[i].founded || abandon === null) return;
    const libre = libres.get(siteId);
    const dernier = [...state.politique.maitres[i]].reverse().find(([, e]) => e >= 0);
    ruins.push([
      siteId,
      noms.get(siteId) ?? siteId,
      libre ? [libre.link.siteId, Math.round(libre.link.distanceKm)] : null,
      premiereFondation.get(siteId) ?? pop.fondeeEn[i] ?? null,
      abandon,
      pop.causeDeRuine[i],
      dernier ? idEtat(dernier[1]) : null,
    ]);
  });

  const vivant = (e: number) => e >= 0 && state.states[e]?.founded === true && state.states[e]?.mort === null;
  // Une rancune par paire d'États et par ville : les poids s'ajoutent, la source est la plus lourde.
  const parCle = new Map<string, HistorySummary["grudges"][number]>();
  const lourdeur = new Map<string, number>();
  state.guerres.rancunes.forEach((liste, e) => {
    if (!vivant(e)) return;
    for (const r of liste) {
      if (!vivant(r.contre)) continue;
      const ville = r.ville >= 0 ? monde.siteIds[r.ville] : null;
      const cle = `${e}|${r.contre}|${ville ?? ""}`;
      const deja = parCle.get(cle);
      if (deja === undefined) {
        parCle.set(cle, [state.states[e].id, state.states[r.contre].id, ville, r.poids, r.source]);
        lourdeur.set(cle, r.poids);
        continue;
      }
      deja[3] += r.poids;
      if (r.poids > (lourdeur.get(cle) ?? 0)) {
        deja[4] = r.source;
        lourdeur.set(cle, r.poids);
      }
    }
  });
  const grudges: HistorySummary["grudges"] = [...parCle.values()].map(([a, b, v, poids, source]) => [a, b, v, arrondi2(poids), source]);

  // V4-345 : ce que garde chaque ruine, à retrouver en jeu. Rien au réglage `savoirs` simple.
  const ruinLore = ruins.flatMap(([siteId]): NonNullable<HistorySummary["ruinLore"]> => {
    const garde = state.reponses?.ruines?.[monde.siteIds.indexOf(siteId)];
    const cle = garde && CLES_DE_TRACES[garde[0]];
    return cle && estUnSavoir(cle) ? [[siteId, cle]] : [];
  });
  return { __v: 1, startYear: sim.startYear, presentYear: state.presentYear, climate, towns, states, ruins, ...(ruinLore.length > 0 ? { ruinLore } : {}), grudges, present: presentDeLaSimulation(sim, world) };
}

/** Une famine finie depuis moins de tant d'années pèse encore sur les prix (V3.2-195). */
export const FAMINE_RECENTE_ANS = 2;
/** Une épidémie finie depuis moins de tant d'années se raconte encore. */
export const EPIDEMIE_RECENTE_ANS = 5;
/** V4-48 — une monnaie se remarque dès que les prix ont monté d'un vingtième. */
export const PRIX_NOTABLE = 1.05;
/** V4-42 — la magie d'une ville ne se retient qu'à partir d'ici : en dessous, on n'y en trouve presque pas. */
export const MAGIE_NOTABLE = 0.15;
/** V4-217 — en dessous, une ville est ordinaire et le résumé ne la nomme pas (en centièmes). */
export const PART_NOTABLE = 5;
export const VICE_NOTABLE = 8;
/** Les réfugiés comptent s'ils sont arrivés depuis moins de tant d'années. */
export const REFUGIES_ANS = 10;

/**
 * V3.2-195 (spec §7.5) — le présent que le jeu lit : par ville de la carte
 * frappée récemment, sa famine, son épidémie et ses réfugiés ; par État
 * vivant, sa stabilité et sa guerre en cours ; par région, l'écart de
 * température et la sécheresse en cours ; V4-35 : les mœurs de chaque ville. Lu dans l'état final et le journal,
 * sans dé. Seules les villes touchées entrent dans `towns`, pour peser peu.
 */
export function presentDeLaSimulation(sim: Pick<Simulation, "state" | "monde" | "journal">, world: AbstractWorld, presentYear?: number): NonNullable<HistorySummary["present"]> {
  const { state, monde, journal } = sim;
  // V3.2-196 : après le présent, le « présent » est l'année où en est le monde.
  const present = presentYear ?? state.presentYear;
  const indice = new Map(monde.siteIds.map((id, i) => [id, i]));
  const n = monde.siteIds.length;

  const famine: Array<[number, number | null, number, string] | null> = new Array(n).fill(null);
  const refugies = new Array<number>(n).fill(0);
  const epidemies = journal.filter((e) => e.kind === "epidemic");
  const guerreDe = new Map<string, string>();
  for (const e of journal) {
    if (e.kind === "famine" && (e.endYear === null || e.endYear >= present - FAMINE_RECENTE_ANS)) {
      for (const id of e.siteIds) {
        const i = indice.get(id);
        if (i !== undefined && (famine[i] === null || (famine[i]?.[0] ?? 0) <= e.year)) famine[i] = [e.year, e.endYear, arrondi2(Math.min(1, e.severity)), idOf(e)];
      }
    } else if (e.kind === "exodus" && e.year >= present - REFUGIES_ANS && e.toSiteIds.length > 0) {
      const part = e.people / e.toSiteIds.length;
      for (const id of e.toSiteIds) {
        const i = indice.get(id);
        if (i !== undefined) refugies[i] += part;
      }
    } else if (e.kind === "violence" && e.toSiteId !== null && e.year >= present - REFUGIES_ANS) {
      // V4-50 : qui fuit un sac ou un massacre arrive aussi quelque part.
      const i = indice.get(e.toSiteId);
      if (i !== undefined) refugies[i] += e.fled;
    } else if (e.kind === "war" && (e.endYear === null || e.endYear >= present - 1)) {
      for (const id of [...e.attackers, ...e.defenders]) guerreDe.set(id, idOf(e));
    }
  }

  const towns: NonNullable<HistorySummary["present"]>["towns"] = [];
  monde.siteIds.forEach((siteId, i) => {
    if (!state.sites[i].founded) return;
    const jusqua = state.catastrophes.maladeJusqua[i];
    let epidemie: [number, number | null, string] | null = null;
    if (jusqua !== null && jusqua >= present - EPIDEMIE_RECENTE_ANS) {
      // L'épidémie dont la durée couvre la dernière année de maladie ; celle qui nomme la ville d'abord.
      const couvre = epidemies.filter((e) => e.year <= jusqua && (e.endYear ?? present) >= jusqua);
      const source = couvre.find((e) => e.siteIds.includes(siteId) || e.originSiteId === siteId) ?? couvre[0];
      if (source) epidemie = [source.year, jusqua >= present - 1 ? null : jusqua, idOf(source)];
    }
    const arrives = Math.round(refugies[i]);
    if (famine[i] === null && epidemie === null && arrives === 0) return;
    towns.push([siteId, famine[i], epidemie, arrives]);
  });

  const states: NonNullable<HistorySummary["present"]>["states"] = state.states
    .filter((s) => s.founded && s.mort === null)
    .map((s) => [s.id, arrondi2(Math.max(0, Math.min(1, s.stabilite))), guerreDe.get(s.id) ?? null]);

  const regions: NonNullable<HistorySummary["present"]>["regions"] = monde.regionIds.map((id, r) => [
    id,
    arrondi2(state.climat.regionTemp[r] ?? 0),
    (state.climat.secheresseReste[r] ?? 0) > 0 ? 1 : 0,
  ]);

  // V4-84 : les guerres en cours, par camps, et les villes prises depuis un an (le commerce n'y passe plus).
  const id = (e: number) => state.states[e]?.id;
  const ids = (es: readonly number[]) => es.flatMap((e) => (id(e) === undefined ? [] : [id(e) as string]));
  const wars: NonNullable<HistorySummary["present"]>["wars"] = state.guerres.enCours.map((w) => [
    ids([w.chefs[0], ...w.allies[0]]),
    ids([w.chefs[1], ...w.allies[1]]),
    w.occupees.filter((_, k) => (w.prisesEn[k] ?? -Infinity) >= present - 1).flatMap((i) => (monde.siteIds[i] === undefined ? [] : [monde.siteIds[i]])),
  ]);

  // V4-289 : ce que les bandes prennent sur leurs routes, et les États fermés l'un à l'autre sans se battre.
  const tolls: NonNullable<NonNullable<HistorySummary["present"]>["tolls"]> = (state.bandes ?? []).filter(pille).map((b) => [b.id, Math.round(100 * (1 - resteDeLaBande(state, monde, b)))]);
  const enGuerre = new Set(wars.flatMap(([a, d]) => a.flatMap((x) => d.flatMap((y) => [`${x}|${y}`, `${y}|${x}`]))));
  const vivants = state.states.flatMap((s, e) => (s.founded && s.mort === null ? [e] : []));
  const embargoes = vivants.flatMap((a, k) => vivants.slice(k + 1).filter((b) => sousEmbargo(state, a, b) && !enGuerre.has(`${state.states[a].id}|${state.states[b].id}`)).map((b): [string, string] => [state.states[a].id, state.states[b].id]));

  // V4-35 : les mœurs des villes qui vivent, et celles dont chaque peuple est parti.
  const m = state.moeurs;
  const mores: NonNullable<HistorySummary["present"]>["mores"] = m && {
    towns: monde.siteIds.flatMap((siteId, i) => (state.sites[i].founded ? [[siteId, moresAuRang(m.villes, i)] as [string, ReturnType<typeof moresAuRang>]] : [])),
    peoples: monde.peupleIds.map((peuple, k) => [peuple, moresAuRang(m.peuples, k)]),
  };

  // V4-49 : et leurs usages de l'intime.
  const intimes = m?.intimes;
  const intimates: NonNullable<HistorySummary["present"]>["intimates"] =
    intimes && monde.siteIds.flatMap((siteId, i) => (state.sites[i].founded ? [[siteId, intimatesAuRang(intimes, i)] as [string, ReturnType<typeof intimatesAuRang>]] : []));

  // V4-270 : les valeurs nouvelles, par peuple, par État (sa capitale), et ce qui s'en écarte ville par ville.
  const values = valeursDuResume(state, monde);

  // V4-32 : de quels peuples descendent les gens de chaque ville qui vit.
  const climats = climatsDesPeuples(monde);
  const ancestry: NonNullable<HistorySummary["present"]>["ancestry"] = state.population.lignees && monde.peupleIds.length > 0 ? {
    seed: monde.graine,
    peoples: monde.peupleIds.map((id, k) => [id, climats[k]]),
    towns: monde.siteIds.flatMap((siteId, i) => {
      const lignees = state.sites[i].founded ? ligneesDeLaVille(state.population, i) : [];
      return lignees.length > 0 ? [[siteId, lignees.flat()] as [string, number[]]] : [];
    }),
  } : undefined;
  // V4-36 : ce que les crises ont laissé à chaque ville qui vit.
  const traces: NonNullable<HistorySummary["present"]>["traces"] = state.reponses && monde.siteIds.flatMap((siteId, i) => {
    const ici = state.sites[i].founded ? tracesDeLaVille(state, i) : [];
    return ici.length === 0 ? [] : [[siteId, ici.map((x) => [CLES_DE_TRACES.indexOf(x.key), x.since, CRISES.indexOf(x.crisis), x.borrowed ? 1 : 0])] as NonNullable<NonNullable<HistorySummary["present"]>["traces"]>[number]];
  });

  // V4-40 : les terres à bout des villes qui vivent.
  const land: NonNullable<HistorySummary["present"]>["land"] = state.terres && monde.siteIds.flatMap((siteId, i) => {
    const since = state.sites[i].founded ? state.terres!.cedee[i] : null;
    return since === null ? [] : [[siteId, monde.nature[i], since] as [string, number, number]];
  });

  // V4-328 : ce qui décide des maisons et que la page d'une ville ne sait pas trouver seule.
  const loin = monde.parente === "alive" ? travailParente(world, monde) : null;
  const kinship: NonNullable<HistorySummary["present"]>["kinship"] = loin === null ? undefined : monde.siteIds.flatMap((siteId, i): NonNullable<NonNullable<HistorySummary["present"]>["kinship"]> => {
    if (!state.sites[i].founded) return [];
    const f = faitsDeLaParente(state, monde, loin, i, present);
    const ligne: [string, number, 0 | 1, 0 | 1] = [siteId, f.land === "short" ? 1 : f.land === "ample" ? 2 : 0, f.away ? 1 : 0, f.hungry ? 1 : 0];
    // V4-332 : la page lit la même part des possédants que l'histoire.
    const possedants = monde.secteurs ? possedantsAuPresent(state, monde, i) : undefined;
    if (possedants !== undefined) return [[...ligne, Math.round(100 * possedants)]];
    return Object.keys(f).length === 0 ? [] : [ligne];
  });

  // V4-338 : ce que les trafics versent à la garde, par État, et ce qu'une rafle vient de faire descendre, par ville.
  const shadows: NonNullable<HistorySummary["present"]>["shadows"] = state.envers && enversDuResume(state, monde);

  // V4-44 : qui monte sur chaque trône, et ce qui s'y passe.
  const thrones: NonNullable<HistorySummary["present"]>["thrones"] = state.successions && state.states.flatMap((s, e) => {
    const trone = state.successions!.trones[e];
    if (!s.founded || s.mort !== null || !trone) return [];
    const x = trone.trouble && trone.trouble.jusqua > present - 1 ? trone.trouble : null;
    return [[s.id, trone.loi, trone.eligibles, x ? [x.genre, x.depuis, x.raison] : null] as NonNullable<NonNullable<HistorySummary["present"]>["thrones"]>[number]];
  });

  // V4-277 : le régime des États vivants, et ce qu'on y conteste ; les années de silence ne se disent pas.
  const reg = state.regimes;
  const nomsDesPeuples = new Map(world.cultures.map((c) => [c.id, c.name]));
  const regimes: NonNullable<HistorySummary["present"]>["regimes"] = reg && state.states.flatMap((s, e) => {
    const axes = reg.axes[e];
    if (!s.founded || s.mort !== null || !axes) return [];
    // V4-338 : là où s'opposer est interdit, il ne se montre qu'un murmure, si haut que la colère soit montée.
    const contests = reg.contestations[e]!.flatMap(([i, groupe, loi, degre, depuis]) => (degre < 0 || state.politique.maitre[i] !== e ? [] : [[monde.siteIds[i]!, groupe, nomDuGroupe(state, nomsDesPeuples, groupe), loi, onSeTait(state, i, e) ? 0 : degre, depuis] as [string, string, string | null, string, number, number]]));
    return [[s.id, [...axes], reg.vestiges[e]!.map((v) => [...v]), contests] as NonNullable<NonNullable<HistorySummary["present"]>["regimes"]>[number]];
  });

  // V4-279 : les pactes, et ce qui en tenait lieu avant eux : la tutelle et le mariage se lisent où ils sont, rien ne les recopie dans l'état.
  const pacts = state.diplomatie && pactesDuPresent(state);
  const { supplies, brokenSupplies } = convoisDuPresent(state, monde);

  // V4-50 : les marques de la violence, sur les villes qui vivent.
  const scars: NonNullable<HistorySummary["present"]>["scars"] = state.violences && monde.siteIds.flatMap((siteId, i) => {
    const ici = state.sites[i].founded ? marquesDeLaVille(state, i) : [];
    if (ici.length === 0) return [];
    const marques = ici.map(([annee, forme, force, etat, peuple]) => [annee, forme, Math.max(1, Math.round(force * 10)), state.states[etat]?.id ?? null, monde.peupleIds[peuple] ?? null] as [number, number, number, string | null, string | null]);
    return [[siteId, marques] as [string, typeof marques]];
  });

  // V4-219 : ce que la loi fait de la servitude, et les villes où des gens sont tenus ou vendus.
  const sv = state.servitude;
  const bondage: NonNullable<HistorySummary["present"]>["bondage"] = sv && {
    laws: state.states.flatMap((s, e) => (s.founded && s.mort === null ? [[s.id, [...sv.formes[e]]] as [string, number[]]] : [])),
    towns: monde.siteIds.flatMap((siteId, i) => {
      const part = state.sites[i].founded ? Math.round(100 * sv.asservis[i]) : 0;
      const marche = MARCHES_AUX_CAPTIFS.indexOf(marcheDe(state, monde, i));
      return part === 0 && marche === 0 ? [] : [[siteId, part, state.states[sv.origine[i]]?.id ?? null, marche] as [string, number, string | null, number]];
    }),
  };
  // V4-42 : les puissances en place, la magie des villes, les terres marquées, et ce qui a marqué la magie du monde.
  const pui = state.puissances;
  const surnaturel: Partial<Pick<NonNullable<HistorySummary["present"]>, "powers" | "magic" | "hallows" | "prodigies">> = pui
    ? {
        powers: puissancesAuPresent(state, monde),
        magic: monde.siteIds.flatMap((siteId, i) => (pui.magie[i] >= MAGIE_NOTABLE ? [[siteId, Math.min(10, Math.round(10 * pui.magie[i]))] as [string, number]] : [])),
        hallows: pui.terres.map(([i, sacree, depuis]) => [monde.siteIds[i], sacree, depuis]),
        prodigies: pui.prodiges.map(([i, ...reste]) => [monde.siteIds[i], ...reste]),
      }
    : {};

  // V4-279 : les corps qui ne sont d'aucun État.
  const bodies = corpsDuPresent(state, monde, (id) => world.sites.find((s) => s.id === id)?.name ?? id);

  const foi = state.religions && croyancesAuPresent(state, monde, world);

  // V4-39 : les classes et les institutions de chaque ville qui vit ; V4-352 : et ce que son État fait de la guilde.
  const guilde = maisonPermise(monde.guilde) ? guildeDeLAnnee(state, monde, state.year) : undefined;
  const societies: NonNullable<HistorySummary["present"]>["societies"] =
    state.societe &&
    monde.siteIds.flatMap((siteId, i) => {
      if (!state.sites[i].founded) return [];
      const statut = guilde?.statut(state.politique.maitre[i]);
      const s = societeDeLaVille(state, monde, i, guerreDe.has(state.states[state.politique.maitre[i]]?.id ?? ""), statut);
      const institutions = s.institutions.map((x) => [CLES_D_INSTITUTIONS.indexOf(x.key), x.since, x.force, ORIGINES_D_INSTITUTION.indexOf(x.origin), ...(x.status ? [STATUTS_DE_GUILDE.indexOf(x.status)] : [])] as [number, number, number, number, number?]);
      return [[siteId, s.classes, institutions, ...(panneauCache(state, i, statut) ? [1 as const] : [])] as [string, number[], typeof institutions, 1?]];
    });

  // V4-48 : les monnaies qui ont perdu de leur valeur, dès cinq centièmes.
  const mon = state.monnaie;
  const money = mon
    ? state.states.flatMap((s, e): NonNullable<NonNullable<HistorySummary["present"]>["money"]> => {
        const depuis = mon.altereeEn[e];
        if (!s.founded || s.mort !== null || depuis === null || mon.prix[e] < PRIX_NOTABLE) return [];
        return [[s.id, arrondi2(mon.prix[e]), eventId("debasement", depuis, s.id)]];
      })
    : [];

  // V4-87 : les édits en vigueur des États vivants.
  const edicts = (state.edits?.enVigueur ?? []).flatMap((siens, e): NonNullable<NonNullable<HistorySummary["present"]>["edicts"]> => {
    const s = state.states[e];
    if (!s?.founded || s.mort !== null) return [];
    return siens.map((x) => [s.id, POLITIQUES.indexOf(x.politique), FAMILLES_DE_DENREES.indexOf(x.famille), x.depuis]);
  });
  // V4-217 : le statut des commerces de l'ombre, et les villes où la drogue ou le vice pèsent plus que d'ordinaire.
  const vic = state.vice;
  const vice: NonNullable<HistorySummary["present"]>["vice"] = vic && {
    states: state.states.flatMap((s, e): Array<[string, [number, number, number, number]]> => {
      const st = vic.statut[e];
      return s.founded && s.mort === null && st?.length === 4 ? [[s.id, [st[0], st[1], st[2], st[3]]]] : [];
    }),
    towns: monde.siteIds.flatMap((id, i): Array<[string, number, number]> => {
      const part = Math.round(vic.consommateurs[i] * 100);
      const poids = Math.round(vic.vice[i] * 100);
      return state.sites[i].founded && (part >= PART_NOTABLE || poids >= VICE_NOTABLE) ? [[id, part, poids]] : [];
    }),
  };

  // V4-79 : le gibier et les prédateurs des pays qui s'écartent de l'ordinaire.
  const nat = state.nature;
  const nature: NonNullable<HistorySummary["present"]>["nature"] =
    nat &&
    monde.siteIds.flatMap((siteId, i) => {
      const rang = state.sites[i].founded ? natureAuRang(nat, i) : null;
      return rang === null ? [] : [[siteId, ...rang] as [string, number, number]];
    });

  return { towns, states, regions, wars, ...(mores ? { mores } : {}), ...(intimates ? { intimates } : {}), ...(values ? { values } : {}), ...(ancestry ? { ancestry } : {}), ...(nature ? { nature } : {}), ...(traces ? { traces } : {}), ...(land && land.length > 0 ? { land } : {}), ...(kinship ? { kinship } : {}), ...(kinship && world.rites && world.rites !== "none" ? { rites: world.rites } : {}), ...(world.services === "alive" ? { services: prixDuTravailDuPresent(state, monde) } : {}), ...(monde.secteurs !== undefined ? { labour: travailDuPresent(state, monde) } : {}), ...(state.finances ? { finances: financesDuPresent(state, monde, present) } : {}), ...(world.ombre === "alive" ? { shadow: 1 as const } : {}), ...(world.savoirs === "alive" ? { knowledge: 1 as const } : {}), ...(state.recettes ? { spells: sortsDuPresent(state.recettes, monde, world) } : {}), ...(world.parole === "alive" ? { speech: 1 as const } : {}), ...(world.fois === "alive" ? { worship: 1 as const } : {}), ...(world.coutumes === "alive" ? { customs: 1 as const } : {}), ...(world.langues === "peoples" ? { languages: languesDuPresent(state, monde, world, present) } : {}), ...(shadows && shadows.length > 0 ? { shadows } : {}), ...(thrones ? { thrones } : {}), ...(regimes ? { regimes } : {}), ...(pacts && pacts.length > 0 ? { pacts } : {}), ...(bodies.length > 0 ? { bodies } : {}), ...(supplies.length > 0 ? { supplies } : {}), ...(brokenSupplies.length > 0 ? { brokenSupplies } : {}), ...(scars && scars.length > 0 ? { scars } : {}), ...(foi ?? {}), ...surnaturel, ...(societies ? { societies } : {}), ...(bondage ? { bondage } : {}), ...(money.length > 0 ? { money } : {}), ...(edicts.length > 0 ? { edicts } : {}), ...(vice ? { vice } : {}), ...(state.routes?.foireDepuis ? { passages: ceuxQuiViennent(world, monde, state) } : {}), ...(state.bandes ? { bands: bandesDuPresent(world, monde, state) } : {}), ...(tolls.length > 0 ? { tolls } : {}), ...(embargoes.length > 0 ? { embargoes } : {}) };
}

/** V5-38 — les sorts trouvés, au nom de qui les a trouvés dans la langue de son peuple, et qui les tient aujourd'hui. */
function sortsDuPresent(r: RecettesSim, monde: MondeSim, world: AbstractWorld): NonNullable<NonNullable<HistorySummary["present"]>["spells"]> {
  const langues = languesDuMonde(world);
  const peupleDe = new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.cultureId]));
  const rang = new Map(r.trouvees.map(([k], n) => [k, n]));
  // Du plus simple au plus coûteux : la page les dit dans cet ordre.
  const rangs = (sorts: readonly number[]) => [...sorts].sort((a, b) => monde.sorts![a]![2] - monde.sorts![b]![2] || a - b).map((k) => rang.get(k)!);
  return {
    found: r.trouvees.map(([k, annee, i]) => {
      const [cle, nom, cout] = monde.sorts![k]!;
      const siteId = monde.siteIds[i]!;
      return [cle, nom, cout, annee, siteId, givenName(new SeededRng(deriveSeed(world.seed, "history:recettes:nom", cle)), langues.get(peupleDe.get(siteId) ?? ""))];
    }),
    towns: monde.siteIds.flatMap((id, i): Array<[string, number[]]> => (r.villes[i]?.length ? [[id, rangs(r.villes[i]!)]] : [])),
    ruins: monde.siteIds.flatMap((id, i): Array<[string, number[]]> => (r.ruines[i]?.length ? [[id, rangs(r.ruines[i]!)]] : [])),
  };
}

/** V4-52 — les courants encore suivis, et ce que chaque ville pratique : le sien d'abord, puis les autres selon ce que son maître en fait. */
function croyancesAuPresent(state: WorldSimState, monde: MondeSim, world: AbstractWorld): Pick<NonNullable<HistorySummary["present"]>, "creeds" | "faiths" | "doctrines"> {
  const r = state.religions!;
  const t = { indiceDe: new Map(monde.siteIds.map((id, i) => [id, i])) };
  const rangs = new Map<number, number>();
  const rang = (k: number) => {
    if (!rangs.has(k)) rangs.set(k, rangs.size);
    return rangs.get(k)!;
  };
  const faiths = monde.siteIds.flatMap((siteId, i) => {
    const premier = state.sites[i].founded ? religionPremiere(r, i) : -1;
    if (premier < 0) return [];
    const part = (k: number) => r.parts[i * r.capacite + k];
    const maitre = state.politique.maitre[i] ?? -1;
    const autres = r.ids.map((_, k) => k).filter((k) => k !== premier && part(k) >= FOI_VISIBLE).sort((a, b) => part(b) - part(a) || a - b);
    const ici = [premier, ...autres.slice(0, FOIS_MAX - 1)].map((k): [number, number, number] => {
      const statut = k === premier ? "first" : maitre >= 0 && rapportDesFois(state, capitaleDe(state, t, maitre), maitre, k) === "persecution" ? "hidden" : "tolerated";
      return [rang(k), Math.max(1, Math.round(part(k) * 10)), STATUTS_DE_FOI.indexOf(statut)];
    });
    return [[siteId, ici] as [string, typeof ici]];
  });
  const creeds = [...rangs.keys()].map((k): [string, string, string | null, number[]] => [r.ids[k], r.noms[k], r.racine[k] === k ? null : r.noms[r.racine[k]], r.ecarts[k]]);
  return { creeds, faiths, doctrines: doctrinesAuPresent(state, monde, world, [...rangs.keys()]) };
}

/** V4-384 (spec §25.7) — de quoi déduire la doctrine de ces fois : ce que tiennent les villes où on les suit, d'où elles viennent, et les dieux de leur religion mère. */
function doctrinesAuPresent(state: WorldSimState, monde: MondeSim, world: AbstractWorld, suivies: readonly number[]): NonNullable<HistorySummary["present"]>["doctrines"] {
  const r = state.religions!;
  const m = state.moeurs;
  const vivantes = monde.siteIds.flatMap((_, i) => {
    if (!state.sites[i]!.founded) return [];
    const valeurs = [...(m ? moresAuRang(m.villes, i) : []), ...(m?.intimes ? intimatesAuRang(m.intimes, i) : new Array<number>(NB_INTIMES).fill(0)), ...(m?.valeurs ? valuesAuRang(m.valeurs, i) : [])].map((x) => x / 10);
    return [{ i, poids: state.population.pop[i]!, valeurs }];
  });
  const climats = climatsDesPeuples(monde);
  const ligneeDe = (k: number): number[][] => (r.parent[k]! < 0 ? [] : [...ligneeDe(r.parent[k]!), r.ecarts[r.parent[k]!]!]);
  // Un courant devenu une religion à part garde les dieux de la carte : on remonte toute la lignée, pas seulement sa famille.
  const premiere = (k: number): number => (r.parent[k]! < 0 ? k : premiere(r.parent[k]!));
  return faitsDesFois({
    graine: monde.graine,
    religions: world.religions ?? [],
    peuples: new Map(monde.peupleIds.map((id, k) => [id, climats[k] ?? null])),
    langues: languesDuMonde(world),
    monde: vivantes,
    fois: suivies.map((k) => ({
      id: r.ids[k]!,
      racine: r.ids[premiere(k)]!,
      born: r.motif[k]! >= 0 && r.naissance[k] !== null ? [r.motif[k]!, r.naissance[k]!] : null,
      inherited: ecartsHerites(ligneeDe(k), r.ecarts[k]!),
      villes: vivantes.flatMap((v) => (r.parts[v.i * r.capacite + k]! > 0 ? [{ poids: v.poids * r.parts[v.i * r.capacite + k]!, valeurs: v.valeurs }] : [])),
    })),
  });
}

/** V4-215 — ce que les villes de la carte voient du calendrier des passages : leur foire, leurs pèlerins, les réfugiés qui y arrivent. */
function ceuxQuiViennent(world: AbstractWorld, monde: Simulation["monde"], state: Simulation["state"]): NonNullable<NonNullable<HistorySummary["present"]>["passages"]> {
  const noms = new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.name]));
  const surLaCarte = new Set(world.sites.map((s) => s.id));
  return passagesDe(world, monde, state).flatMap((p) => {
    const genre = GENRES_DE_PASSAGE.indexOf(p.genre);
    if (p.genre === "foire") return [[genre, p.ville, p.semaines, null] as [number, string, number[] | null, string | null]];
    if (p.genre === "pelerinage") return [[genre, p.ville, p.semaines, state.religions?.noms[state.religions.ids.indexOf(p.religionId ?? "")] ?? null] as [number, string, number[] | null, string | null]];
    if (p.genre === "refugies") return p.liens.map((l) => [genre, l.vers, p.semaines, noms.get(p.ville) ?? null] as [number, string, number[] | null, string | null]);
    return [];
  }).filter(([, ville]) => surLaCarte.has(ville));
}

/** V4-216 — les bandes vivantes, pour les villes qui en parlent. */
function bandesDuPresent(world: AbstractWorld, monde: Simulation["monde"], state: Simulation["state"]): NonNullable<NonNullable<HistorySummary["present"]>["bands"]> {
  const langues = languesDuMonde(world);
  return (state.bandes ?? []).map((b) => {
    const vue = bandeAuPresent(world, monde, state, b, langues);
    return [b.id, GENRES_DE_BANDE.indexOf(b.genre), CAUSES_DE_BANDE.indexOf(b.cause), vue.villeId, b.effectif, vue.chefs, b.liens.map((j, k) => [monde.siteIds[j], vue.vers[k]] as [string, string]), vue.ville];
  });
}

/** Un écart d'une ville à la capitale de son État ne se garde qu'à partir de trois dixièmes : à deux, Anteau en garde 19 ko, au-delà des 12 permis (§1.15) ; à trois, 4 ko. */
const ECART_GARDE = 3;

/** V4-270 — les valeurs nouvelles au résumé ; absentes d'un état qui ne les porte pas. */
function valeursDuResume(state: WorldSimState, monde: MondeSim): NonNullable<HistorySummary["present"]>["values"] {
  const m = state.moeurs;
  if (!m?.valeurs || !m.valeursDesPeuples) return undefined;
  const v = m.valeurs;
  const indiceDe = new Map(monde.siteIds.map((id, i) => [id, i]));
  const capitale = state.states.map((_, e) => {
    const c = capitaleDe(state, { indiceDe }, e);
    return c >= 0 && state.sites[c]!.founded && state.states[e]!.mort === null ? c : -1;
  });
  const states = state.states.flatMap((s, e) => (capitale[e]! >= 0 ? [[s.id, valuesAuRang(v, capitale[e]!)] as [string, number[]]] : []));
  const towns = monde.siteIds.flatMap((siteId, i) => {
    if (!state.sites[i]!.founded) return [];
    const e = state.politique.maitre[i] ?? -1;
    const base = e >= 0 && capitale[e]! >= 0 ? valuesAuRang(v, capitale[e]!) : null;
    const ici = valuesAuRang(v, i);
    const ecarts = ici.flatMap((x, a) => (base ? Math.abs(x - base[a]!) >= ECART_GARDE : x !== 0) ? [[a, x] as [number, number]] : []);
    return ecarts.length > 0 ? [[siteId, ecarts] as [string, [number, number][]]] : [];
  });
  return { peoples: monde.peupleIds.map((id, k) => [id, valuesAuRang(m.valeursDesPeuples!, k)]), states, towns };
}

/** La part des possédants au présent du monde : la ville est en guerre si son État mène ou suit une guerre en cours. */
function possedantsAuPresent(state: WorldSimState, monde: MondeSim, i: number): number | undefined {
  const e = state.politique.maitre[i]!;
  const enGuerre = e >= 0 && state.guerres.enCours.some((g) => g.chefs.includes(e) || g.allies.some((camp) => camp.includes(e)));
  const v = formeLueDansLHistoire(state, monde, i, enGuerre);
  return possedantsDeLHistoire(state, monde, i, v, formeDeSociete(v));
}
