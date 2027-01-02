import { tomberEnRuine } from "./sim/population";
import type { PouvoirEcrit } from "../politiqueEnVille";
import { ecrireLePouvoir, type EditEcrit } from "./sim/contestations";
import type { Cause } from "./sim/journal";
import { ecrireLesAlliances } from "./sim/diplomatieEcrite";
import { capitaleDe } from "./sim/religions";
import { tronesApres, type TroneApres } from "./apres";
import { loisDesTrones } from "./sim/successions";
import type { TimelineEntry } from "../../schemas/blocks/timeline";
import { seedForGame } from "../gameSeed";
import { especesDuMonde } from "../longevite";
import { phraseDeLaDecision } from "@/src/i18n/decisionsFr";
import { routesLibres } from "../liens";
import { zAbstractWorld, type AbstractWorld } from "../world";
import type { Chronicle, HistoryEvent } from "./simulate";
import { chronicleToTimelineEntries } from "./timeline";
import type { WorldSimState } from "./sim/etat";
import { depuisInstantane, versInstantane, type SimSnapshot } from "./sim/instantane";
import { idOf, importanceOf, seRaconte, toHistoryEvent, visibiliteApres, type SimEvent } from "./sim/journal";
import type { FaitQuiPese } from "./sim/faits";
import { avancerDesAnnees } from "./sim/pas";
import { indexerMonde } from "./sim/monde";
import { ROUTE } from "./sim/chemins";
import { liensTraces } from "./sim/routes";
import { finishCatastrophes } from "./sim/catastrophes";
import { finishRecoltes } from "./sim/recoltes";
import { finishGuerres } from "./sim/guerres";
import { presentDeLaSimulation } from "./sim/resume";
import { avecLesGrandsDonjons, venuesDesGrandsDonjons } from "./grandDonjon";
import { lieuEnResume } from "./lieuxAventure";
import { lieuxDuResume } from "./pagesDesLieux";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import { notesDeCause, sift } from "./sim/tamis";

/**
 * V3.2-196 (ADR 0135, ADR 0137, spec §8) — une absence : le monde vit les
 * années qui passent par le pas de l'histoire, convergence coupée, depuis
 * l'instantané gardé dans le bloc `generated_world`. Remplace l'ancienne
 * petite simulation à part (`guerresApres.ts`) : catastrophes, migrations,
 * guerres, révoltes et chutes ont désormais les mêmes règles qu'avant le
 * présent.
 *
 * Ce que rend la fonction, pour que le serveur l'écrive en une fois :
 * - le nouvel instantané ;
 * - les entrées de frise, triées par le tamis, chacune publique si le
 *   personnage peut l'avoir apprise (`visibiliteApres`), réservée au MJ sinon ;
 * - le monde généré à jour (maître et population des villes de la carte,
 *   capitales, fin des guerres de la carte), revalidé ;
 * - les guerres, les conquêtes et les populations, pour la narration
 *   d'ouverture et les pages des villes.
 *
 * Les fins de règne du pas (`ruler_death`) sont ignorées : les règnes nommés
 * restent ceux de `apres.ts`, qui lit la frise.
 *
 * Le wiki l'emporte (lignes directrices) : une population ou un maître que le
 * MJ a changés à la main sur la page d'une ville remplacent ceux de
 * l'instantané avant la première année.
 *
 * Pur et déterministe : même monde, même instantané, même graine de partie,
 * même absence.
 */

/** Où se trouve le personnage, pour dire ce qu'il a pu apprendre. */
export interface IciDuPersonnage {
  /** L'État de la ville où il se trouve (`null` : aucun, ou hors des villes de la carte). */
  etat: string | null;
  /** Les villes qu'il connaît (elles ont leur page) à moins de trois liens de lui. */
  villesConnuesProches: ReadonlySet<string>;
}

