import { deriveSeed } from "../worldgen/seed";
import { chooseIntrigue, type CastPool } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { FOLLOW_UP_TEMPLATES, isLethalTemplate } from "./gabaritsDeSuite";
import { apresLeDenouement, avancerLaRecherche, chainer, cleDeLaCible, germerDUnTort, issueDeLaSuite, mortsDIntrigueDeLAnnee, noterLaReponse, oteQuelquUn, seuilDeLaPeur, villeEpuisee, type VilleDuTort } from "./germination";
import { advanceIntrigue, effectsSoFar, startIntrigue, thwartIntrigue, type IntrigueEvent, type IntrigueState } from "./progress";
import { canGerminate, destinyCastOptions, intrigueTarget, type Destiny, type IntrigueDensity } from "./settings";
import { PERSON_STATES, type IntrigueTemplate } from "./template";
import { ajouterAuBloc, DEFAULT_WRONGS_BLOCK_DATA, entretenirLeBloc, tortsDeLEvenement, type Wrong, type WrongsBlockData } from "./wrongs";

/**
 * V3.2-109, étape 2 — Le rattrapage hebdomadaire des intrigues d'une ville
 * (specs/intrigues.md §5).
 *
 * Le serveur l'appelle quand le temps de la partie franchit une semaine, ou
 * quand le personnage arrive dans une ville. Semaine après semaine : les
 * intrigues de la ville avancent, puis une nouvelle peut germer si la ville
 * en a moins que sa cible (densité × taille × régime). Le rattrapage est
 * BORNÉ : au-delà de `MAX_CATCH_UP_WEEKS`, les semaines plus anciennes sont
 * sautées (une ville quittée un an n'invente pas cinquante intrigues).
 *
 * Les villes lointaines n'avancent pas tant que personne n'y va : le
 * rattrapage se fait à l'arrivée (spec vie-du-monde §8).
 *
 * V4-236 : le rattrapage tient aussi la mémoire des torts de la ville
 * (`wrongs`), semaine après semaine. Chaque événement y écrit ses torts ; un
 * dénouement d'intrigue de suite y éteint ou alourdit le tort dont elle naît,
 * et chaîne les torts qu'il écrit. La germination regarde d'abord les torts
 * (`germerDUnTort`) ; le tirage au sort ne vient qu'ensuite, quand aucun
 * tort n'attend.
 *
 * Module PUR, à graine fixe : deux rattrapages identiques donnent les mêmes
 * intrigues.
 */

export { effectsSoFar };

export type PersonState = (typeof PERSON_STATES)[number];

/** Au plus six mois d'histoire rattrapée d'un coup. */
export const MAX_CATCH_UP_WEEKS = 26;
/** À la première visite, la ville a déjà vécu quelques semaines : on arrive au milieu de quelque chose. */
export const FIRST_VISIT_WEEKS = 8;

/** Ceux qui ne peuvent plus agir. Une personne ruinée agit encore. */
const OUT_OF_PLAY: ReadonlySet<PersonState> = new Set(["dead", "missing", "imprisoned", "fled"]);

