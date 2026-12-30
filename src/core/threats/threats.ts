import { z } from "zod";
import { SeededRng } from "../dice/rng";
import { habitantId } from "../family/links";
import type { IntrigueState } from "../intrigues/progress";
import type { IntrigueDensity } from "../intrigues/settings";
import { ajouterAuBloc, wrongId, type Wrong, type WrongsBlockData } from "../intrigues/wrongs";
import { artefactDuResume } from "../worldgen/history/artefacts";
import { artefactsMagiques } from "../worldgen/history/natureDesArtefacts";
import { villeDuResume, type HistorySummary } from "../schemas/blocks/historySummary";
import type { RegimeAggregate, RegimeValues } from "../worldgen/regime";
import { puissanceDuResume } from "../worldgen/history/present";
import { hostile, type GenreDePuissance } from "../worldgen/puissances";
import { deriveSeed } from "../worldgen/seed";

/**
 * V4-240 — Les menaces nées de l'histoire (specs/intrigues.md §17, ADR 0184).
 *
 * Une menace n'a ni instigateur ni casting : elle a une SOURCE, un genre et
 * une étape. Elle naît d'un fait que la simulation a vraiment produit (une
 * bataille, une fosse d'épidémie, une ruine, un artefact, une famine en
 * cours, un culte qui a abouti), grossit de semaine en semaine, et la ville y
 * répond selon son régime. Une réponse la ralentit, seule la destruction de
 * sa source l'éteint.
 *
 * Aucun chiffre de jeu ici (règle 8) : les créatures et leurs chiffres
 * viennent des fiches du ruleset (`creatures.ts`).
 *
 * Module PUR, à graine fixe : le même monde donne la même menace.
 */

// ——— Les listes fermées ———

/** Les cinq genres (§17.2). */
export const THREAT_KINDS = ["risen_dead", "lair", "spreading_cult", "cursed_place", "blight"] as const;
export type ThreatKind = (typeof THREAT_KINDS)[number];

/** Le fait réel dont une menace naît. */
export const THREAT_CAUSES = ["battle", "epidemic_pit", "ruin", "cult", "artefact", "epidemic", "famine", "power", "cursed_land"] as const;
export type ThreatCauseKind = (typeof THREAT_CAUSES)[number];

/** Les quatre étapes : les signes, les premières victimes, les routes coupées, le lieu perdu. */
export const THREAT_STAGES = ["signs", "first_victims", "roads_cut", "lost_place"] as const;
export type ThreatStage = (typeof THREAT_STAGES)[number];

/**
 * - `active` : elle vit et avance ;
 * - `lost` : elle a passé ses quatre étapes, le lieu est perdu ; elle ne
 *   grossit plus, mais ses créatures restent tant que sa source tient ;
 * - `destroyed` : sa source est détruite.
 */
export const THREAT_STATUSES = ["active", "lost", "destroyed"] as const;

/** Les cinq réponses de la ville. */
export const TOWN_RESPONSES = ["militia", "bounty", "temple", "flight", "denial"] as const;
export type TownResponse = (typeof TOWN_RESPONSES)[number];

// ——— L'état ———

const zId = z.string().min(1).max(200);
const zEtape = z.number().int().min(0).max(THREAT_STAGES.length - 1);

export const zThreatCause = z.object({
  kind: z.enum(THREAT_CAUSES),
  /** L'identifiant du fait : l'événement de l'histoire, l'artefact, l'intrigue. */
  id: zId,
  year: z.number().int().optional(),
});

export const zThreatSource = z.object({
  /** Le lieu de la carte où elle a sa source (une ville ou une ruine) ; `null` : la ville elle-même, dans un monde sans carte. */
  siteId: zId.nullable(),
  name: z.string().min(1).max(200),
  /** Un lieu abandonné, où l'on peut aller la chercher ; faux quand la source est dans une ville qui vit. */
  ruin: z.boolean(),
});
export type ThreatSource = z.infer<typeof zThreatSource>;

