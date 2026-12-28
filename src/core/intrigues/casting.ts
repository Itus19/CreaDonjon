import { estDeCesArchetypes } from "../worldgen/archetypes";
import { SeededRng } from "../dice/rng";
import type { PersonalityPoleKey, WorldviewPoleKey } from "../psyche/keys";
import { DANS_LE_BESOIN } from "../worldgen/condition";
import type { CleDInstitution } from "../worldgen/societe";
import type { Motive } from "../psyche/motives";
import type { RelationType } from "../relations/inverses";
import { deriveSeed } from "../worldgen/seed";
import { AGE_ADULTE } from "../family/ages";
import type { IntrigueRole, KinDegree, IntrigueTemplate, PERSON_STATES, RegimeAggregate, RoleCondition } from "./template";
import type { Wrong } from "./wrongs";

/**
 * V3.2-108 — La distribution des rôles d'une intrigue (specs/intrigues.md §5,
 * ADR 0127), à la manière de Wildermyth : pour chaque rôle, on cherche les
 * personnes qui remplissent ses conditions, et on en tire une.
 *
 * Le vivier (`CastPool`) est ce que le serveur sait d'une ville au moment du
 * casting ; il le construit, ce module ne lit jamais la base (règle 19).
 *
 * Pur et déterministe : même gabarit, même vivier, même graine, même
 * distribution. Rien n'est stocké pour une intrigue qui n'est pas née.
 */

export interface CastPerson {
  id: string;
  /** La ville où la personne vit. */
  siteId: string;
  motive: Motive | null;
  /** Son archétype de vie (V3.2-29), s'il est connu. */
  archetype: string | null;
  poles: Partial<Record<PersonalityPoleKey, number>>;
  /** V4-237 — Ses convictions (bloc `worldview`), quand il en a : la clémence pardonne un aveu. */
  valeurs?: Partial<Record<WorldviewPoleKey, number>>;
  /** Ses lignes rouges et ses limites, telles qu'écrites sur sa fiche : ce qu'elle ne fera jamais. */
  lignes?: readonly string[];
  isPlayer: boolean;
  /**
   * V4-238 — Une personne calculée par la famille (un proche, un habitant
   * d'un tort) : elle ne tient un rôle que par un lien, une condition
   * `relation` du rôle ou un rôle posé par un tort. Sans quoi les centaines
   * de proches d'une ville noieraient les notables au hasard des rôles.
   */
  familyOnly?: boolean;
  /** V4-239 — Sa maison, son rang dans la maison (le chef 0, l'héritier 1) et son âge à la semaine du passage, quand on les connaît. */
  houseId?: string;
  houseRank?: number;
  age?: number;
  /** V4-221 — Ce que le manque pèse sur elle, de 0 à 100 (`worldgen/condition.ts`). Absent : inconnu, donc personne dans le besoin. */
  pression?: number;
  /** V4-221 — Le manque et son caractère la poussent vers une bande qui tient une route de la ville (V4-216). */
  tenteeParUneBande?: true;
  /** V4-49 — Elle cache une liaison qui lui coûterait cher (`worldgen/intimeEnVille.ts`). Absent : rien de connu. */
  amourCache?: boolean;
  /** V4-39 — L'institution de la ville dont elle est (`worldgen/societeEnVille.ts`). Absent : aucune, ou inconnue. */
  institution?: CleDInstitution;
}

/** Une relation du wiki, dans son sens stocké (SCHEMA.md §8). */
export interface CastRelation {
  from: string;
  type: RelationType;
  to: string;
}

/** V4-241 — Une personne de la ville qui n'y est plus : morte, disparue, en prison, en fuite. */
export interface CastAbsent extends CastPerson {
  etat: (typeof PERSON_STATES)[number];
}

/** V4-241 — Un tort vivant de la ville, avec ceux qui le portent (`porteursDuTort`). */
export interface TortDuVivier extends Pick<Wrong, "authorId" | "victimId" | "knownBy"> {
  porteurs: readonly string[];
}