export interface CityCatchUpInput {
  /** La ville et ses gens (`pool.siteId`, `pool.regime`). */
  pool: CastPool;
  population: number;
  /** Toutes les intrigues connues du monde : celles de la ville avancent, les autres comptent pour les instigateurs occupés. */
  intrigues: readonly IntrigueState[];
  density: IntrigueDensity;
  destiny: Destiny;
  gameSeed: number;
  /** La dernière semaine déjà rattrapée pour cette ville ; `null` à la première visite. */
  lastWeek: number | null;
  toWeek: number;
  /** Les états connus par ailleurs (une mort écrite sur la fiche, par exemple). */
  outOfPlay?: Readonly<Record<string, PersonState>>;
  /** Les gabarits que la ville tire au sort ; par défaut, la banque. */
  templates?: readonly IntrigueTemplate[];
  /** V4-236 — Les gabarits de suite, ouverts par un tort ; par défaut, les cinq de la spec. */
  followUps?: readonly IntrigueTemplate[];
  /** V4-236 — La mémoire des torts de la ville (bloc `wrongs`). Absente : vide. */
  wrongs?: WrongsBlockData;
  /** V4-236 — L'identifiant de chaque intrigue de l'entrée (sa fiche) ; absent, l'identifiant provisoire (`idProvisoire`). */
  intrigueIds?: readonly (string | null)[];
  /**
   * V4-238 — Ce que la famille calculée dit des porteurs d'un tort
   * (`liensDeFamille`) : les mineurs portent et attendent, les morts
   * transmettent, la maison de chacun.
   */
  /** V4-238 — Les torts des crimes de la ville (`tortsDesCrimesDeLaVille`) : chacun entre dans la mémoire à sa semaine. */
  crimes?: readonly Wrong[];
  familles?: { mineurs: ReadonlySet<string>; morts: ReadonlySet<string>; maisons: Readonly<Record<string, string>> };
}

export interface CityCatchUp {
  /**
   * Les intrigues changées (`index` dans l'entrée) ou nées (`index: null`),
   * avec ce qui s'est passé. `id` : la fiche, ou l'identifiant provisoire
   * d'une intrigue née (que le serveur remplace par sa fiche).
   */
  changed: { index: number | null; state: IntrigueState; events: IntrigueEvent[]; id?: string }[];
  lastWeek: number;
  weeksSimulated: number;
  /** V4-236 — La mémoire des torts après le rattrapage. */
  wrongs: WrongsBlockData;
  /** V4-236 — Ceux qui ont fui un tort (réponse `flee`) : leur fiche porte leur départ. */
  fuites: { personId: string; week: number }[];
}

/** Les semaines que le rattrapage simule, dans l'ordre (au plus `MAX_CATCH_UP_WEEKS`). */
export function semainesDuRattrapage(lastWeek: number | null, toWeek: number): number[] {
  const last = lastWeek ?? toWeek - FIRST_VISIT_WEEKS;
  const from = Math.max(last, toWeek - MAX_CATCH_UP_WEEKS);
  const out: number[] = [];
  for (let w = from + 1; w <= toWeek; w++) out.push(w);
  return out;
}

const templateOf = (templates: readonly IntrigueTemplate[], key: string) => templates.find((t) => t.key === key) ?? null;

/** L'identifiant d'une intrigue qui n'a pas encore de fiche : la ville, la semaine de naissance, le gabarit. */
export const idProvisoire = (state: Pick<IntrigueState, "siteId" | "startedWeek" | "templateKey">) => `intrigue:${state.siteId}:${state.startedWeek}:${state.templateKey}`;

/** Ceux qui ont fui un tort encore vivant : hors jeu tant que le tort vit. */
function fuyards(bloc: WrongsBlockData): Record<string, PersonState> {
  const out: Record<string, PersonState> = {};
  for (const t of bloc.live) for (const a of t.answers) if (a.answer === "flee") out[a.carrierId] = "fled";
  return out;
}

/** L'état de chaque personne touchée par une intrigue, relu des intrigues elles-mêmes. */
export function personStatesOf(intrigues: readonly IntrigueState[], templates: readonly IntrigueTemplate[] = [...INTRIGUE_TEMPLATES, ...FOLLOW_UP_TEMPLATES]): Record<string, PersonState> {
  const out: Record<string, PersonState> = {};
  const ordered = [...intrigues].sort((a, b) => a.startedWeek - b.startedWeek);
  for (const state of ordered) {
    const template = templateOf(templates, state.templateKey);
    if (!template) continue;
    for (const e of effectsSoFar(state, template)) if (e.kind === "state") out[e.person] = e.state;
  }
  return out;
}

const outOfPlayOnly = (states: Record<string, PersonState>): Record<string, PersonState> =>
  Object.fromEntries(Object.entries(states).filter(([, s]) => OUT_OF_PLAY.has(s)));