/** Ce que le wiki dit des villes qui ont leur page : la population de la page, l'État dont elle fait partie (`part_of`). */
export interface WikiDesVilles {
  populations?: ReadonlyMap<string, number>;
  maitres?: ReadonlyMap<string, string>;
  /** V4-277 — ce que le MJ a écrit du pouvoir, par ville ; seule une capitale compte. */
  pouvoirs?: ReadonlyMap<string, PouvoirEcrit>;
  /** V4-298 — les édits du personnage qui règne, par capitale. */
  edits?: ReadonlyMap<string, readonly EditEcrit[]>;
}

export interface GuerreDeLAbsence {
  debut: number;
  /** `null` : toujours en cours au retour. */
  fin: number | null;
  attackers: string[];
  defenders: string[];
  /** Le nom d'une guerre de la carte ; `null` pour une guerre née de la simulation. */
  name: string | null;
  vainqueurs: string[];
  /** Le personnage a pu l'apprendre (`visibiliteApres`) : seule une guerre publique se raconte à l'ouverture. */
  public: boolean;
}

export interface AbsenceDuMonde {
  /** Le nombre d'années simulées. */
  annees: number;
  instantane: SimSnapshot;
  world: AbstractWorld;
  /** Tout le journal de l'absence, sans tamis. */
  events: SimEvent[];
  entrees: TimelineEntry[];
  guerres: GuerreDeLAbsence[];
  conquetes: { year: number; siteId: string; de: string; vers: string; public: boolean }[];
  /** Les villes de la carte : population avant (monde généré) et après. */
  populations: { siteId: string; avant: number; apres: number }[];
  /** Les villes de la carte dont l'État a changé dans le monde généré (`null` : libre, ou tenue par un État hors de la carte). */
  maitres: { siteId: string; de: string | null; vers: string | null }[];
  /** Les États nés hors de la carte que l'absence a vus vivre, pour nommer ce qui les cite. */
  autresEtats: { id: string; name: string }[];
  /** Le présent que le jeu lit (V3.2-195), à l'année du retour : famines, épidémies, réfugiés, stabilité, climat. */
  present: NonNullable<HistorySummary["present"]>;
  /** V4-44 — chaque trône pendant ces années : sa loi, ses fins de règne, ses crises. */
  trones: Map<string, TroneApres>;
  /** L'écart global de température de la dernière année simulée, en °C. */
  ecartGlobalC: number;
  /** Les villes (de la carte ou non) dont le maître a changé entre le départ et le retour, avec l'année du retour − 1 (`null` : libre ou désertée). */
  changementsDeMaitre: { siteId: string; year: number; stateId: string | null }[];
  /** V4-364 — ce que les personnes en place ont décidé près du personnage, et pourquoi. Pour le MJ seul. */
  decisions: { stateId: string; year: number; text: string }[];
}

/** La frise garde tant d'événements par année d'absence (au moins `FRISE_MIN`). */
export const FRISE_PAR_AN = 3;
export const FRISE_MIN = 8;

/** Le wiki l'emporte : population et maître des pages des villes, avant la première année. */
export function appliquerLeWiki(state: WorldSimState, wiki: WikiDesVilles, emit: (event: HistoryEvent, cause?: Cause) => void = () => {}): void {
  const indice = new Map(state.sites.map((s, i) => [s.id, i]));
  for (const [siteId, pop] of wiki.populations ?? []) {
    const i = indice.get(siteId);
    if (i === undefined || !state.sites[i]!.founded) continue;
    // V5-14 : une ville vidée par le MJ tombe tout de suite. Sans cela, des migrants la repeuplaient dans l'année.
    if (pop === 0) tomberEnRuine(state, i, state.year, "declin", emit);
    else if (Math.round(state.population.pop[i]!) !== pop) state.population.pop[i] = pop;
  }
  for (const [siteId, stateId] of wiki.maitres ?? []) {
    const i = indice.get(siteId);
    const e = state.states.findIndex((s) => s.id === stateId && s.founded);
    if (i === undefined || e < 0 || !state.sites[i]!.founded || state.politique.maitre[i] === e) continue;
    state.politique.maitre[i] = e;
    state.politique.maitres[i]!.push([state.year, e]);
  }
  for (const [siteId, ecrit] of wiki.pouvoirs ?? []) {
    const i = indice.get(siteId);
    const e = i === undefined ? -1 : state.politique.maitre[i]!;
    if (i !== undefined && e >= 0 && capitaleDe(state, { indiceDe: indice }, e) === i) {
      ecrireLePouvoir(state, e, ecrit, wiki.edits?.get(siteId));
      ecrireLesAlliances(state, i, e, ecrit, emit);
    }
  }
}

