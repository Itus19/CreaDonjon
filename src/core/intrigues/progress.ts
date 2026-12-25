import { z } from "zod";
import { zIntrigueDressing } from "./dressing";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import type { IntrigueCasting } from "./casting";
import { PERSON_STATES, type IntrigueClue, type IntrigueEffect, type IntrigueTemplate } from "./template";

/**
 * V3.2-109 — La vie d'une intrigue, semaine après semaine (specs/intrigues.md
 * §6, ADR 0127), à la manière des manigances de Crusader Kings : elle avance
 * seule, même loin du personnage, et aboutit si personne ne l'arrête.
 *
 * Ce module ne touche rien : il rend le nouvel état et la liste des
 * événements, avec leurs effets et leurs indices déjà rapportés aux vraies
 * personnes. Le serveur les applique par les chemins existants (attitudes,
 * régime, états, relations, indices), et écrit le dénouement dans la frise.
 *
 * Le temps est compté en semaines absolues du calendrier du monde : c'est le
 * serveur qui convertit une date de jeu en numéro de semaine.
 *
 * Pur et déterministe : rattraper un an d'un coup donne exactement ce que
 * donneraient cinquante-deux appels d'une semaine. C'est ce qui permet le
 * rattrapage paresseux à l'arrivée dans une ville (ADR 0115, décision 4).
 */

/**
 * - `active` : en cours ;
 * - `succeeded` : aboutie, ses effets d'issue s'appliquent ;
 * - `thwarted` : contrecarrée (par le personnage ou un autre), ses effets d'échec s'appliquent ;
 * - `fizzled` : éteinte d'elle-même, l'instigateur ou la cible a disparu par une autre cause ; aucun effet.
 */
export const INTRIGUE_STATUSES = ["active", "succeeded", "thwarted", "fizzled"] as const;
export type IntrigueStatus = (typeof INTRIGUE_STATUSES)[number];

export const zIntrigueState = z.object({
  __v: z.literal(1),
  templateKey: z.string().min(1),
  siteId: z.string().min(1),
  roles: z.record(z.string(), z.string().nullable()),
  seed: z.number().int().min(0).max(0xffffffff),
  status: z.enum(INTRIGUE_STATUSES),
  /** L'étape en cours (indice dans le gabarit). */
  stage: z.number().int().min(0),
  /** La semaine où l'étape en cours se termine. */
  stageEndsWeek: z.number().int(),
  startedWeek: z.number().int(),
  endedWeek: z.number().int().nullable(),
  /** V3.2-111 — le nom, la phrase et les libellés d'indices donnés par l'IA, validés ; absent, ceux du gabarit. Sans changer `__v`. */
  dressing: zIntrigueDressing.optional(),
  /** V3.2-112 — la quête née d'un indice découvert : sa réussite contrecarre l'intrigue. */
  questBlockId: z.string().min(1).optional(),
  /** V3.2-116 — les indices posés à l'arrivée dans un lieu : la clé de l'indice → la page qui le porte, pour ne le poser qu'une fois. */
  placedClues: z.record(z.string(), z.string().min(1)).optional(),
  /** V3.2-114 — un chapitre du fil rouge (son indice, à partir de 0) : l'intrigue est menée par l'ennemi du fil. */
  redThreadChapter: z.number().int().min(0).max(20).optional(),
  /** V4-236 — le tort dont naît une intrigue de suite (specs/intrigues.md §18.2). Sans changer `__v`. */
  wrongId: z.string().min(1).max(200).optional(),
  /**
   * V4-239 — une querelle de maison : la maison, et le fait qui l'a ouverte
   * (`about` : la personne morte ou devenue adulte, la paire de maisons
   * alliées, la guerre). Un même fait n'ouvre pas deux fois le même gabarit.
   */
  houseTrigger: z.object({ houseId: z.string().min(1).max(200), about: z.string().min(1).max(500) }).optional(),
  /**
   * V4-236 — la phase de recherche (§14) : le porteur ne sait pas qui est
   * l'auteur. La cible reste vide et l'intrigue n'avance pas tant qu'il ne
   * l'a pas trouvé ; `since` est la semaine où il a commencé à chercher.
   */
  seeking: z.object({ since: z.number().int(), malus: z.boolean().optional() }).optional(),
  /**
   * V4-237 — La suite qui vise le personnage joué ne se dénoue jamais hors de
   * sa présence : arrivée à l'étape où l'on vient à lui (§15.3), elle
   * l'attend. `since` : la semaine où elle s'est arrêtée ; `tries` : les fois
   * où il s'est dérobé ; `answer` : ce qu'il a répondu, que le prochain passage
   * du moteur dénoue (`denouerLaFace`). Sans changer `__v`.
   */
  face: z
    .object({
      since: z.number().int(),
      tries: z.number().int().min(0).max(5).optional(),
      answer: z
        .object({
          geste: z.enum(["reparer", "avouer", "mentir", "refuser", "attaquer", "fuir"]),
          /** Pour `reparer` : le prix a été payé (le porteur l'a accepté et la bourse suffisait). */
          paye: z.boolean().optional(),
          /** Pour `mentir` : le jet de Tromperie, lancé par le serveur, a réussi. */
          reussi: z.boolean().optional(),
          week: z.number().int(),
        })
        .optional(),
    })
    .optional(),
});
export type IntrigueState = z.infer<typeof zIntrigueState>;