export interface CastPool {
  /** La ville où l'intrigue germe : l'instigateur y vit. */
  siteId: string;
  /** Les agrégats du régime (V3.2-33). Un agrégat absent vaut 0. */
  regime: Partial<Record<RegimeAggregate, number>>;
  /** Les habitants de la ville, et les gens d'ailleurs qui leur sont liés. */
  people: readonly CastPerson[];
  relations: readonly CastRelation[];
  /** V4-241 — Ceux qui sont hors jeu : ils ne tiennent qu'un rôle qui demande une personne absente (condition `absent`). */
  absents?: readonly CastAbsent[];
  /** V4-241 — Les torts vivants de la ville (conditions `knows_wrong_of` et `wronged`). Absents : personne ne remplit ces rôles. */
  torts?: readonly TortDuVivier[];
}

export interface CastOptions {
  /** La destinée ouvre au personnage joué les rôles marqués `playerEligible` (§7). */
  playerMayTakeRoles: boolean;
  /** Les instigateurs d'intrigues déjà actives : écartés des rôles d'instigateur. */
  busyInstigators?: ReadonlySet<string>;
  /** Le plafond de la recherche, pour qu'un vivier immense ne fige pas le tour. */
  maxSteps?: number;
  /**
   * V3.2-114 — Le personnage que le destin place dans l'intrigue (un chapitre
   * du fil rouge) : il passe en tête des rôles `playerEligible`, et leurs
   * conditions ne s'appliquent pas à lui (le fil rouge est le lien).
   */
  fated?: string;
  /**
   * V4-236 — Des rôles déjà posés (rôle → personne) : une intrigue de suite
   * a pour instigateur le porteur du tort et pour cible son auteur. Un rôle
   * posé n'a que ce candidat, et ni ses conditions ni les filtres du rôle
   * (destinée, instigateur occupé) ne s'appliquent à lui : le tort est le lien.
   */
  fixed?: Readonly<Record<string, string>>;
  /** V4-241 — Le réglage « thèmes durs » de la partie. Sans lui, un gabarit `hard` ne se tire pas. */
  themesDurs?: boolean;
}

/** V4-241 — Ce gabarit peut-il se tirer avec ces réglages de contenu ? */
export function permisParLesReglages(template: Pick<IntrigueTemplate, "hard">, options: Pick<CastOptions, "themesDurs">): boolean {
  return template.hard !== "durs" || options.themesDurs === true;
}

export interface IntrigueCasting {
  templateKey: string;
  siteId: string;
  /** Rôle → personne ; `null` pour un rôle facultatif resté vide. */
  roles: Record<string, string | null>;
  /** La graine propre à cette intrigue : l'avancement (V3.2-109) en dérive ses tirages. */
  seed: number;
}

const DEFAULT_MAX_STEPS = 5_000;

/** Un index des relations, pour ne pas reparcourir la liste à chaque test. */
function relationIndex(relations: readonly CastRelation[]): Set<string> {
  return new Set(relations.map((r) => `${r.from}\u001f${r.type}\u001f${r.to}`));
}

function related(index: Set<string>, from: string, types: readonly RelationType[], to: string): boolean {
  return types.some((t) => index.has(`${from}\u001f${t}\u001f${to}`));
}

function inBounds(value: number, min: number | undefined, max: number | undefined): boolean {
  return (min === undefined || value >= min) && (max === undefined || value <= max);
}

/** V4-239 — Ce que `person` est pour `other`, lu dans les relations de famille du vivier et dans les maisons. */
function estParente(person: CastPerson, degree: KinDegree, other: CastPerson, index: Set<string>): boolean {
  switch (degree) {
    case "spouse":
      return related(index, person.id, ["married_to"], other.id) || related(index, other.id, ["married_to"], person.id);
    case "parent":
      return related(index, person.id, ["parent_of"], other.id) || related(index, other.id, ["adopted_by"], person.id);
    case "child":
      return related(index, other.id, ["parent_of"], person.id) || related(index, person.id, ["adopted_by"], other.id);
    case "sibling":
      return related(index, person.id, ["sibling_of", "half_sibling_of"], other.id) || related(index, other.id, ["sibling_of", "half_sibling_of"], person.id);
    case "heir":
      return person.houseId !== undefined && person.houseId === other.houseId && person.houseRank === 1;
    case "house_member":
      return person.houseId !== undefined && person.houseId === other.houseId;
  }
}

/** Un mineur au vivier : il ne tient un rôle que si ce rôle demande un âge. */
const estMineur = (p: CastPerson) => p.age !== undefined && p.age < AGE_ADULTE;