/** Le monde tel que la simulation de la partie le voit : sa graine mêlée à celle de la partie (0 : celle du monde). */
export function mondeDeLaPartieDe(world: AbstractWorld, graineDePartie: number): AbstractWorld {
  return { ...world, seed: seedForGame(graineDePartie, world.seed) };
}

/**
 * Les entrées de frise d'événements de la simulation d'après le présent, une
 * par événement (identifiant stable), chacune publique si le personnage a pu
 * l'apprendre, réservée au MJ sinon. Partagé par l'absence et le rattrapage
 * d'une ville (V3.2-201).
 */
export function entreesDesEvenements(p: {
  racontes: readonly SimEvent[];
  world: AbstractWorld;
  debut: number;
  jusquA: number;
  notes?: Chronicle["notes"];
  autresEtats?: ReadonlyArray<{ id: string; name: string }>;
  ici: IciDuPersonnage;
}): TimelineEntry[] {
  const chronique: Chronicle = {
    startYear: p.debut,
    presentYear: p.jusquA,
    events: [],
    dropped: 0,
    ...(p.notes ? { notes: p.notes } : {}),
    lineages: { houses: [], rulers: [], events: [] },
    climate: { globalAnomalyC: 0, centuryTrendC: 0 },
    wealth: {},
    pastStates: (p.autresEtats ?? []).map((s) => ({ ...s, cultureId: null, capitalSiteId: "", foundedYear: null, endYear: null, endCause: null, capitals: [], peakYear: null, peakSiteIds: [] })),
  };
  const vus = new Set<string>();
  const entrees: TimelineEntry[] = [];
  for (const e of p.racontes) {
    const [entree] = chronicleToTimelineEntries({ ...chronique, events: [toHistoryEvent(e)] }, p.world);
    if (!entree || vus.has(entree.id)) continue;
    vus.add(entree.id);
    entrees.push({ ...entree, visibility: { level: visibiliteApres(e, p.ici), scopeId: null } });
  }
  return entrees;
}

