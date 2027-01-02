import { deriveSeed } from "../worldgen/seed";
import { chooseIntrigue, type CastAbsent, type CastPool, type TortDuVivier } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { FOLLOW_UP_TEMPLATES, isLethalTemplate } from "./gabaritsDeSuite";
import { apresLeDenouement, avancerLaRecherche, chainer, cleDeLaCible, departsAnnonces, germerDUnTort, issueDeLaSuite, mortsDIntrigueDeLAnnee, noterLaReponse, oteQuelquUn, plusUnDepart, seuilDeLaPeur, suitesTropNombreuses, villeEpuisee, type PisteDeRecherche, type VilleDuTort } from "./germination";
import { faitsDeMaison, issueDeLaQuerelle, ouvrirUneQuerelle, reporterSurLesMaisons, type MaisonsDuRattrapage } from "./querelles";
import { HOUSE_TEMPLATES } from "./gabaritsDeMaison";
import { DETTE_DU_PACTE } from "./gabaritsDePacte";
import { advanceIntrigue, effectsSoFar, outcomeEffects, startIntrigue, thwartIntrigue, type IntrigueEvent, type IntrigueState, type ResolvedEffect } from "./progress";
import { approcheDeLEtape, denouerLaFace, faitDApproche, visePersonnage } from "./approche";
import type { BandeDeRenommee } from "../reputation/rumeur";
import { canGerminate, destinyCastOptions, intrigueTarget, type Destiny, type IntrigueDensity } from "./settings";
import { PERSON_STATES, type IntrigueTemplate } from "./template";
import { procheQuiDemande } from "../threats/contact";
import { semaineDesMenaces, type EntreeDesMenaces, type MenaceDuRattrapage } from "../threats/threats";
import { ajouterAuBloc, DEFAULT_WRONGS_BLOCK_DATA, entretenirLeBloc, porteursDuTort, revelerLAuteur, tortsDeLEvenement, type LienEcrit, type Wrong, type WrongsBlockData } from "./wrongs";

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
  /** V4-241 — Le réglage « thèmes durs » de la partie (`recit.themes_durs`) : coupé, un gabarit `hard` ne se tire pas. */
  themesDurs?: boolean;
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
  /** V4-237 — Ce que le moteur sait du personnage joué, pour les histoires nées de ses actes. */
  joueur?: JoueurDuRattrapage;
  /**
   * V4-238 — Ce que la famille calculée dit des porteurs d'un tort
   * (`liensDeFamille`) : les mineurs portent et attendent, les morts
   * transmettent, la maison de chacun.
   */
  familles?: { mineurs: ReadonlySet<string>; morts: ReadonlySet<string>; maisons: Readonly<Record<string, string>> };
  /** V4-239 — Les maisons de la ville, avec leurs foyers et leurs secrets : ce qui ouvre une querelle (`declencheursDeMaison`). */
  maisons?: MaisonsDuRattrapage;
  /** V4-239 — Les morts écrites sur une fiche (`character.death`) : personne → semaine de jeu, `null` sans date utilisable. */
  mortsDatees?: ReadonlyMap<string, number | null>;
  /** V4-238 — Les torts des crimes de la ville (`tortsDesCrimesDeLaVille`) : chacun entre dans la mémoire à sa semaine. */
  crimes?: readonly Wrong[];
  /** V4-240 — Les menaces de la ville et ce qui peut en faire naître une (§17). Absent : aucune ne vit ni ne naît. */
  menaces?: EntreeDesMenaces;
}