/** Ce que le moteur sait du monde au moment d'avancer : l'état des personnes (V3.2-32). */
export interface IntrigueWorld {
  personStates: Readonly<Record<string, (typeof PERSON_STATES)[number] | undefined>>;
}

/** Un effet dont les rôles sont remplacés par les personnes qui les tiennent. */
export type ResolvedEffect =
  | { kind: "attitude"; from: string; toward: string; trust?: number; affinity?: number; respect?: number; fear?: number }
  | { kind: "regime"; aggregate: Extract<IntrigueEffect, { kind: "regime" }>["aggregate"]; delta: number }
  | { kind: "state"; person: string; state: (typeof PERSON_STATES)[number] }
  | { kind: "relation"; from: string; type: Extract<IntrigueEffect, { kind: "relation" }>["type"]; to: string }
  | { kind: "wrong"; wrong: Extract<IntrigueEffect, { kind: "wrong" }>["wrong"]; victim: string; author: string; gravity?: Extract<IntrigueEffect, { kind: "wrong" }>["gravity"] }
  | { kind: "release"; person: string }
  | { kind: "reveal"; witness: string; author: string };

/** Un indice posé sur une personne ou dans un type de lieu de la ville. */
export interface ResolvedClue {
  key: string;
  label: string;
  difficulty: IntrigueClue["difficulty"];
  person?: string;
  place?: Extract<IntrigueClue["on"], { place: string }>["place"];
  /** V3.2-116 — pour un indice de lieu : la personne près de qui il se trouve. */
  near?: string;
}

export interface IntrigueEvent {
  week: number;
  kind: "stage_started" | "succeeded" | "thwarted" | "fizzled";
  stageKey: string | null;
  effects: ResolvedEffect[];
  clues: ResolvedClue[];
  /** Pour `fizzled` : qui manquait. */
  reason?: "instigator_lost" | "target_lost" | "search_abandoned";
}

export interface IntrigueStep {
  state: IntrigueState;
  events: IntrigueEvent[];
}

/** Un effet ou un indice qui cite un rôle facultatif resté vide tombe : il n'y a personne à toucher. */
function resolveEffect(e: IntrigueEffect, roles: Record<string, string | null>): ResolvedEffect | null {
  const who = (key: string) => roles[key] ?? null;
  switch (e.kind) {
    case "regime":
      return { kind: "regime", aggregate: e.aggregate, delta: e.delta };
    case "state": {
      const person = who(e.role);
      return person ? { kind: "state", person, state: e.state } : null;
    }
    case "release": {
      const person = who(e.role);
      return person ? { kind: "release", person } : null;
    }
    case "reveal": {
      const witness = who(e.witness);
      const author = who(e.author);
      return witness && author ? { kind: "reveal", witness, author } : null;
    }
    case "relation": {
      const from = who(e.from);
      const to = who(e.to);
      return from && to ? { kind: "relation", from, type: e.type, to } : null;
    }
    case "wrong": {
      // V4-235 : le tort s'écrit au bloc `wrongs` de la ville (`tortsDeLEvenement`), rien d'autre.
      const victim = who(e.victim);
      const author = who(e.author);
      if (!victim || !author) return null;
      return e.gravity ? { kind: "wrong", wrong: e.wrong, victim, author, gravity: e.gravity } : { kind: "wrong", wrong: e.wrong, victim, author };
    }
    case "attitude": {
      const from = who(e.from);
      const toward = who(e.toward);
      if (!from || !toward) return null;
      const out: ResolvedEffect = { kind: "attitude", from, toward };
      if (e.trust !== undefined) out.trust = e.trust;
      if (e.affinity !== undefined) out.affinity = e.affinity;
      if (e.respect !== undefined) out.respect = e.respect;
      if (e.fear !== undefined) out.fear = e.fear;
      return out;
    }
  }
}