function meets(
  person: CastPerson,
  condition: RoleCondition,
  cast: ReadonlyMap<string, CastPerson | null>,
  index: Set<string>,
  pool: CastPool,
): boolean {
  switch (condition.kind) {
    case "motive":
      return person.motive !== null && condition.in.includes(person.motive);
    case "archetype":
      return estDeCesArchetypes(person.archetype, condition.in);
    case "pole":
      return inBounds(person.poles[condition.key] ?? 0, condition.min, condition.max);
    case "relation": {
      const other = cast.get(condition.to);
      // Un rôle facultatif resté vide ne peut pas servir de référence : la condition échoue.
      if (!other) return false;
      const out = related(index, person.id, condition.types, other.id);
      const inn = related(index, other.id, condition.types, person.id);
      return condition.direction === "out" ? out : condition.direction === "in" ? inn : out || inn;
    }
    case "no_relation": {
      const other = cast.get(condition.to);
      if (!other) return true;
      return !related(index, person.id, condition.types, other.id) && !related(index, other.id, condition.types, person.id);
    }
    case "same_site": {
      const other = cast.get(condition.as);
      return other ? other.siteId === person.siteId : false;
    }
    case "other_site": {
      const other = cast.get(condition.as);
      return other ? other.siteId !== person.siteId : false;
    }
    case "absent": {
      const etat = etatDAbsence(person, pool);
      return etat !== null && condition.in.some((a) => a === etat);
    }
    case "knows_wrong_of": {
      const auteur = cast.get(condition.author);
      return auteur ? (pool.torts ?? []).some((t) => t.authorId === auteur.id && t.victimId !== person.id && t.knownBy.includes(person.id)) : false;
    }
    case "wronged": {
      const porteur = cast.get(condition.bearer);
      return porteur ? (pool.torts ?? []).some((t) => t.authorId === person.id && t.knownBy.includes(porteur.id) && t.porteurs.includes(porteur.id)) : false;
    }
    case "in_need":
      return (person.pression ?? 0) >= DANS_LE_BESOIN;
    case "tempted_by_band":
      return person.tenteeParUneBande === true;
    case "hidden_love":
      return person.amourCache === true;
    case "institution":
      return person.institution !== undefined && condition.in.includes(person.institution);
    case "kin": {
      const other = cast.get(condition.to);
      return other ? condition.degrees.some((d) => estParente(person, d, other, index)) : false;
    }
    case "house": {
      const other = cast.get(condition.as);
      if (!other || person.houseId === undefined) return false;
      return (person.houseId === other.houseId) === condition.same;
    }
    case "age": {
      if (condition.adult && estMineur(person)) return false;
      if (person.age === undefined) return condition.max === undefined || condition.max >= AGE_ADULTE;
      return inBounds(person.age, condition.min, condition.max);
    }
  }
}

/** L'état d'une personne hors jeu, `away` pour qui vit ailleurs, `null` pour qui est en ville. */
function etatDAbsence(person: CastPerson | CastAbsent, pool: CastPool): string | null {
  if ("etat" in person) return person.etat;
  return person.siteId === pool.siteId ? null : "away";
}