export const zThreatState = z.object({
  __v: z.literal(1),
  kind: z.enum(THREAT_KINDS),
  /** La ville menacée (sa page). */
  siteId: zId,
  source: zThreatSource,
  cause: zThreatCause,
  seed: z.number().int().nonnegative(),
  stage: zEtape,
  /** L'étape la plus haute atteinte : un choc sur le régime ne se paie qu'une fois. */
  peak: zEtape,
  status: z.enum(THREAT_STATUSES),
  startedWeek: z.number().int(),
  stageEndsWeek: z.number().int(),
  endedWeek: z.number().int().nullable(),
  /** Les réponses de la ville, une par étape au plus, les dernières gardées. */
  responses: z.array(z.object({ response: z.enum(TOWN_RESPONSES), stage: zEtape, week: z.number().int(), helped: z.boolean() })).max(8),
  /** Les victimes, pour ne prendre personne deux fois. */
  victims: z.array(zId).max(40),
  /** Le proche d'une victime qui demande de l'aide. */
  petitionerId: zId.optional(),
  /** Les indices déjà posés dans un lieu : clé → page. */
  placedClues: z.record(z.string(), z.string()).optional(),
  /** La quête née d'un indice, d'une demande d'aide ou d'une prime. */
  questBlockId: z.string().optional(),
});
export type ThreatState = z.infer<typeof zThreatState>;

export const DEFAULT_THREAT_STATE: ThreatState = {
  __v: 1,
  kind: "lair",
  siteId: "ville",
  source: { siteId: null, name: "Un lieu", ruin: false },
  cause: { kind: "ruin", id: "fait" },
  seed: 0,
  stage: 0,
  peak: 0,
  status: "active",
  startedWeek: 0,
  stageEndsWeek: 1,
  endedWeek: null,
  responses: [],
  victims: [],
};

/** Ce qui arrive à une menace pendant une semaine, dans l'ordre. */
export interface ThreatEvent {
  week: number;
  kind: "stage_started" | "responded" | "lost" | "destroyed" | "pushed_back";
  stage: number;
  response?: TownResponse;
  helped?: boolean;
  victims: { personId: string; wrong: "death" | "abduction" }[];
  regime: { aggregate: RegimeAggregate; delta: number }[];
}

export interface ThreatStep {
  state: ThreatState;
  events: ThreatEvent[];
}

/** L'identifiant d'une menace qui n'a pas encore de page. */
export const idProvisoireDeMenace = (s: Pick<ThreatState, "siteId" | "startedWeek" | "kind">) => `threat:${s.siteId}:${s.startedWeek}:${s.kind}`;

// ——— Les causes (§17.2) ———

export interface CauseDeMenace {
  kind: ThreatKind;
  source: ThreatSource;
  cause: z.infer<typeof zThreatCause>;
}

/** Ce que la simulation a laissé autour de la ville. */
export interface InstantaneDesMenaces {
  resume: HistorySummary | null;
  /** Les villes de la carte, et les liens par terre entre elles. */
  sites: readonly { id: string; name: string }[];
  links: readonly { a: string; b: string; kind: string }[];
  /** Les identifiants des entrées de la chronique : les sièges (`history:town_taken:<année>:<ville>`) sont ses champs de bataille. */
  chronique: readonly string[];
  /** V4-51 — la graine du monde : avec elle, seul un artefact qui porte une vraie magie maudit son lieu. */
  seed?: number;
}

/** La ville menacée : sa page, et son lieu sur la carte s'il y en a un. */
export interface VilleMenacee {
  cityId: string;
  siteId: string | null;
  name: string;
}

/** Une bataille ou une fosse plus vieille que cela ne relève plus ses morts. */
const ANS_DES_MORTS = 100;
const SIEGE = /^(?:history:)?town_taken:(-?\d+):(.+)$/;
export const GABARIT_DU_CULTE = "culte_clandestin";

/** « À moins de deux liens » : la ville elle-même, et celles qu'un seul lien par terre en sépare. */
function aPortee(siteId: string, links: InstantaneDesMenaces["links"]): Set<string> {
  const out = new Set([siteId]);
  for (const l of links) {
    if (l.kind === "sea") continue;
    if (l.a === siteId) out.add(l.b);
    if (l.b === siteId) out.add(l.a);
  }
  return out;
}