function resolveClue(c: IntrigueClue, roles: Record<string, string | null>): ResolvedClue | null {
  const base = { key: c.key, label: c.label, difficulty: c.difficulty };
  if ("role" in c.on) {
    const person = roles[c.on.role] ?? null;
    return person ? { ...base, person } : null;
  }
  const near = c.on.of ? (roles[c.on.of] ?? null) : null;
  return near ? { ...base, place: c.on.place, near } : { ...base, place: c.on.place };
}

const resolveAll = <T, R>(items: readonly T[], f: (item: T) => R | null): R[] =>
  items.map(f).filter((r): r is R => r !== null);

/** La durée d'une étape, tirée de sa propre graine : elle ne dépend pas du moment où l'on rattrape. */
function stageWeeks(template: IntrigueTemplate, seed: number, stage: number): number {
  const { min, max } = template.stages[stage]!.weeks;
  return min + new SeededRng(deriveSeed(seed, "etape", stage)).nextInt(max - min + 1);
}

function stageStarted(template: IntrigueTemplate, state: IntrigueState, week: number): IntrigueEvent {
  const stage = template.stages[state.stage]!;
  return {
    week,
    kind: "stage_started",
    stageKey: stage.key,
    effects: resolveAll(stage.effects, (e) => resolveEffect(e, state.roles)),
    clues: resolveAll(stage.clues, (c) => resolveClue(c, state.roles)),
  };
}

export function startIntrigue(casting: IntrigueCasting, template: IntrigueTemplate, week: number): IntrigueStep {
  if (casting.templateKey !== template.key) throw new Error("La distribution ne vient pas de ce gabarit");
  const state: IntrigueState = {
    __v: 1,
    templateKey: template.key,
    siteId: casting.siteId,
    roles: { ...casting.roles },
    seed: casting.seed,
    status: "active",
    stage: 0,
    stageEndsWeek: week + stageWeeks(template, casting.seed, 0),
    startedWeek: week,
    endedWeek: null,
  };
  return { state, events: [stageStarted(template, state, week)] };
}

/**
 * Qui manque. Seuls l'instigateur et les cibles comptent : un complice
 * arrêté se remplace, une victime touchée par l'intrigue elle-même (le
 * « disparu » d'une disparition) ne l'arrête pas. Les étapes ne mettent
 * jamais l'instigateur ni une cible hors jeu (vérifié par les tests de la
 * banque) : s'ils le sont, c'est qu'une autre cause est passée par là.
 */
function missingKeyRole(template: IntrigueTemplate, state: IntrigueState, world: IntrigueWorld): IntrigueEvent["reason"] | null {
  for (const role of template.roles) {
    if (role.kind !== "instigator" && role.kind !== "target") continue;
    const person = state.roles[role.key];
    if (!person || !world.personStates[person]) continue;
    return role.kind === "instigator" ? "instigator_lost" : "target_lost";
  }
  return null;
}

/**
 * Fait avancer l'intrigue jusqu'à la semaine `toWeek` comprise. Chaque fin
 * d'étape ouvre la suivante ; la fin de la dernière étape fait aboutir
 * l'intrigue. Avant chaque pas, le moteur vérifie que l'instigateur et les
 * cibles sont toujours là. Le nombre de pas est borné par le nombre
 * d'étapes : un rattrapage de dix ans coûte autant qu'un rattrapage d'un an.
 */