export function vivreLAbsence(p: {
  world: AbstractWorld;
  instantane: SimSnapshot;
  /** L'année du retour : le monde vit jusqu'à la veille (les années `instantane.derniereAnnee + 1` à `jusquA − 1`). */
  jusquA: number;
  /** La graine de la partie (0 : celle du monde) ; deux parties du même monde ne vivent pas la même suite. */
  graineDePartie: number;
  wiki?: WikiDesVilles;
  /** V4-220 — les faits de la partie en attente : chacun passe au pas de son année. */
  faits?: readonly FaitQuiPese[];
  ici: IciDuPersonnage;
  /** V4-364 — ce que la frise et la partie disent des trônes : depuis quand on y règne, et ceux que le personnage tient. */
  trones?: { regnants: ReadonlyMap<string, number>; duPersonnage: readonly string[] };
}): AbsenceDuMonde {
  const depart = depuisInstantane(p.instantane);
  // V4-279 : un pacte que le MJ signe ou défait s'écrit au journal comme les autres.
  const ecrits: SimEvent[] = [];
  if (p.wiki) appliquerLeWiki(depart, p.wiki, (e, cause) => void ecrits.push({ ...e, importance: importanceOf(e), ...(cause ? { cause } : {}) }));
  const maitreDe = (st: WorldSimState, i: number) => (st.sites[i]!.founded && st.politique.maitre[i]! >= 0 ? st.states[st.politique.maitre[i]!]!.id : null);
  const maitresAuDepart = depart.sites.map((_, i) => maitreDe(depart, i));
  const annees = Math.max(0, p.jusquA - depart.year);
  const debut = depart.year;
  const mondeDeLaPartie = mondeDeLaPartieDe(p.world, p.graineDePartie);
  const { state, events: vecus } = avancerDesAnnees(depart, mondeDeLaPartie, annees, p.faits ?? [], {
    etats: p.ici.etat !== null ? [p.ici.etat] : [...new Set(depart.sites.flatMap((s, i) => (p.ici.villesConnuesProches.has(s.id) ? [maitresAuDepart[i]!] : [])).filter((x) => x !== null))],
    graineDuPasse: p.world.seed,
    regnants: p.trones?.regnants ?? new Map(),
    tronesDuPersonnage: p.trones?.duPersonnage ?? [],
    especes: especesDuMonde(p.world),
  });
  const events = [...ecrits, ...vecus];

  const etatsDeLaCarte = new Set(p.world.states.map((s) => s.id));
  const autresEtats = state.states.filter((s) => !etatsDeLaCarte.has(s.id)).map((s) => ({ id: s.id, name: s.name }));

  // Les guerres de la carte qui durent encore au présent et qui ont fini pendant l'absence : leur entrée de frise
  // (même identifiant que celle de l'histoire) reçoit sa fin, et le monde la retient.
  const anchors = p.world.anchors.map((a) => ({ ...a }));
  const finsDeLaCarte: SimEvent[] = [];
  for (const e of events) {
    if (e.kind !== "war_end") continue;
    const ancre = anchors.find((a) => a.endYear === null && a.startYear === e.warYear && a.attackers.includes(e.attackers[0]!) && a.defenders.includes(e.defenders[0]!));
    if (!ancre) continue;
    ancre.endYear = e.year;
    finsDeLaCarte.push({ kind: "war", year: ancre.startYear, endYear: e.year, attackers: [...ancre.attackers], defenders: [...ancre.defenders], name: ancre.name, imposed: true, importance: e.importance });
  }
  // Les guerres nées pendant l'absence et toujours en cours au retour : écrites sans fin (l'absence suivante les finira, même identifiant).
  const enCours: SimEvent[] = state.guerres.enCours
    .filter((w) => !w.imposee)
    .map((w) => {
      const ev: HistoryEvent = {
        kind: "war",
        year: w.debut,
        endYear: null,
        attackers: [w.chefs[0], ...w.allies[0]].map((e) => state.states[e]!.id),
        defenders: [w.chefs[1], ...w.allies[1]].map((e) => state.states[e]!.id),
        name: null,
        imposed: false,
      };
      return { ...ev, importance: importanceOf(ev) };
    });

  // La frise : le tamis sur l'absence (règnes exclus), plus les guerres à finir ou à prolonger.
  const journal = events.filter((e) => e.kind !== "ruler_death");
  const tamis = { startYear: debut, presentYear: Math.max(debut + 1, p.jusquA), etatsDeLaCarte: [...etatsDeLaCarte], citesDeLaCarte: p.world.sites.filter((s) => s.settlement.zone !== "bourg").map((s) => s.id) };
  const gardes = sift(journal, tamis, Math.max(FRISE_MIN, annees * FRISE_PAR_AN));
  const present = presentApres(mondeDeLaPartie, state, events);
  // V4-360 : la venue de qui creuse un grand donjon se raconte toujours.
  const venues = venuesDesGrandsDonjons(present.powers);
  if (venues.size > 0) journal.forEach((e, k) => void (e.kind === "power_rise" && venues.has(idOf(e)) && !gardes.includes(k) && gardes.push(k)));
  const notes = notesDeCause(journal, gardes, p.jusquA);
  // V4-220 : ce que la partie a changé se raconte toujours, sans passer au tamis.
  const racontes = [...gardes.map((i) => journal[i]!).filter((e) => e.kind !== "played_fact"), ...events.filter(seRaconte), ...finsDeLaCarte, ...enCours].sort((a, b) => a.year - b.year);
  const entrees = entreesDesEvenements({ racontes, world: p.world, debut, jusquA: p.jusquA, notes, autresEtats, ici: p.ici });

  // Les guerres racontées : finies (avec leur vainqueur) ou en cours.
  const finDe = (debutGuerre: number, attaquant: string) => events.find((e): e is Extract<SimEvent, { kind: "war_end" }> => e.kind === "war_end" && e.warYear === debutGuerre && e.attackers[0] === attaquant);
  const guerres: GuerreDeLAbsence[] = [...events.filter((e) => e.kind === "war"), ...finsDeLaCarte, ...enCours].flatMap((e) => {
    if (e.kind !== "war") return [];
    const fin = e.endYear === null ? undefined : finDe(e.year, e.attackers[0]!);
    const vainqueurs = fin?.winner === "attackers" ? e.attackers : fin?.winner === "defenders" ? e.defenders : [];
    return [{ debut: e.year, fin: e.endYear, attackers: e.attackers, defenders: e.defenders, name: e.name, vainqueurs, public: visibiliteApres(e, p.ici) === "public" }];
  });
  const conquetes = events.flatMap((e) => (e.kind === "town_taken" ? [{ year: e.year, siteId: e.siteId, de: e.fromStateId, vers: e.toStateId, public: visibiliteApres(e, p.ici) === "public" }] : []));

  const { world, populations, maitres } = mondeApresLAbsence(p.world, state, anchors);
  const changementsDeMaitre = state.sites.flatMap((site, i) => {
    const vers = maitreDe(state, i);
    return vers === maitresAuDepart[i] ? [] : [{ siteId: site.id, year: state.year - 1, stateId: vers }];
  });
  return {
    annees,
    instantane: versInstantane(state),
    world,
    events,
    entrees,
    guerres,
    conquetes,
    populations,
    maitres,
    autresEtats,
    trones: tronesApres(events, loisDesTrones(state)),
    present,
    ecartGlobalC: Math.round(state.climat.global * 100) / 100,
    changementsDeMaitre,
    decisions: decisionsDuPresent(state, events),
  };
}