/** Les cultes qui ont abouti dans la ville, chacun avec l'identifiant de son intrigue. */
export function causesDuCulte(ville: VilleMenacee, intrigues: readonly { id: string; state: Pick<IntrigueState, "templateKey" | "status" | "siteId"> }[]): CauseDeMenace[] {
  return intrigues
    .filter((i) => i.state.templateKey === GABARIT_DU_CULTE && i.state.status === "succeeded" && i.state.siteId === ville.cityId)
    .map((i) => ({ kind: "spreading_cult", source: { siteId: ville.siteId, name: ville.name, ruin: false }, cause: { kind: "cult", id: i.id } }));
}

/**
 * Les causes réelles qu'une ville a autour d'elle, triées pour rester
 * déterministes. Vide : aucune menace n'y naîtra jamais. L'histoire simulée
 * dit aussi les puissances hostiles et les terres maudites (V4-42) ; un lieu
 * maudit naît encore d'un artefact, s'il porte une vraie magie (V4-51).
 */
export function causesDeMenace(instantane: InstantaneDesMenaces | null, ville: VilleMenacee, intrigues: Parameters<typeof causesDuCulte>[1]): CauseDeMenace[] {
  const out: CauseDeMenace[] = causesDuCulte(ville, intrigues);
  const resume = instantane?.resume;
  if (!instantane || !resume || ville.siteId === null) return trier(out);
  const ici = aPortee(ville.siteId, instantane.links);
  const noms = new Map(instantane.sites.map((s) => [s.id, s.name]));
  const ruines = new Map(resume.ruins.map((r) => [r[0], r]));
  const source = (siteId: string): ThreatSource => ({ siteId, name: noms.get(siteId) ?? ruines.get(siteId)?.[1] ?? "un lieu oublié", ruin: ruines.has(siteId) });
  /** Un fait que le monde a vécu depuis moins d'un siècle, et pas dans son avenir. */
  const recent = (annee: number) => annee <= resume.presentYear && resume.presentYear - annee < ANS_DES_MORTS;
  /** Une ruine hors de la carte tient à la ville la plus proche, par un lien. */
  const ruineAPortee = (r: HistorySummary["ruins"][number]) => (r[2] === null ? ici.has(r[0]) : r[2][0] === ville.siteId);

  for (const id of instantane.chronique) {
    const m = SIEGE.exec(id);
    if (!m || !recent(Number(m[1])) || !ici.has(m[2]!)) continue;
    out.push({ kind: "risen_dead", source: source(m[2]!), cause: { kind: "battle", id: `town_taken:${m[1]}:${m[2]}`, year: Number(m[1]) } });
  }
  const enCours = new Set((resume.present?.towns ?? []).filter((t) => t[2] && t[2][1] === null).map((t) => `${t[0]}|${t[2]![0]}`));
  for (const t of resume.towns) {
    if (!ici.has(t[0])) continue;
    for (const f of villeDuResume(t).scourges) {
      // Une épidémie qui dure n'a pas encore rempli sa fosse : elle est un fléau.
      if (f.kind !== "epidemic" || !recent(f.year) || enCours.has(`${t[0]}|${f.year}`)) continue;
      out.push({ kind: "risen_dead", source: source(t[0]), cause: { kind: "epidemic_pit", id: `epidemic:${f.year}:${t[0]}`, year: f.year } });
    }
  }
  for (const r of resume.ruins) {
    if (ruineAPortee(r)) out.push({ kind: "lair", source: { siteId: r[0], name: r[1], ruin: true }, cause: { kind: "ruin", id: `ruin:${r[4]}:${r[0]}`, year: r[4] } });
  }
  for (const a of instantane.seed === undefined ? (resume.artefacts ?? []).map(artefactDuResume) : artefactsMagiques(instantane.seed, resume)) {
    const ruine = ruines.get(a.siteId);
    if (!ici.has(a.siteId) && !(ruine && ruineAPortee(ruine))) continue;
    out.push({ kind: "cursed_place", source: source(a.siteId), cause: { kind: "artefact", id: a.id, year: a.year } });
  }
  const present = resume.present?.towns.find((t) => t[0] === ville.siteId);
  if (present?.[1] && present[1][1] === null) out.push({ kind: "blight", source: source(ville.siteId), cause: { kind: "famine", id: present[1][3], year: present[1][0] } });
  if (present?.[2] && present[2][1] === null) out.push({ kind: "blight", source: source(ville.siteId), cause: { kind: "epidemic", id: present[2][2], year: present[2][0] } });
  // V4-42 : une puissance hostile qui tient la région, et une terre maudite.
  const puissance = puissanceDuResume(resume, ville.siteId);
  const genre = puissance && hostile(puissance.conduct) ? MENACE_DE_LA_PUISSANCE[puissance.kind] : undefined;
  if (puissance && genre) out.push({ kind: genre, source: source(resume.present!.powers!.find((p) => p[4] === puissance.name && p[3] === puissance.since)![0]), cause: { kind: "power", id: puissance.source, year: puissance.since } });
  for (const [siteId, sacree, annee] of resume.present?.hallows ?? []) {
    const ruine = ruines.get(siteId);
    if (sacree === 1 || (!ici.has(siteId) && !(ruine && ruineAPortee(ruine)))) continue;
    out.push({ kind: "cursed_place", source: source(siteId), cause: { kind: "cursed_land", id: `cursed_land:${annee}:${siteId}`, year: annee } });
  }
  return trier(out);
}