/** V4-237 (specs/intrigues.md §15) — Le personnage joué, vu du rattrapage de la ville où il se trouve. */
export interface JoueurDuRattrapage {
  /**
   * Il revient d'ailleurs : jusqu'à cette semaine comprise, il n'était pas en
   * ville, et les suites qui le visent l'ont attendu (§15.4, « fuir la ville »).
   */
  absentJusqua?: number;
  /** Sa Perception passive : une filature ne se dit que s'il la remarque. */
  perceptionPassive?: number | null;
  /** Sa renommée dans la ville : un personnage célèbre est « bien plus puissant » (§13.2). */
  renommee?: BandeDeRenommee;
  /** Ce que la rumeur apporte à la recherche de chaque tort (`pisteDuTort`), par identifiant de tort. */
  pistes?: ReadonlyMap<string, PisteDeRecherche>;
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
  /** V4-239 — Les torts dont la victime vit dans une autre ville : ils s'écrivent dans le bloc `wrongs` de LA SIENNE (§12.3). */
  tortsAilleurs: Wrong[];
  /** V4-236 — Ceux qui ont fui un tort (réponse `flee`) : leur fiche porte leur départ. */
  fuites: { personId: string; week: number }[];
  /**
   * V4-237 — Ce que le personnage perçoit des histoires qui viennent à lui :
   * les étapes d'approche (§15.3) et le dénouement de sa réponse, faits du
   * moteur à raconter. `id` : l'intrigue.
   */
  approches: { id: string; week: number; fait: string }[];
  /** V4-240 — Les menaces changées (`index` dans l'entrée) ou nées (`index: null`). */
  menaces: MenaceDuRattrapage[];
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

/** Porte un effet d'état dans la table des états ; une personne rendue à la ville (`release`) n'en a plus. */
function porterLEtat(states: Record<string, PersonState>, e: ResolvedEffect): void {
  if (e.kind === "state") states[e.person] = e.state;
  else if (e.kind === "release") delete states[e.person];
}

/** L'état de chaque personne touchée par une intrigue, relu des intrigues elles-mêmes. */
export function personStatesOf(intrigues: readonly IntrigueState[], templates: readonly IntrigueTemplate[] = [...INTRIGUE_TEMPLATES, ...FOLLOW_UP_TEMPLATES, ...HOUSE_TEMPLATES, DETTE_DU_PACTE]): Record<string, PersonState> {
  const out: Record<string, PersonState> = {};
  const ordered = [...intrigues].sort((a, b) => a.startedWeek - b.startedWeek);
  for (const state of ordered) {
    const template = templateOf(templates, state.templateKey);
    if (!template) continue;
    for (const e of effectsSoFar(state, template)) porterLEtat(out, e);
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
  /** V4-239 — La ville de chacun, et où verser les torts dont la victime vit ailleurs. */
  ailleurs?: { villeDe: (id: string) => string | undefined; torts: Wrong[] },
  /** V4-241 — Les relations connues, pour savoir qui apprend l'auteur d'un tort quand un témoin parle (effet `reveal`). */
  relations: readonly LienEcrit[] = [],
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
    for (const t of ecrits) {
      const ville = ailleurs?.villeDe(t.victimId);
      if (ailleurs && ville !== undefined && ville !== change.state.siteId) ailleurs.torts.push({ ...t, siteId: ville });
      else out = ajouterAuBloc(out, t, ev.week);
    }
    for (const e of ev.effects) if (e.kind === "reveal") out = revelerLAuteur(out, { temoin: e.witness, auteur: e.author }, { relations, joueur: playerId }, ev.week);
  }
  return out;
}

export function catchUpCity(input: CityCatchUpInput): CityCatchUp {
  const templates = input.templates ?? INTRIGUE_TEMPLATES;
  const followUps = input.followUps ?? FOLLOW_UP_TEMPLATES;
  const lookup = [...templates, ...followUps, ...HOUSE_TEMPLATES, DETTE_DU_PACTE];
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
  // V4-239 : les morts et leur semaine, d'où qu'elles viennent (une fiche, une intrigue, un tort de mort).
  const mortsDatees = new Map<string, number | null>(input.mortsDatees ?? []);
  for (const id of mortsDatees.keys()) states[id] = "dead";
  for (const [id, s] of Object.entries(states)) if (s === "dead" && !mortsDatees.has(id)) mortsDatees.set(id, null);
  const target = intrigueTarget(input.density, input.population, input.pool.regime);
  const castOptions = destinyCastOptions(input.destiny);
  const joueur = input.pool.people.find((p) => p.isPlayer)?.id ?? null;
  const gens = new Map([...(input.maisons?.reserve ?? []), ...input.pool.people].map((p) => [p.id, p]));
  const tortsAilleurs: Wrong[] = [];
  const renommee = input.joueur?.renommee;
  const ville: VilleDuTort = { regime: input.pool.regime, gens, ...(renommee ? { renommeeDuJoueur: renommee } : {}) };
  const fuites: CityCatchUp["fuites"] = [];
  const approches: CityCatchUp["approches"] = [];
  const perception = input.joueur?.perceptionPassive ?? null;
  // V4-240 : les menaces, mutables le temps du rattrapage ; les nouvelles s'ajoutent à la fin.
  const menaces: MenaceDuRattrapage[] = (input.menaces?.connues ?? []).map((state, index) => ({ index, id: input.menaces!.ids[index]!, state, events: [] }));
  /**
   * V4-237 — L'intrigue entre dans une étape : si elle vise le personnage,
   * ce qu'il en perçoit est noté, et l'étape où l'on vient à lui l'arrête.
   */
  const entrer = (item: (typeof all)[number], template: IntrigueTemplate, week: number) => {
    if (!visePersonnage(item.state, template, joueur) || item.state.status !== "active") return;
    const approche = approcheDeLEtape(item.state, template);
    if (!approche) return;
    if (approche.kind === "face") {
      if (!item.state.face) item.state = { ...item.state, face: { since: week } };
      return;
    }
    const fait = faitDApproche(approche, perception);
    if (fait) approches.push({ id: item.id, week, fait });
  };
  const instigatorOf = (state: IntrigueState) => {
    const key = templateOf(lookup, state.templateKey)?.roles[0]?.key;
    return key ? (state.roles[key] ?? null) : null;
  };

  const ecrireLesTorts = (item: (typeof all)[number], template: IntrigueTemplate, ev: IntrigueEvent) => {
    bloc = consignerLesTorts(bloc, { state: item.state, events: [ev] }, template, item.id, joueur, { villeDe: (id) => gens.get(id)?.siteId, torts: tortsAilleurs }, input.pool.relations as readonly LienEcrit[]);
    for (const e of ev.effects) {
      porterLEtat(states, e);
      if (e.kind === "state" && e.state === "dead" && (mortsDatees.get(e.person) ?? null) === null) mortsDatees.set(e.person, ev.week);
    }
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
        const piste = tort ? input.joueur?.pistes?.get(tort.id) : undefined;
        const pas = tort && chercheur && !OUT_OF_PLAY.has(states[chercheur.id]!) ? avancerLaRecherche(item.state, tort, week, { template, chercheur, ...(piste ? { piste } : {}) }) : ({ kind: "abandoned" } as const);
        if (pas.kind === "searching") continue;
        if (pas.kind === "found") {
          item.state = pas.state;
          item.touched = true;
          entrer(item, template, week);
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
      // V4-237 : la suite qui vise le personnage l'attend quand il n'est pas en ville, ou qu'on est venu à lui.
      if (visePersonnage(item.state, template, joueur)) {
        if (item.state.face) continue;
        if (input.joueur?.absentJusqua !== undefined && week <= input.joueur.absentJusqua) {
          item.state = { ...item.state, stageEndsWeek: item.state.stageEndsWeek + 1 };
          item.touched = true;
          continue;
        }
      }
      const step = advanceIntrigue(item.state, template, { personStates: outOfPlayOnly(states) }, week);
      if (step.events.length === 0) continue;
      let events = step.events;
      let state = step.state;
      // V4-236 : une plainte peut être déboutée, un prix du sang refusé. V4-239 : une succession, perdue.
      const fin = events.at(-1)!;
      const juge = template.follows ? issueDeLaSuite(state, template, ville) : template.opensOn ? issueDeLaQuerelle(state, input.pool.regime) : "success";
      if (fin.kind === "succeeded" && juge === "failure") {
        const echec = thwartIntrigue({ ...state, status: "active", endedWeek: null }, template, fin.week);
        events = [...events.slice(0, -1), ...echec.events];
        state = echec.state;
      }
      item.state = state;
      item.events.push(...events);
      for (const ev of events) ecrireLesTorts(item, template, ev);
      if (events.some((e) => e.kind === "stage_started")) entrer(item, template, week);
    }

    // 1 bis. V4-240 : les menaces ensuite. Elles avancent, prennent leurs victimes, et une autre peut naître d'un fait réel.
    if (input.menaces) {
      const horsJeu = outOfPlayOnly(states);
      bloc = semaineDesMenaces(menaces, input.menaces, {
        semaine: week,
        gameSeed: input.gameSeed,
        notables: input.pool.people.filter((p) => p.siteId === siteId && !p.isPlayer && !horsJeu[p.id]),
        intrigues: all,
        bloc,
      });
    }

    // 2. L'entretien de la mémoire : un auteur mort laisse son tort orphelin, un tort usé s'éteint.
    const morts = new Set(Object.entries(states).filter(([, s]) => s === "dead").map(([id]) => id));
    const faits = input.maisons
      ? faitsDeMaison({ intrigues: all.map((i) => i.state), bloc, morts: mortsDatees, horsJeu: new Set(Object.keys(outOfPlayOnly(states))) })
      : null;
    // V4-239 : un tort légendaire dont l'auteur est mort se reporte sur sa maison, avant d'être orphelin.
    if (faits && input.maisons) bloc = reporterSurLesMaisons(bloc, input.maisons, input.familles?.maisons ?? {}, faits, week);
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
    // V4-241 : ceux qui sont partis, et ceux que les intrigues en cours vont ôter.
    const departs = { ...Object.fromEntries([...departsAnnonces(actives, (cle) => templateOf(lookup, cle))].map((id) => [id, true])), ...outOfPlay };
    const epuisee = villeEpuisee(input.pool, departs);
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
      ...(renommee ? { renommeeDuJoueur: renommee } : {}),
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
    // V4-241 : l'alternance ; ce qui vise le personnage joué, lui, n'attend jamais.
    const viseLeJoueur = germe.nee !== null && joueur !== null && Object.values(germe.nee.casting.roles).includes(joueur);
    const auHasard = !viseLeJoueur && (suitesTropNombreuses(ofCity.map((i) => i.state)) || (germe.nee !== null && oteQuelquUn(germe.nee.template) && plusUnDepart(input.pool, departs)));
    if (germe.nee && !auHasard) {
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
      entrer(item, n.template, week);
      continue;
    }
    // 3b. V4-239 : les querelles de maisons, ouvertes par un fait (§16.3), avant tout hasard ; un tort qui attend sa place ne les retient pas.
    if (faits && input.maisons) {
      const q = ouvrirUneQuerelle(input.maisons, faits, pool, actives, { density: input.density, semaine: week, occupes: busyInstigators, playerMayTakeRoles: castOptions.playerMayTakeRoles }, deriveSeed(input.gameSeed, "germe-querelle", siteId, week));
      if (q) {
        const born = startIntrigue(q.casting, q.template, week);
        const state: IntrigueState = { ...born.state, houseTrigger: { houseId: q.declencheur.houseId, about: q.declencheur.about }, ...(q.declencheur.wrongId ? { wrongId: q.declencheur.wrongId } : {}) };
        const item = { index: null, state, events: born.events, id: idProvisoire(state), touched: true };
        all.push(item);
        for (const ev of born.events) ecrireLesTorts(item, q.template, ev);
        continue;
      }
    }

    if (germe.attend && !auHasard) continue;

    // 3c. Le hasard ensuite : ce qui ouvre des chaînes neuves dans une ville calme.
    const lastEnd = ofCity.reduce<number | null>((m, i) => (i.state.endedWeek === null ? m : Math.max(m ?? -Infinity, i.state.endedWeek)), null);
    if (!canGerminate(input.density, actives.length, target, lastEnd === null ? null : week - lastEnd)) continue;
    // Frein 4, étendu au tirage : une ville qui a peur ne voit pas naître de complot qui tue ; épuisée, plus rien qui ôte quelqu'un.
    const tirables = epuisee ? templates.filter((t) => !oteQuelquUn(t)) : peur ? templates.filter((t) => !isLethalTemplate(t)) : templates;
    // V4-241 : une évasion cherche un prisonnier, un témoin gênant et une dette de sang lisent les torts vivants.
    const absents: CastAbsent[] = input.pool.people.flatMap((p) => (outOfPlay[p.id] && !p.isPlayer ? [{ ...p, etat: outOfPlay[p.id]! }] : []));
    const torts: TortDuVivier[] = bloc.live.map((t) => ({
      authorId: t.authorId,
      victimId: t.victimId,
      knownBy: t.knownBy,
      porteurs: porteursDuTort(t, { relations: input.pool.relations as readonly LienEcrit[], morts, joueur, ...(input.familles ? { maisons: input.familles.maisons } : {}) }, week).map((p) => p.id),
    }));
    const casting = chooseIntrigue(tirables, { ...pool, absents, torts }, deriveSeed(input.gameSeed, "germe", siteId, week), { ...castOptions, busyInstigators, ...(input.themesDurs ? { themesDurs: true } : {}) });
    if (!casting) continue;
    const template = templateOf(templates, casting.templateKey)!;
    const born = startIntrigue(casting, template, week);
    const item = { index: null, state: born.state, events: born.events, id: idProvisoire(born.state), touched: true };
    all.push(item);
    for (const ev of born.events) ecrireLesTorts(item, template, ev);
  }

  // 4. V4-237 — Les réponses du personnage aux faces, notées pendant le tour, se dénouent à la semaine du tour.
  for (const item of all) {
    if (!item.state.face?.answer || item.state.siteId !== siteId || item.state.status !== "active") continue;
    const template = templateOf(lookup, item.state.templateKey);
    if (!template || !joueur) continue;
    const instigateur = gens.get(instigatorOf(item.state) ?? "");
    const tort = bloc.live.find((t) => t.id === item.state.wrongId) ?? null;
    const morts = new Set(Object.entries(states).filter(([, s]) => s === "dead").map(([id]) => id));
    const porteurs = tort ? porteursDuTort(tort, { relations: input.pool.relations as readonly LienEcrit[], morts, mineurs: new Set(), joueur }, input.toWeek).map((p) => p.id) : [];
    const res = denouerLaFace(item.state, template, tort, {
      semaine: input.toWeek,
      pcId: joueur,
      porteur: { id: instigateur?.id ?? "", motive: instigateur?.motive ?? null, poles: instigateur?.poles ?? {}, ...(instigateur?.valeurs ? { valeurs: instigateur.valeurs } : {}) },
      porteurs,
      resolve: (outcome) => outcomeEffects(item.state, template, outcome),
    });
    if (!res) continue;
    item.state = res.state;
    item.touched = true;
    item.events.push(...res.events);
    for (const ev of res.events) ecrireLesTorts(item, template, ev);
    if (res.tort) {
      const change = res.tort;
      bloc = { ...bloc, live: bloc.live.map((t) => (t.id === change.id ? { ...t, knownBy: change.knownBy, status: change.status, ...(change.statusWeek !== undefined ? { statusWeek: change.statusWeek } : {}) } : t)) };
      if (change.status !== "live") bloc = entretenirLeBloc(bloc, input.toWeek, morts);
    }
    approches.push({ id: item.id, week: input.toWeek, fait: res.fait });
  }

  // 5. V4-240 — Un proche d'une victime cherchera de l'aide (la famille d'une victime n'est au vivier qu'au passage suivant).
  const menacesChangees = new Set(menaces.filter((m) => m.events.length > 0));
  if (input.menaces && input.destiny !== "anonymous") {
    const horsJeu = outOfPlayOnly(states);
    const gensDIci = new Set(input.pool.people.filter((p) => p.siteId === siteId && !p.isPlayer && !horsJeu[p.id]).map((p) => p.id));
    const morts = new Set([...Object.entries(states).filter(([, s]) => s === "dead").map(([id]) => id), ...(input.familles?.morts ?? [])]);
    for (const m of menaces) {
      if (m.state.siteId !== siteId) continue;
      const proche = procheQuiDemande(m.state, m.id, bloc.live, { relations: input.pool.relations as readonly LienEcrit[], morts, mineurs: input.familles?.mineurs, joueur }, gensDIci, input.toWeek);
      if (!proche) continue;
      m.state = { ...m.state, petitionerId: proche };
      menacesChangees.add(m);
    }
  }

  return {
    menaces: menaces.filter((m) => menacesChangees.has(m)),
    changed: all.filter((i) => i.events.length > 0 || i.touched).map(({ index, state, events, id }) => ({ index, state, events, id })),
    lastWeek: Math.max(input.toWeek, last),
    weeksSimulated,
    wrongs: bloc,
    tortsAilleurs,
    fuites,
    approches,
  };
}