/** V4-364 — les décisions du présent, avec leur vraie raison ; une guerre qui dure n'est pas encore au journal. */
function decisionsDuPresent(state: WorldSimState, events: readonly SimEvent[]): AbsenceDuMonde["decisions"] {
  const noms = new Map(state.states.map((s) => [s.id, s.name]));
  const maitre = new Map(state.sites.map((s, i) => [s.id, state.states[state.politique.maitre[i]!]?.id]));
  const enCours = state.guerres.enCours.flatMap((w): SimEvent[] => (w.imposee || !w.par ? [] : [{ kind: "war", year: w.debut, endYear: null, attackers: [state.states[w.chefs[0]]!.id], defenders: [state.states[w.chefs[1]]!.id], name: null, imposed: false, importance: 0, cause: { kind: "voisinage", par: w.par } }]));
  return [...events, ...enCours].flatMap((e) => {
    const par = e.cause?.par;
    const text = par ? phraseDeLaDecision(e, par, (id) => noms.get(id) ?? id) : null;
    const stateId = par && (par.genre === "house" ? maitre.get(par.id) : par.id);
    return text && stateId ? [{ stateId, year: e.year, text }] : [];
  });
}

/**
 * Le présent du jeu après des années simulées (V3.2-195, `presentDeLaSimulation`),
 * à l'année où en est le monde. Les fléaux et les guerres encore en cours sont
 * écrits sur une copie de l'état, comme au présent de l'histoire. Écart : un
 * fléau fini juste avant l'absence n'y est plus (le journal ne couvre que
 * l'absence).
 */
export function presentApres(world: AbstractWorld, state: WorldSimState, events: readonly SimEvent[]): NonNullable<HistorySummary["present"]> {
  const monde = indexerMonde(world);
  const copie = structuredClone(state);
  const enCours: SimEvent[] = [];
  const emit = (e: HistoryEvent) => enCours.push({ ...e, importance: 0 });
  finishCatastrophes(copie, monde, emit);
  finishRecoltes(copie, monde, emit);
  finishGuerres(copie, emit);
  return presentDeLaSimulation({ state, monde, journal: [...events, ...enCours] }, world, state.year);
}