/** V4-42 — la menace qu'une puissance hostile envoie ; un mage n'a pas de créatures à lui, un gardien ne menace personne. */
const MENACE_DE_LA_PUISSANCE: Partial<Record<GenreDePuissance, ThreatKind>> = { dragon: "lair", undead_lord: "risen_dead", fiend: "cursed_place" };

const cleDeCause = (c: { kind: ThreatKind; cause: { id: string } }) => `${c.kind}|${c.cause.id}`;
function trier(causes: CauseDeMenace[]): CauseDeMenace[] {
  const parCle = new Map(causes.map((c) => [cleDeCause(c), c]));
  return [...parCle.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, c]) => c);
}

// ——— La germination ———

/** En moyenne une menace tous les tant d'ans par ville, quand une cause existe (§17.2). */
export const ANS_ENTRE_MENACES: Record<IntrigueDensity, number> = { calm: 10, ordinary: 4, turbulent: 2 };
const SEMAINES_PAR_AN = 52;
/** Ce que dure une menace en moyenne : quatre étapes d'une à six semaines, et ce que la ville y ajoute en la ralentissant. */
const DUREE_MOYENNE = 17;

/** La chance de naître par semaine sans menace : l'écart visé, moins le temps où la précédente occupe la ville. */
export const chanceParSemaine = (density: IntrigueDensity) => 1 / (ANS_ENTRE_MENACES[density] * SEMAINES_PAR_AN - DUREE_MOYENNE);

const unite = (rng: SeededRng) => rng.nextInt(1_000_000) / 1_000_000;
const de = <T>(liste: readonly T[], rng: SeededRng): T => liste[rng.nextInt(liste.length)]!;

/** La durée d'une étape : une à six semaines, à graine fixe. `fois` : le rang du passage, pour qu'une étape reprise ne dure pas pareil. */
function dureeDeLEtape(seed: number, stage: number, fois: number): number {
  return 1 + new SeededRng(deriveSeed(seed, "etape", stage, fois)).nextInt(6);
}

/**
 * Une menace naît, ou non, cette semaine. Rien sans cause ; une seule active
 * par ville ; une cause ne sert qu'une fois ; un genre dont le ruleset n'a
 * aucune créature ne naît pas (`possibles`, V4-240 §17.2). Le genre se tire
 * d'abord, puis la cause : dix ruines ne noient pas une bataille.
 */
