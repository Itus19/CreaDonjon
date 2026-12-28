import { SeededRng } from "../dice/rng";
import { clamp } from "../psyche/apply";
import { PERSONALITY_POLE_KEYS } from "../psyche/keys";
import { MOTIVES, type Motive } from "../psyche/motives";
import type { RelationType } from "../relations/inverses";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { ARCHETYPES_DE_DEPART } from "../worldgen/archetypes";
import { convictionsDansLaVille, temperamentDansLaVille, type Mores } from "../worldgen/moeurs";
import { deriveSeed } from "../worldgen/seed";
import type { CastPerson, CastPool, CastRelation } from "./casting";
import type { IntrigueEvent, IntrigueState, ResolvedEffect } from "./progress";
import { renommerLIdentifiantDuTort } from "./wrongs";

/**
 * V3.2-109 (décision de l'auteur, 29 novembre 2026) — Les notables d'une
 * ville : les habitants calculés qui peuvent tenir un rôle dans une
 * intrigue, avant d'avoir une page. Ceux qu'une intrigue choisit reçoivent
 * une page réservée au MJ à sa naissance (`src/server/services/intrigues.ts`).
 *
 * Tirés de la ville en agrégat (taille, graine), à graine fixe : la même
 * ville a toujours les mêmes notables, avec le même réseau de liens
 * (famille, amitiés, rivalités, service). Les premiers sont les figures
 * dont les gabarits ont besoin (noble, marchand, prêtre, garde, malfrat).
 *
 * Module PUR.
 */

export interface Notable extends CastPerson {
  /** « noble, d'âge mûr » : le nom pour la table tant que personne ne connaît le vrai. */
  label: string;
}

const PREFIX = "notable:";

/** L'identifiant d'un notable pas encore devenu page : `notable:<ville>:<rang>`. */
export function isNotableId(id: string): boolean {
  return id.startsWith(PREFIX);
}

/**
 * V4-238 — Une personne calculée qui n'a pas encore de page : un notable, un
 * proche (`kin:`), un habitant nommé par un tort (`habitant:`). Elle reçoit
 * une page quand une intrigue la distribue, jamais au calcul de la ville.
 */
export function isComputedPersonId(id: string): boolean {
  return isNotableId(id) || id.startsWith("kin:") || id.startsWith("habitant:");
}

/** Les personnes calculées qu'une distribution de rôles fait entrer en jeu, et qui n'ont pas encore de page. */
export function aDonnerUnePage(roles: Iterable<string | null>, pages: ReadonlyMap<string, string>): Set<string> {
  const out = new Set<string>();
  for (const id of roles) if (id !== null && isComputedPersonId(id) && !pages.has(id)) out.add(id);
  return out;
}

const notableId = (siteId: string, rank: number) => `${PREFIX}${siteId}:${rank}`;

/** Les figures toujours présentes, dans l'ordre. */
const ALWAYS = ["noble", "marchand_etabli", "pretre", "garde", "malfrat"] as const;

/** Le reste se tire selon ces poids. */
const WEIGHTS: readonly [string, number][] = [
  ["noble", 1],
  ["marchand_etabli", 3],
  ["artisan", 3],
  ["garde", 2],
  ["pretre", 1],
  ["malfrat", 2],
  ["personnel_de_lieu", 2],
  ["pilier_de_bar", 1],
  ["journalier", 2],
  ["marchand_ambulant", 1],
  ["voyageur", 1],
  ["messager", 1],
  ["pelerin", 1],
  ["vieillard", 1],
  ["joueur", 1],
];

/** Les motifs qui vont de soi pour un archétype ; sept fois sur dix, le motif en vient. */
const MOTIVES_OF: Partial<Record<string, readonly Motive[]>> = {
  noble: ["conquest", "reputation", "duty", "wealth"],
  marchand_etabli: ["wealth", "reputation", "comfort"],
  marchand_ambulant: ["wealth", "comfort"],
  artisan: ["ability", "reputation", "wealth"],
  garde: ["duty", "protection"],
  pretre: ["faith", "knowledge", "serenity"],
  malfrat: ["wealth", "revenge", "conquest"],
  revendeur: ["wealth", "comfort"],
  pilier_de_bar: ["comfort", "revenge"],
  joueur: ["wealth", "comfort"],
  saltimbanque: ["reputation", "comfort"],
  mercenaire: ["wealth", "reputation"],
  refugie: ["protection", "comfort"],
  vieillard: ["serenity", "protection", "revenge"],
};