/**
 * Le monde généré après l'absence. Une ville de la carte prend son maître de
 * la simulation s'il est un État de la carte (libre sinon, ou en ruine) et sa
 * population arrondie ; sa population de la carte reste dans `mapPopulation`.
 * Un État de la carte garde la capitale de la simulation si elle est à lui,
 * sinon sa plus grande ville ; s'il n'en a plus aucune, sa capitale lui reste
 * (le monde généré exige une capitale à chaque État). Si le monde ne se
 * valide plus, seules les populations changent.
 */
/**
 * V4-214 — les chemins qui ont changé de genre après le présent : la carte du
 * monde le sait, donc le voyage aussi. Un chemin effacé reste un sentier sur la
 * carte (on peut toujours s'y risquer) : un lien n'en sort jamais, l'histoire
 * range les siens dans cet ordre.
 */
export function cheminsApresLAbsence(avant: AbstractWorld, state: WorldSimState): Pick<AbstractWorld, "links" | "travelLinks" | "possibleLinks"> {
  // V5-18 : là où les routes naissent de l'histoire, un chemin peut aussi s'ouvrir ou s'effacer.
  if (routesLibres(avant)) return liensTraces(avant, indexerMonde(avant), state);
  const inchanges = { links: avant.links, ...(avant.travelLinks ? { travelLinks: avant.travelLinks } : {}) };
  const { routes } = state;
  if (routes === undefined) return inchanges;
  const monde = indexerMonde(avant);
  const cle = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const change = new Map<string, "road" | "trail">();
  for (let l = 0; l < monde.liens.a.length; l++) {
    const route = routes.genre[l] === ROUTE;
    if (monde.liens.carte[l] === 1 && route !== (monde.liens.route[l] === 1)) change.set(cle(monde.siteIds[monde.liens.a[l]], monde.siteIds[monde.liens.b[l]]), route ? "road" : "trail");
  }
  if (change.size === 0) return inchanges;
  const refaire = (liens: AbstractWorld["links"]): AbstractWorld["links"] => {
    const genres = new Set(liens.map((l) => `${cle(l.a, l.b)}|${l.kind}`));
    return liens.flatMap((lien) => {
      const vers = change.get(cle(lien.a, lien.b));
      if (vers === undefined || lien.kind === "sea" || lien.kind === vers) return [lien];
      // Le lien du nouveau genre existe déjà (une carte peut donner une route et un sentier) : celui-ci s'y fond.
      return genres.has(`${cle(lien.a, lien.b)}|${vers}`) ? [] : [{ ...lien, kind: vers }];
    });
  };
  return { links: refaire(avant.links), ...(avant.travelLinks ? { travelLinks: refaire(avant.travelLinks) } : {}) };
}

function mondeApresLAbsence(
  avant: AbstractWorld,
  state: WorldSimState,
  anchors: AbstractWorld["anchors"],
): { world: AbstractWorld; populations: AbsenceDuMonde["populations"]; maitres: AbsenceDuMonde["maitres"] } {
  const indice = new Map(state.sites.map((s, i) => [s.id, i]));
  const etatsDeLaCarte = new Set(avant.states.map((s) => s.id));
  const populations: AbsenceDuMonde["populations"] = [];
  const sites = avant.sites.map((s) => {
    const i = indice.get(s.id);
    if (i === undefined) return s;
    const pop = Math.min(10_000_000, Math.max(0, Math.round(state.population.pop[i]!)));
    populations.push({ siteId: s.id, avant: s.settlement.population, apres: pop });
    const m = state.politique.maitre[i]!;
    const maitre = state.sites[i]!.founded && m >= 0 ? state.states[m]!.id : null;
    return {
      ...s,
      stateId: maitre !== null && etatsDeLaCarte.has(maitre) ? maitre : null,
      mapPopulation: s.mapPopulation ?? s.settlement.population,
      settlement: { ...s.settlement, population: pop },
    };
  });
  const parId = new Map(sites.map((s) => [s.id, s]));
  const states = avant.states.map((etat) => {
    const sim = state.states.find((s) => s.id === etat.id);
    const capitaleSim = sim ? parId.get(sim.capitalSiteId) : undefined;
    if (capitaleSim?.stateId === etat.id) return { ...etat, capitalSiteId: capitaleSim.id };
    const plusGrande = sites.filter((s) => s.stateId === etat.id).sort((a, b) => b.settlement.population - a.settlement.population || a.id.localeCompare(b.id))[0];
    if (plusGrande) return { ...etat, capitalSiteId: plusGrande.id };
    const garde = parId.get(etat.capitalSiteId);
    if (garde) garde.stateId = etat.id;
    return etat;
  });
  const candidat: AbstractWorld = { ...avant, ...cheminsApresLAbsence(avant, state), sites, states, anchors };
  const valide = zAbstractWorld.safeParse(candidat);
  const world = valide.success
    ? valide.data
    : { ...avant, anchors, sites: avant.sites.map((s) => ({ ...s, mapPopulation: s.mapPopulation ?? s.settlement.population, settlement: { ...s.settlement, population: parId.get(s.id)!.settlement.population } })) };
  const maitres = avant.sites.flatMap((s) => {
    const vers = world.sites.find((x) => x.id === s.id)!.stateId;
    return vers === s.stateId ? [] : [{ siteId: s.id, de: s.stateId, vers }];
  });
  return { world, populations, maitres };
}