export function germerUneMenace(
  causes: readonly CauseDeMenace[],
  reglage: { density: IntrigueDensity; cityId: string; semaine: number; connues: readonly ThreatState[]; possibles: ReadonlySet<ThreatKind> },
  graine: number,
): ThreatStep | null {
  const dIci = reglage.connues.filter((m) => m.siteId === reglage.cityId);
  if (dIci.some((m) => m.status === "active")) return null;
  // Une semaine déjà passée au crible (un tour annulé rend l'horloge) ne se tire pas deux fois.
  if (dIci.some((m) => m.startedWeek >= reglage.semaine)) return null;
  const servies = new Set(reglage.connues.map(cleDeCause));
  const libres = causes.filter((c) => reglage.possibles.has(c.kind) && !servies.has(cleDeCause(c)));
  if (libres.length === 0) return null;
  const rng = new SeededRng(graine);
  if (unite(rng) >= chanceParSemaine(reglage.density)) return null;
  const genres = THREAT_KINDS.filter((k) => libres.some((c) => c.kind === k));
  const genre = de(genres, rng);
  const choisie = de(libres.filter((c) => c.kind === genre), rng);
  const seed = deriveSeed(graine, "menace", cleDeCause(choisie));
  const state: ThreatState = {
    ...DEFAULT_THREAT_STATE,
    kind: genre,
    siteId: reglage.cityId,
    source: choisie.source,
    cause: choisie.cause,
    seed,
    startedWeek: reglage.semaine,
    stageEndsWeek: reglage.semaine + dureeDeLEtape(seed, 0, reglage.semaine),
  };
  return { state, events: [{ week: reglage.semaine, kind: "stage_started", stage: 0, victims: [], regime: [] }] };
}

// ——— La réponse de la ville ———

/** L'appel à un temple ne tient à aucun chiffre du régime : il pèse comme une volonté moyenne. */
const VOLONTE_DU_TEMPLE = 15;
/** Ce que chaque degré de force d'une maison d'aventure ajoute à la volonté de payer une prime. */
const VOLONTE_PAR_FORCE = 3;

/**
 * Ce que la ville répond, selon son régime et ses moyens : une milice
 * (stabilité > 0), une prime (prospérité > 0), un temple (un notable du
 * clergé), la fuite (cohésion < −30), le déni (corruption ou emprise > 30).
 * La plus forte volonté l'emporte ; `null` : personne ne réagit. V4-352 :
 * `maison`, la force (1 à 10) de sa maison d'aventure, où la prime a son guichet.
 */
export function reponseDeLaVille(regime: RegimeValues, notables: readonly { archetype?: string | null }[], maison = 0): TownResponse | null {
  const volontes: [TownResponse, number][] = [
    ["militia", regime.stability],
    ["bounty", maison > 0 ? Math.max(0, regime.prosperity) + VOLONTE_PAR_FORCE * maison : regime.prosperity],
    ["temple", notables.some((n) => n.archetype === "pretre") ? VOLONTE_DU_TEMPLE : 0],
    ["flight", -30 - regime.cohesion],
    ["denial", Math.max(regime.corruption, regime.grip) - 30],
  ];
  const [reponse, force] = volontes.reduce((m, v) => (v[1] > m[1] ? v : m));
  return force > 0 ? reponse : null;
}

/** La chance qu'une réponse ralentisse la menace, selon ce qu'elle vaut contre ce genre. Fuir et nier n'aident jamais. */
const CHANCE_DE_BASE = 0.4;
const CHANCE_ACCORDEE = 0.7;
const ACCORDS: Record<TownResponse, readonly ThreatKind[] | null> = {
  militia: ["lair", "risen_dead"],
  bounty: ["lair", "spreading_cult"],
  temple: ["risen_dead", "cursed_place", "spreading_cult", "blight"],
  flight: null,
  denial: null,
};

/** Ce que chaque réponse coûte ou rapporte au régime. */
const EFFET_DE_LA_REPONSE: Record<TownResponse, ThreatEvent["regime"]> = {
  militia: [{ aggregate: "grip", delta: 3 }, { aggregate: "prosperity", delta: -2 }],
  bounty: [{ aggregate: "prosperity", delta: -3 }],
  temple: [{ aggregate: "cohesion", delta: 4 }],
  flight: [{ aggregate: "cohesion", delta: -5 }, { aggregate: "prosperity", delta: -4 }],
  denial: [{ aggregate: "legitimacy", delta: -6 }],
};