const AGES = ["jeune", "d'âge mûr", "âgé·e"] as const;

/** Ceux qui servent quelqu'un, et ceux qu'on sert. */
const SERVANTS = new Set(["garde", "personnel_de_lieu", "journalier", "messager"]);
const MASTERS = new Set(["noble", "marchand_etabli"]);

function pickWeighted(rng: SeededRng, items: readonly [string, number][]): string {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let roll = rng.nextInt(total);
  for (const [key, w] of items) {
    roll -= w;
    if (roll < 0) return key;
  }
  return items.at(-1)![0];
}

const labelOf = (archetype: string) => (ARCHETYPES_DE_DEPART.find((a) => a.key === archetype)?.label ?? archetype).toLowerCase();

/**
 * V4-35 — une personne calculée, telle que les mœurs de sa ville l'ont faite :
 * son tempérament déplacé, ses convictions tirées autour d'elles à graine
 * fixe, avec son écart à elle. Inchangée dans une ville sans mœurs.
 */
export function avecLesMoeurs<T extends CastPerson>(personne: T, mores: Mores | undefined, graine: number): T {
  if (mores === undefined) return personne;
  return { ...personne, poles: temperamentDansLaVille(personne.poles, mores), valeurs: { ...convictionsDansLaVille(mores, deriveSeed(graine, personne.id)), ...personne.valeurs } };
}

export function notablesOfCity(settlement: SettlementBlockData, siteId: string): { people: Notable[]; relations: CastRelation[] } {
  const rng = new SeededRng(deriveSeed(settlement.seed, "notables"));
  const count = clamp(Math.round(8 + 4 * Math.log10(Math.max(100, settlement.population) / 100)), 8, 24);

  const people: Notable[] = [];
  for (let rank = 0; rank < count; rank++) {
    const archetype: string = ALWAYS[rank] ?? pickWeighted(rng, WEIGHTS);
    const fitting = MOTIVES_OF[archetype];
    const motive = fitting && rng.nextInt(10) < 7 ? fitting[rng.nextInt(fitting.length)]! : MOTIVES[rng.nextInt(MOTIVES.length)]!;
    // Deux tirages moyennés : la plupart des gens sont modérés, quelques-uns tranchés.
    const poles = Object.fromEntries(PERSONALITY_POLE_KEYS.map((k) => [k, Math.round((rng.nextInt(121) - 60 + rng.nextInt(121) - 60) / 2)]));
    const age = archetype === "vieillard" ? "âgé·e" : AGES[rng.nextInt(AGES.length)]!;
    people.push({ id: notableId(siteId, rank), siteId, motive, archetype, poles, isPlayer: false, label: `${labelOf(archetype)}, ${age}` });
  }

  // Le réseau : chaque notable tire quelques liens vers d'autres.
  const relations: CastRelation[] = [];
  const seen = new Set<string>();
  const link = (from: Notable, type: RelationType, to: Notable) => {
    const key = `${from.id}|${type}|${to.id}`;
    if (from.id === to.id || seen.has(key)) return;
    seen.add(key);
    relations.push({ from: from.id, type, to: to.id });
  };
  const other = (me: Notable, among: readonly Notable[] = people) => {
    const choices = among.filter((p) => p.id !== me.id);
    return choices.length === 0 ? null : choices[rng.nextInt(choices.length)]!;
  };
  const chance = (percent: number) => rng.nextInt(100) < percent;
  for (const me of people) {
    for (let i = 0; i < 2; i++) {
      const o = other(me);
      if (o) link(me, "knows", o);
    }
    const masters = people.filter((p) => MASTERS.has(p.archetype ?? ""));
    const tirages: [number, () => void][] = [
      [30, () => { const o = other(me); if (o) link(me, (["parent_of", "sibling_of", "married_to"] as const)[rng.nextInt(3)]!, o); }],
      [50, () => { const o = other(me); if (o) link(me, "friend_of", o); }],
      [50, () => { const o = other(me); if (o) link(me, "rival_of", o); }],
      [25, () => { const o = other(me); if (o) link(me, "hates", o); }],
      [20, () => { const o = other(me); if (o) link(me, "loves", o); }],
      [SERVANTS.has(me.archetype ?? "") ? 80 : 0, () => { const o = other(me, masters); if (o) link(me, "serves", o); }],
      [me.archetype === "artisan" || me.archetype === "pretre" ? 40 : 0, () => { const o = other(me); if (o) link(me, "mentor_of", o); }],
      [MASTERS.has(me.archetype ?? "") ? 30 : 0, () => { const o = other(me, masters); if (o) link(me, "partner_of", o); }],
    ];
    for (const [p, tire] of tirages) if (chance(p)) tire();
  }
  return { people: people.map((n) => avecLesMoeurs(n, settlement.history_present?.mores, settlement.seed)), relations };
}