/** Mélange de Fisher-Yates avec le générateur à graine fixe. */
function shuffle<T>(items: readonly T[], rng: SeededRng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Distribue les rôles d'un gabarit, ou rend `null` si un rôle obligatoire
 * ne trouve personne (ou si les conditions de ville ne tiennent pas).
 *
 * Les rôles sont pris dans l'ordre du gabarit. Pour chacun, les candidats
 * sont mélangés à graine fixe ; une recherche avec retour arrière garde la
 * première distribution complète. Revenir en arrière compte : le premier
 * instigateur tiré n'a peut-être pas de complice, un autre en a un.
 */
export function castIntrigue(
  template: IntrigueTemplate,
  pool: CastPool,
  seed: number,
  options: CastOptions,
): IntrigueCasting | null {
  const siteOk = template.siteConditions.every((c) => inBounds(pool.regime[c.aggregate] ?? 0, c.min, c.max));
  if (!siteOk) return null;

  const intrigueSeed = deriveSeed(seed, "intrigue", template.key, pool.siteId);
  const rng = new SeededRng(intrigueSeed);
  const index = relationIndex(pool.relations);
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
  let steps = 0;

  // Chaque rôle reçoit son ordre de candidats une fois, avant la recherche :
  // le retour arrière ne retire donc rien du générateur, et la distribution
  // ne dépend que de la graine et du vivier.
  const orders = template.roles.map((role) => {
    const posee = options.fixed?.[role.key];
    if (posee !== undefined) return pool.people.filter((p) => p.id === posee);
    // V4-241 : ceux qui sont hors jeu ne sont candidats qu'aux rôles d'absent.
    const candidats: readonly CastPerson[] = role.conditions.some((c) => c.kind === "absent") ? [...pool.people, ...(pool.absents ?? [])] : pool.people;
    const order = shuffle(candidats.filter((p) => eligible(p, role, pool, options)), rng);
    const fated = role.playerEligible && options.fated ? order.find((p) => p.id === options.fated) : undefined;
    return fated ? [fated, ...order.filter((p) => p !== fated)] : order;
  });

  const cast = new Map<string, CastPerson | null>();
  const used = new Set<string>();

  const search = (i: number): boolean => {
    if (i === template.roles.length) return true;
    const role = template.roles[i]!;
    for (const person of orders[i]!) {
      if (++steps > maxSteps) return false;
      if (used.has(person.id)) continue;
      const isFated = (role.playerEligible && person.id === options.fated) || options.fixed?.[role.key] === person.id;
      if (!isFated && !role.conditions.every((c) => meets(person, c, cast, index, pool))) continue;
      cast.set(role.key, person);
      used.add(person.id);
      if (search(i + 1)) return true;
      cast.delete(role.key);
      used.delete(person.id);
    }
    if (role.optional && steps <= maxSteps) {
      cast.set(role.key, null);
      if (search(i + 1)) return true;
      cast.delete(role.key);
    }
    return false;
  };

  if (!search(0)) return null;
  const roles: Record<string, string | null> = {};
  for (const role of template.roles) roles[role.key] = cast.get(role.key)?.id ?? null;
  return { templateKey: template.key, siteId: pool.siteId, roles, seed: intrigueSeed };
}

/** Les filtres qui ne dépendent d'aucun autre rôle : on les applique une fois, avant la recherche. */
function eligible(person: CastPerson, role: IntrigueRole, pool: CastPool, options: CastOptions): boolean {
  if (person.isPlayer && !(options.playerMayTakeRoles && role.playerEligible)) return false;
  if (person.familyOnly && !role.conditions.some((c) => c.kind === "relation" || c.kind === "kin" || c.kind === "house" || c.kind === "knows_wrong_of" || c.kind === "wronged")) return false;
  // V4-239 : un enfant devenu page (un héritier sous tutelle) n'est ni un amant, ni un complice ;
  // V4-241 : un enfant écrit au wiki non plus, dont on ne connaît que l'archétype.
  if ((estMineur(person) || person.archetype === "enfant") && !role.conditions.some((c) => c.kind === "age")) return false;
  if (role.kind === "instigator") {
    if (person.isPlayer) return false;
    if (person.siteId !== pool.siteId) return false;
    if (options.busyInstigators?.has(person.id)) return false;
  }
  return true;
}

/**
 * Distribue chaque gabarit et en tire un parmi ceux qui ont trouvé preneur,
 * selon leur poids. `null` si aucun ne trouve preneur : la ville est trop
 * calme, ou trop peu connue, pour une intrigue.
 */
export function chooseIntrigue(
  templates: readonly IntrigueTemplate[],
  pool: CastPool,
  seed: number,
  options: CastOptions,
): IntrigueCasting | null {
  const castable = templates
    .filter((t) => permisParLesReglages(t, options))
    .map((t) => ({ weight: t.weight, casting: castIntrigue(t, pool, seed, options) }))
    .filter((c): c is { weight: number; casting: IntrigueCasting } => c.casting !== null);
  if (castable.length === 0) return null;
  const total = castable.reduce((sum, c) => sum + c.weight, 0);
  let roll = new SeededRng(deriveSeed(seed, "choix", pool.siteId)).nextInt(total);
  for (const c of castable) {
    roll -= c.weight;
    if (roll < 0) return c.casting;
  }
  return castable.at(-1)!.casting;
}