// ——— La vie d'une menace ———

/** Le choc de chaque étape sur le régime, payé la première fois qu'elle est atteinte. */
const CHOC: readonly ThreatEvent["regime"][] = [
  [],
  [{ aggregate: "stability", delta: -5 }],
  [{ aggregate: "prosperity", delta: -10 }, { aggregate: "stability", delta: -5 }],
  [{ aggregate: "stability", delta: -10 }, { aggregate: "prosperity", delta: -10 }, { aggregate: "legitimacy", delta: -8 }],
];
/** Combien d'habitants chaque étape prend. */
const VICTIMES = [0, 1, 1, 3] as const;
/** Les genres qui enlèvent autant qu'ils tuent. */
const ENLEVE: ReadonlySet<ThreatKind> = new Set(["lair", "spreading_cult", "cursed_place"]);

/** La ville, vue d'une menace. */
export interface VilleDeLaMenace {
  regime: RegimeValues;
  notables: readonly { archetype?: string | null }[];
  /** V4-352 — la force de sa maison d'aventure (1 à 10) ; absente : elle n'en a pas. */
  maison?: number;
}

function entrerDansLEtape(state: ThreatState, stage: number, ville: VilleDeLaMenace, week: number): ThreatStep {
  const nouvelle = stage > state.peak;
  const rng = new SeededRng(deriveSeed(state.seed, "victimes", stage, week));
  const victims: ThreatEvent["victims"] = [];
  for (let i = 0; i < VICTIMES[stage]!; i++) {
    const personId = habitantId(state.siteId, deriveSeed(state.seed, "victime", stage, week, i));
    victims.push({ personId, wrong: ENLEVE.has(state.kind) && rng.nextInt(2) === 1 ? "abduction" : "death" });
  }
  const duree = dureeDeLEtape(state.seed, stage, week);
  const events: ThreatEvent[] = [{ week, kind: "stage_started", stage, victims, regime: nouvelle ? [...CHOC[stage]!] : [] }];
  let next: ThreatState = {
    ...state,
    stage,
    peak: Math.max(state.peak, stage),
    stageEndsWeek: week + duree,
    victims: [...state.victims, ...victims.map((v) => v.personId)].slice(-40),
  };
  // La ville ne réagit qu'aux premières victimes, puis à chaque aggravation : des bêtes mortes n'émeuvent personne.
  const response = reponseDeLaVille(ville.regime, ville.notables, ville.maison);
  if (response) {
    const accord = ACCORDS[response];
    const chance = accord === null ? 0 : accord.includes(state.kind) ? CHANCE_ACCORDEE : CHANCE_DE_BASE;
    const helped = unite(new SeededRng(deriveSeed(state.seed, "reponse", stage, week))) < chance;
    events.push({ week, kind: "responded", stage, response, helped, victims: [], regime: [...EFFET_DE_LA_REPONSE[response]] });
    next = {
      ...next,
      responses: [...next.responses, { response, stage, week, helped }].slice(-8),
      // Ralentir d'une étape : l'étape en cours dure le temps d'une étape de plus.
      ...(helped ? { stageEndsWeek: next.stageEndsWeek + dureeDeLEtape(state.seed, stage, -week) } : {}),
    };
  }
  return { state: next, events };
}

/** Fait avancer une menace jusqu'à la semaine donnée (appelée semaine après semaine par le rattrapage). */
export function avancerLaMenace(state: ThreatState, ville: VilleDeLaMenace, semaine: number): ThreatStep {
  if (state.status !== "active" || semaine < state.stageEndsWeek) return { state, events: [] };
  if (state.stage < THREAT_STAGES.length - 1) return entrerDansLEtape(state, state.stage + 1, ville, semaine);
  return { state: { ...state, status: "lost", endedWeek: semaine }, events: [{ week: semaine, kind: "lost", stage: state.stage, victims: [], regime: [] }] };
}