/**
 * Fusionne les entrées d'une absence dans la frise : une entrée qui existe
 * déjà (même identifiant, une guerre qui finit) prend la date et le texte
 * nouveaux, garde le titre (le MJ a pu le changer) et ne redevient jamais
 * réservée au MJ si elle était publique.
 */
export function fusionnerEntrees(existantes: readonly TimelineEntry[], nouvelles: readonly TimelineEntry[]): TimelineEntry[] {
  const parId = new Map(nouvelles.map((e) => [e.id, e]));
  const fusion = existantes.map((e) => {
    const n = parId.get(e.id);
    if (!n) return e;
    parId.delete(e.id);
    return { ...n, title: e.title, visibility: e.visibility.level === "public" ? e.visibility : n.visibility };
  });
  return [...fusion, ...nouvelles.filter((n) => parId.has(n.id))].sort((a, b) => a.date.year - b.date.year);
}

/**
 * Le résumé de l'histoire après des années simulées : le présent du jeu, l'écart
 * global du climat, et les maîtres nouveaux des villes (la section « Histoire »
 * et la stabilité lue par `presentDe` suivent le dernier). Le reste (fléaux,
 * sommets, royaumes disparus) reste celui d'avant le présent.
 */
export function resumeApres(resume: HistorySummary, absence: Pick<AbsenceDuMonde, "present" | "ecartGlobalC" | "changementsDeMaitre" | "world">): HistorySummary {
  const nouveaux = new Map(absence.changementsDeMaitre.map((c) => [c.siteId, c]));
  const towns = resume.towns.map((t): HistorySummary["towns"][number] => {
    const c = nouveaux.get(t[0]);
    if (!c) return t;
    const masters = [...t[2], [c.year, c.stateId] as [number, string | null]].slice(-400);
    return [t[0], t[1], masters, t[3], t[4], t[5], t[6], t[7], t[8]];
  });
  // V4-360 : un grand donjon creusé depuis est un lieu de plus ; celui dont la puissance n'est plus reste où il est.
  const grands = venuesDesGrandsDonjons(absence.present.powers).size > 0;
  const places = grands ? avecLesGrandsDonjons(lieuxDuResume(resume), { world: absence.world, powers: absence.present.powers, ruins: resume.ruins }).map(lieuEnResume) : resume.places;
  return { ...resume, climate: { ...resume.climate, globalAnomalyC: absence.ecartGlobalC }, towns, present: absence.present, ...(places ? { places } : {}) };
}

function liste(noms: readonly string[]): string {
  return noms.length <= 1 ? (noms[0] ?? "") : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

/** Le nom d'une guerre à raconter : son nom de carte, ou ses camps. */
export function nomDeGuerre(g: Pick<GuerreDeLAbsence, "name" | "attackers" | "defenders">, nomDEtat: (id: string) => string): string {
  return g.name ?? `Guerre entre ${liste(g.attackers.map(nomDEtat))} et ${liste(g.defenders.map(nomDEtat))}`;
}