export function advanceIntrigue(state: IntrigueState, template: IntrigueTemplate, world: IntrigueWorld, toWeek: number): IntrigueStep {
  if (state.templateKey !== template.key) throw new Error("L'intrigue ne vient pas de ce gabarit");
  const events: IntrigueEvent[] = [];
  let current = state;
  while (current.status === "active" && current.stageEndsWeek <= toWeek) {
    const week = current.stageEndsWeek;
    const reason = missingKeyRole(template, current, world);
    if (reason) {
      current = { ...current, status: "fizzled", endedWeek: week };
      events.push({ week, kind: "fizzled", stageKey: null, effects: [], clues: [], reason });
      break;
    }
    const next = current.stage + 1;
    if (next >= template.stages.length) {
      current = { ...current, status: "succeeded", endedWeek: week };
      events.push({
        week,
        kind: "succeeded",
        stageKey: null,
        effects: resolveAll(template.outcomes.success, (e) => resolveEffect(e, current.roles)),
        clues: [],
      });
      break;
    }
    current = { ...current, stage: next, stageEndsWeek: week + stageWeeks(template, current.seed, next) };
    events.push(stageStarted(template, current, week));
  }
  return { state: current, events };
}

/**
 * Contrecarre l'intrigue : le personnage (ou un autre) a arrêté
 * l'instigateur, prévenu la cible, détruit la preuve. Le moteur décide que
 * c'est le cas (V3.2-112) ; ce module applique l'échec, une seule fois.
 */
/**
 * V3.2-112 — Le personnage aide l'intrigue (le récit l'a dit, borné aux
 * intrigues qu'il a touchées) : l'étape en cours se termine cette semaine, et
 * l'intrigue avance au prochain passage du moteur. Aider la fait aboutir plus
 * tôt ; elle garde ses étapes et ses effets.
 */
export function hastenIntrigue(state: IntrigueState, week: number): IntrigueState {
  if (state.status !== "active" || state.stageEndsWeek <= week) return state;
  return { ...state, stageEndsWeek: week };
}

export function thwartIntrigue(state: IntrigueState, template: IntrigueTemplate, week: number): IntrigueStep {
  if (state.status !== "active") return { state, events: [] };
  const next: IntrigueState = { ...state, status: "thwarted", endedWeek: week };
  return {
    state: next,
    events: [{ week, kind: "thwarted", stageKey: null, effects: resolveAll(template.outcomes.failure, (e) => resolveEffect(e, state.roles)), clues: [] }],
  };
}

/** V4-237 — Les effets d'une issue, rapportés aux personnes qui tiennent les rôles. */
export function outcomeEffects(state: Pick<IntrigueState, "roles">, template: IntrigueTemplate, outcome: "success" | "failure"): ResolvedEffect[] {
  return resolveAll(template.outcomes[outcome], (e) => resolveEffect(e, state.roles));
}

/**
 * Les effets déjà produits par une intrigue : ceux de chaque étape ouverte,
 * puis ceux de son issue. Relus à la demande, jamais stockés (règle 16) :
 * l'état d'une personne touchée par une intrigue se recalcule de là.
 */
export function effectsSoFar(state: IntrigueState, template: IntrigueTemplate): ResolvedEffect[] {
  const stages = template.stages.slice(0, state.stage + 1).flatMap((s) => s.effects);
  const outcome = state.status === "succeeded" ? template.outcomes.success : state.status === "thwarted" ? template.outcomes.failure : [];
  return resolveAll([...stages, ...outcome], (e) => resolveEffect(e, state.roles));
}

/**
 * V3.2-116 — Les indices des étapes déjà ouvertes d'une intrigue en cours,
 * relus depuis son gabarit et ses rôles (règle 16 : rien n'est stocké en
 * double). Une intrigue finie n'en a plus à poser.
 */
export function openedClues(state: IntrigueState, template: IntrigueTemplate): ResolvedClue[] {
  if (state.status !== "active") return [];
  return template.stages.slice(0, state.stage + 1).flatMap((s) => resolveAll(s.clues, (c) => resolveClue(c, state.roles)));
}