/** La source détruite, la menace s'éteint, même quand le lieu était déjà perdu. */
export function detruireLaSource(state: ThreatState, semaine: number): ThreatStep {
  if (state.status === "destroyed") return { state, events: [] };
  return {
    state: { ...state, status: "destroyed", endedWeek: semaine },
    events: [{ week: semaine, kind: "destroyed", stage: state.stage, victims: [], regime: [{ aggregate: "stability", delta: 5 }, { aggregate: "cohesion", delta: 5 }] }],
  };
}

/** Ses créatures tuées loin de sa source, elle recule d'une étape ; aux premiers signes, elle y reste plus longtemps. Elle ne s'éteint pas. */
export function tuerSesCreatures(state: ThreatState, semaine: number): ThreatStep {
  if (state.status !== "active") return { state, events: [] };
  const stage = Math.max(0, state.stage - 1);
  return {
    state: { ...state, stage, stageEndsWeek: Math.max(semaine, state.stage === 0 ? state.stageEndsWeek : semaine) + dureeDeLEtape(state.seed, stage, semaine) },
    events: [{ week: semaine, kind: "pushed_back", stage, victims: [], regime: [] }],
  };
}

// ——— Ses torts ———

/** Les torts qu'un événement de la menace laisse : une mort ou un enlèvement, sans auteur. */
export function tortsDeLaMenace(ev: ThreatEvent, state: ThreatState, threatId: string): Wrong[] {
  return ev.victims.map((v) => ({
    id: wrongId(ev.week, v.personId, v.wrong),
    kind: v.wrong,
    gravity: "marquant",
    week: ev.week,
    siteId: state.siteId,
    victimId: v.personId,
    authorId: null,
    threatId,
    knownBy: [],
    cause: { kind: "threat", id: threatId },
    rank: 0,
    status: "live",
    answers: [],
  }));
}

// ——— Le rattrapage ———

export interface MenaceDuRattrapage {
  index: number | null;
  id: string;
  state: ThreatState;
  events: ThreatEvent[];
}

/** Ce que le rattrapage d'une ville sait de ses menaces. */
export interface EntreeDesMenaces {
  ville: VilleMenacee;
  /** Toutes les menaces connues du monde ; celles de la ville avancent, les autres gardent leur cause. */
  connues: readonly ThreatState[];
  ids: readonly string[];
  /** Les causes de l'histoire ; celles des cultes aboutis se relisent chaque semaine. */
  causes: readonly CauseDeMenace[];
  regime: RegimeValues;
  /** V4-352 — la force de la maison d'aventure de la ville (1 à 10), s'il y en a une. */
  maison?: number;
  /** Les genres dont le ruleset a des créatures. */
  possibles: ReadonlySet<ThreatKind>;
  density: IntrigueDensity;
}

/** Une semaine des menaces d'une ville : celles qui vivent avancent, puis une autre peut naître. */
export function semaineDesMenaces(
  menaces: MenaceDuRattrapage[],
  entree: EntreeDesMenaces,
  p: { semaine: number; gameSeed: number; notables: readonly { archetype?: string | null }[]; intrigues: Parameters<typeof causesDuCulte>[1]; bloc: WrongsBlockData },
): WrongsBlockData {
  let bloc = p.bloc;
  for (const m of menaces) {
    if (m.state.siteId !== entree.ville.cityId) continue;
    const pas = avancerLaMenace(m.state, { regime: entree.regime, notables: p.notables, ...(entree.maison ? { maison: entree.maison } : {}) }, p.semaine);
    if (pas.events.length === 0) continue;
    m.state = pas.state;
    m.events.push(...pas.events);
    for (const ev of pas.events) for (const t of tortsDeLaMenace(ev, m.state, m.id)) bloc = ajouterAuBloc(bloc, t, p.semaine);
  }
  const nee = germerUneMenace(
    [...entree.causes, ...causesDuCulte(entree.ville, p.intrigues)],
    { density: entree.density, cityId: entree.ville.cityId, semaine: p.semaine, connues: menaces.map((m) => m.state), possibles: entree.possibles },
    deriveSeed(p.gameSeed, "germe-menace", entree.ville.cityId, p.semaine),
  );
  if (nee) menaces.push({ index: null, id: idProvisoireDeMenace(nee.state), state: nee.state, events: nee.events });
  return bloc;
}