/**
 * V4-236 — Ce que les événements d'une intrigue écrivent dans la mémoire des
 * torts : leurs torts (`tortsDeLEvenement`), chaînés au tort dont naît une
 * intrigue de suite (rang + 1, même gravité) ; et au dénouement, le tort
 * d'origine qui s'éteint, s'alourdit, ou note l'issue de la réponse
 * (`apresLeDenouement`). Le rattrapage l'appelle semaine après semaine ; le
 * serveur, pour ce qui change hors du rattrapage (une intrigue contrecarrée,
 * un chapitre du fil rouge).
 */
export function consignerLesTorts(
  bloc: WrongsBlockData,
  change: { state: IntrigueState; events: readonly IntrigueEvent[] },
  template: IntrigueTemplate,
  intrigueId: string,
  playerId: string | null,
): WrongsBlockData {
  let out = bloc;
  for (const ev of change.events) {
    const torts = tortsDeLEvenement(ev, change.state, template, intrigueId, playerId);
    let ecrits: Wrong[];
    if (ev.kind === "stage_started") ecrits = chainer(out, change.state.wrongId, torts);
    else {
      const res = apresLeDenouement(out, { state: change.state, template, issue: ev.kind, abandon: ev.reason === "search_abandoned", intrigueId, semaine: ev.week, nouveaux: torts });
      if (res.origine) out = { ...out, live: out.live.map((t) => (t.id === res.origine!.id ? res.origine! : t)) };
      ecrits = res.nouveaux;
    }
    for (const t of ecrits) out = ajouterAuBloc(out, t, ev.week);
  }
  return out;
}