/**
 * Le vivier complet d'une ville : celui du wiki, plus les notables qui n'ont
 * pas encore de page. Un notable devenu page (`materialized` : notable →
 * entité) est déjà dans le vivier du wiki ; ses liens vers les autres
 * notables passent par son entité.
 */
export function withNotables(
  pool: CastPool,
  notables: { people: readonly Notable[]; relations: readonly CastRelation[] },
  materialized: ReadonlyMap<string, string>,
): CastPool {
  const present = new Set(pool.people.map((p) => p.id));
  const idOf = (id: string) => materialized.get(id) ?? id;
  const people = [...pool.people, ...notables.people.filter((n) => !materialized.has(n.id))];
  const ids = new Set(people.map((p) => p.id));
  const seen = new Set(pool.relations.map((r) => `${r.from}|${r.type}|${r.to}`));
  const relations = [...pool.relations];
  for (const r of notables.relations) {
    const from = idOf(r.from);
    const to = idOf(r.to);
    // Un notable devenu page mais absent du vivier (parti, supprimé) ne garde pas ses liens calculés.
    if (!ids.has(from) || !ids.has(to) || (materialized.has(r.from) && !present.has(from)) || (materialized.has(r.to) && !present.has(to))) continue;
    const key = `${from}|${r.type}|${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    relations.push({ from, type: r.type, to });
  }
  return { ...pool, people, relations };
}

/** Remplace, dans une intrigue et ce qui s'y est passé, les notables par leur page. */
export function replacePeople<T extends { state: IntrigueState; events: IntrigueEvent[] }>(change: T, map: ReadonlyMap<string, string>): T {
  const sw = (id: string) => map.get(id) ?? id;
  const roles = Object.fromEntries(Object.entries(change.state.roles).map(([k, v]) => [k, v === null ? null : sw(v)]));
  const events = change.events.map((ev) => ({
    ...ev,
    effects: ev.effects.map((e): ResolvedEffect => {
      switch (e.kind) {
        case "attitude":
          return { ...e, from: sw(e.from), toward: sw(e.toward) };
        case "relation":
          return { ...e, from: sw(e.from), to: sw(e.to) };
        case "state":
        case "release":
          return { ...e, person: sw(e.person) };
        case "reveal":
          return { ...e, witness: sw(e.witness), author: sw(e.author) };
        case "wrong":
          return { ...e, victim: sw(e.victim), author: sw(e.author) };
        case "regime":
          return e;
      }
    }),
    clues: ev.clues.map((c) => (c.person ? { ...c, person: sw(c.person) } : c)),
  }));
  // V4-236 : le tort d'une intrigue de suite se nomme par sa victime, qui a pu devenir page.
  const wrongId = change.state.wrongId ? renommerLIdentifiantDuTort(change.state.wrongId, sw) : undefined;
  // V4-239 : le fait d'une querelle se nomme souvent par une personne (un défunt, un enfant caché).
  const fait = change.state.houseTrigger;
  return { ...change, state: { ...change.state, roles, ...(wrongId ? { wrongId } : {}), ...(fait ? { houseTrigger: { ...fait, about: sw(fait.about) } } : {}) }, events };
}