export function catchUpCity(input: CityCatchUpInput): CityCatchUp {
  const templates = input.templates ?? INTRIGUE_TEMPLATES;
  const followUps = input.followUps ?? FOLLOW_UP_TEMPLATES;
  const lookup = [...templates, ...followUps];
  const siteId = input.pool.siteId;
  const last = input.lastWeek ?? input.toWeek - FIRST_VISIT_WEEKS;
  const semaines = semainesDuRattrapage(input.lastWeek, input.toWeek);
  const from = semaines.length > 0 ? semaines[0]! - 1 : input.toWeek;
  const weeksSimulated = Math.max(0, input.toWeek - from);

  // Toutes les intrigues, mutables le temps du rattrapage ; `index: null` pour les nouvelles.
  const all: { index: number | null; state: IntrigueState; events: IntrigueEvent[]; id: string; touched: boolean }[] = input.intrigues.map((state, index) => ({
    index,
    state,
    events: [],
    id: input.intrigueIds?.[index] ?? idProvisoire(state),
    touched: false,
  }));
  let bloc: WrongsBlockData = input.wrongs ?? DEFAULT_WRONGS_BLOCK_DATA;
  const states = { ...personStatesOf(input.intrigues, lookup), ...fuyards(bloc), ...(input.outOfPlay ?? {}) };
  const target = intrigueTarget(input.density, input.population, input.pool.regime);
  const castOptions = destinyCastOptions(input.destiny);
  const joueur = input.pool.people.find((p) => p.isPlayer)?.id ?? null;
  const gens = new Map(input.pool.people.map((p) => [p.id, p]));
  const ville: VilleDuTort = { regime: input.pool.regime, gens };
  const fuites: CityCatchUp["fuites"] = [];
  const instigatorOf = (state: IntrigueState) => {
    const key = templateOf(lookup, state.templateKey)?.roles[0]?.key;
    return key ? (state.roles[key] ?? null) : null;
  };

  const ecrireLesTorts = (item: (typeof all)[number], template: IntrigueTemplate, ev: IntrigueEvent) => {
    bloc = consignerLesTorts(bloc, { state: item.state, events: [ev] }, template, item.id, joueur);
    for (const e of ev.effects) if (e.kind === "state") states[e.person] = e.state;
  };

  for (let week = from + 1; week <= input.toWeek; week++) {
    // 0. V4-238 : les crimes de la semaine laissent leurs torts.
    for (const t of input.crimes ?? []) if (t.week === week) bloc = ajouterAuBloc(bloc, t, week);
    // 1. Les intrigues de la ville avancent ; une intrigue de suite qui cherche l'auteur cherche.
    for (const item of all) {
      if (item.state.siteId !== siteId || item.state.status !== "active") continue;
      const template = templateOf(lookup, item.state.templateKey);
      if (!template) continue;
      if (item.state.seeking) {
        const tort = bloc.live.find((t) => t.id === item.state.wrongId);
        const chercheur = gens.get(instigatorOf(item.state) ?? "");
        const pas = tort && chercheur && !OUT_OF_PLAY.has(states[chercheur.id]!) ? avancerLaRecherche(item.state, tort, week, { template, chercheur }) : ({ kind: "abandoned" } as const);
        if (pas.kind === "searching") continue;
        if (pas.kind === "found") {
          item.state = pas.state;
          item.touched = true;
          // Seule la vraie découverte fait entrer le chercheur parmi ceux qui savent.
          if (!pas.innocent && tort && !tort.knownBy.includes(chercheur!.id)) {
            bloc = { ...bloc, live: bloc.live.map((t) => (t.id === tort.id ? { ...t, knownBy: [...t.knownBy, chercheur!.id].slice(-12) } : t)) };
          }
          continue;
        }
        const ev: IntrigueEvent = { week, kind: "fizzled", stageKey: null, effects: [], clues: [], reason: "search_abandoned" };
        const { seeking: _fini, ...reste } = item.state;
        void _fini;
        item.state = { ...reste, status: "fizzled", endedWeek: week };
        item.events.push(ev);
        ecrireLesTorts(item, template, ev);
        continue;
      }
      const step = advanceIntrigue(item.state, template, { personStates: outOfPlayOnly(states) }, week);
      if (step.events.length === 0) continue;
      let events = step.events;
      let state = step.state;
      // V4-236 : une plainte peut être déboutée, un prix du sang refusé.
      const fin = events.at(-1)!;
      if (template.follows && fin.kind === "succeeded" && issueDeLaSuite(state, template, ville) === "failure") {
        const echec = thwartIntrigue({ ...state, status: "active", endedWeek: null }, template, fin.week);
        events = [...events.slice(0, -1), ...echec.events];
        state = echec.state;
      }
      item.state = state;
      item.events.push(...events);
      for (const ev of events) ecrireLesTorts(item, template, ev);
    }

    // 2. L'entretien de la mémoire : un auteur mort laisse son tort orphelin, un tort usé s'éteint.
    const morts = new Set(Object.entries(states).filter(([, s]) => s === "dead").map(([id]) => id));
    bloc = entretenirLeBloc(bloc, week, morts);

    // 3. Une intrigue peut germer. Pas sur une semaine déjà passée au crible :
    // une intrigue de la ville née à cette semaine ou après prouve que la
    // germination y a déjà eu lieu (un tour annulé rend l'horloge, pas les intrigues).
    const ofCity = all.filter((i) => i.state.siteId === siteId);
    if (ofCity.some((i) => i.state.startedWeek >= week)) continue;
    // Le premier rôle d'un gabarit est toujours l'instigateur (schéma de V3.2-108).
    const busyInstigators = new Set(
      all
        .filter((i) => i.state.status === "active")
        .map((i) => instigatorOf(i.state))
        .filter((id): id is string => typeof id === "string"),
    );
    const outOfPlay = outOfPlayOnly(states);
    const pool: CastPool = { ...input.pool, people: input.pool.people.filter((p) => !outOfPlay[p.id]) };
    const actives = ofCity.filter((i) => i.state.status === "active").map((i) => i.state);

    const mortsDeLAnnee = mortsDIntrigueDeLAnnee(bloc, week);
    const epuisee = villeEpuisee(input.pool, outOfPlay);
    const peur = epuisee || mortsDeLAnnee > seuilDeLaPeur(input.population);
    // 3a. Les torts d'abord (§18.2).
    const complices = new Map<string, Set<string>>();
    for (const t of bloc.live) {
      if (t.cause.kind !== "intrigue") continue;
      const source = all.find((i) => i.id === t.cause.id);
      const tpl = source ? templateOf(lookup, source.state.templateKey) : null;
      if (source && tpl) complices.set(t.id, new Set(tpl.roles.filter((r) => r.kind === "accomplice").map((r) => source.state.roles[r.key]).filter((x): x is string => !!x)));
    }
    const germe = germerDUnTort(bloc.live, pool, actives, {
      density: input.density,
      population: input.population,
      semaine: week,
      cible: target,
      occupes: busyInstigators,
      morts: input.familles ? new Set([...morts, ...input.familles.morts]) : morts,
      ...(input.familles ? { mineurs: input.familles.mineurs, maisons: input.familles.maisons } : {}),
      joueurId: joueur,
      mortsDeLAnnee,
      epuisee,
      complices,
      gabarits: followUps,
    }, deriveSeed(input.gameSeed, "germe-tort", siteId, week));
    for (const f of germe.fuites) {
      bloc = { ...bloc, live: bloc.live.map((t) => (t.id === f.wrongId ? noterLaReponse(t, { carrierId: f.personId, answer: "flee", week }) : t)) };
      states[f.personId] = "fled";
      fuites.push({ personId: f.personId, week });
    }
    if (germe.nee) {
      const n = germe.nee;
      const cle = cleDeLaCible(n.template);
      // L'auteur inconnu : la cible reste vide le temps de la recherche, ses effets et ses indices attendent.
      const casting = n.seeking ? { ...n.casting, roles: { ...n.casting.roles, [cle]: null } } : n.casting;
      const born = startIntrigue(casting, n.template, week);
      const state: IntrigueState = { ...born.state, wrongId: n.wrongId, ...(n.seeking ? { seeking: { since: week } } : {}) };
      const item = { index: null, state, events: born.events, id: idProvisoire(state), touched: true };
      bloc = { ...bloc, live: bloc.live.map((t) => (t.id === n.wrongId ? noterLaReponse(t, { carrierId: n.porteurId, answer: n.seeking ? "seek_author" : n.reponse, intrigueId: item.id, week }) : t)) };
      all.push(item);
      for (const ev of born.events) ecrireLesTorts(item, n.template, ev);
      continue;
    }
    if (germe.attend) continue;

    // 3b. Le hasard ensuite : ce qui ouvre des chaînes neuves dans une ville calme.
    const lastEnd = ofCity.reduce<number | null>((m, i) => (i.state.endedWeek === null ? m : Math.max(m ?? -Infinity, i.state.endedWeek)), null);
    if (!canGerminate(input.density, actives.length, target, lastEnd === null ? null : week - lastEnd)) continue;
    // Frein 4, étendu au tirage : une ville qui a peur ne voit pas naître de complot qui tue ; épuisée, plus rien qui ôte quelqu'un.
    const tirables = epuisee ? templates.filter((t) => !oteQuelquUn(t)) : peur ? templates.filter((t) => !isLethalTemplate(t)) : templates;
    const casting = chooseIntrigue(tirables, pool, deriveSeed(input.gameSeed, "germe", siteId, week), { ...castOptions, busyInstigators });
    if (!casting) continue;
    const template = templateOf(templates, casting.templateKey)!;
    const born = startIntrigue(casting, template, week);
    const item = { index: null, state: born.state, events: born.events, id: idProvisoire(born.state), touched: true };
    all.push(item);
    for (const ev of born.events) ecrireLesTorts(item, template, ev);
  }

  return {
    changed: all.filter((i) => i.events.length > 0 || i.touched).map(({ index, state, events, id }) => ({ index, state, events, id })),
    lastWeek: Math.max(input.toWeek, last),
    weeksSimulated,
    wrongs: bloc,
    fuites,
  };
}
