import { z } from "zod";
import { MOTIVES } from "../psyche/motives";
import { PERSONALITY_POLE_KEYS } from "../psyche/keys";
import { RELATION_TYPES } from "../relations/inverses";
import { REGIME_AGGREGATES, type RegimeAggregate } from "../worldgen/regime";
import { CLES_D_INSTITUTIONS, type CleDInstitution } from "../worldgen/societe";
import { FOLLOW_UP_ANSWERS, WRONG_GRAVITIES, WRONG_KINDS } from "./wrongs";

/**
 * V3.2-108 — Le gabarit d'une intrigue (specs/intrigues.md §4, ADR 0127).
 *
 * Un gabarit est une DONNÉE : des rôles avec leurs conditions, des étapes
 * avec leurs indices et leurs effets, des issues. Le casting (`casting.ts`)
 * le lit ; l'avancement (V3.2-109) appliquera ses effets.
 *
 * Les conditions et les effets sont des listes FERMÉES, lues par du code :
 * jamais un interpréteur (règle 7). Un rôle ne peut citer qu'un rôle
 * distribué avant lui, ce que le schéma vérifie : le casting peut donc
 * distribuer les rôles dans l'ordre, sans jamais buter sur un rôle inconnu.
 *
 * Module PUR : aucune dépendance hors de Zod et du noyau.
 */

const zKey = z
  .string()
  .min(1)
  .max(60)
  .regex(/^[a-z][a-z0-9_]*$/, "une clé en snake_case");

/** Les sept agrégats du régime d'une ville (V3.2-33, `worldgen/regime.ts`). */
export { REGIME_AGGREGATES, type RegimeAggregate };

/** Les genres de rôle. Seul le genre compte pour la destinée (qui le personnage peut être). */
export const ROLE_KINDS = ["instigator", "target", "accomplice", "victim", "witness", "ally"] as const;
export type RoleKind = (typeof ROLE_KINDS)[number];

/**
 * V4-239 — Les faits qui ouvrent une querelle de maison (§16.3) : une mort, un
 * âge atteint, une ruine, un tort entre maisons alliées, une défaite de
 * l'État, une guerre de l'histoire finie. Jamais un dé nu.
 */
export const HOUSE_TRIGGERS = ["death", "coming_of_age", "ruin", "wrong", "defeat", "war", "birth"] as const;
export type HouseTrigger = (typeof HOUSE_TRIGGERS)[number];

/** Un intervalle de −100 à +100 ; une borne absente ne limite pas. */
const zBounds = {
  min: z.number().int().min(-100).max(100).optional(),
  max: z.number().int().min(-100).max(100).optional(),
};

/**
 * Le sens d'une relation, vu depuis la personne qu'on teste :
 * `out` : elle → le rôle cité (« elle hait la cible ») ;
 * `in` : le rôle cité → elle (« la cible la hait ») ;
 * `any` : l'un ou l'autre.
 */
export const RELATION_DIRECTIONS = ["out", "in", "any"] as const;

/** Les états qu'un effet peut donner à une personne (V3.2-109 les applique). */
export const PERSON_STATES = ["dead", "missing", "imprisoned", "ruined", "fled"] as const;

/** V4-241 — Ce qui rend une personne absente de la ville : un état qui l'ôte du jeu, ou `away`, une vie ailleurs. */
export const ABSENCES = ["dead", "missing", "imprisoned", "fled", "away"] as const;

/**
 * V4-239 — Les degrés de parenté d'une condition `kin`. `heir` : l'héritier
 * désigné de la maison du rôle cité ; `house_member` : quelqu'un de sa maison.
 */
export const KIN_DEGREES = ["spouse", "parent", "child", "sibling", "heir", "house_member"] as const;
export type KinDegree = (typeof KIN_DEGREES)[number];

export const zRoleCondition = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("motive"), in: z.array(z.enum(MOTIVES)).min(1) }),
  z.object({ kind: z.literal("archetype"), in: z.array(z.string().min(1).max(60)).min(1) }),
  z.object({ kind: z.literal("pole"), key: z.enum(PERSONALITY_POLE_KEYS), ...zBounds }),
  z.object({
    kind: z.literal("relation"),
    types: z.array(z.enum(RELATION_TYPES)).min(1),
    to: zKey,
    direction: z.enum(RELATION_DIRECTIONS),
  }),
  z.object({
    kind: z.literal("no_relation"),
    types: z.array(z.enum(RELATION_TYPES)).min(1),
    to: zKey,
  }),
  z.object({ kind: z.literal("same_site"), as: zKey }),
  z.object({ kind: z.literal("other_site"), as: zKey }),
  // V4-241 (specs/intrigues.md §18.1) — Une personne qu'on ne croise plus en ville : le prisonnier d'une évasion, la personne qu'on imite.
  z.object({ kind: z.literal("absent"), in: z.array(z.enum(ABSENCES)).min(1) }),
  // V4-241 — Elle a vu un tort commis par le rôle cité, et sait qui l'a commis (`knownBy`), sans en être la victime.
  z.object({ kind: z.literal("knows_wrong_of"), author: zKey }),
  // V4-241 — Elle a commis un tort que le rôle cité porte, et dont il connaît l'auteur.
  z.object({ kind: z.literal("wronged"), bearer: zKey }),
  // V4-221 (specs/vie-du-monde.md §16.3) — Elle est dans le besoin : le manque la pousse à accepter ce qu'elle refuserait.
  z.object({ kind: z.literal("in_need") }),
  // V4-221 et V4-216 — Le manque la pousse à rejoindre une bande qui tient une route de la ville ; sans bande, personne.
  z.object({ kind: z.literal("tempted_by_band") }),
  // V4-49 (specs/histoire-du-monde.md §29) — Elle cache un amour que sa ville n'admet pas ; toujours une personne adulte.
  z.object({ kind: z.literal("hidden_love") }),
  // V4-39 (specs/histoire-du-monde.md §27) — Elle est d'une de ces institutions de la ville.
  z.object({ kind: z.literal("institution"), in: z.array(z.enum(CLES_D_INSTITUTIONS as [CleDInstitution, ...CleDInstitution[]])).min(1) }),
  // V4-239 (specs/intrigues.md §18.1) — Les querelles de maisons : ce que la personne testée est pour le rôle cité.
  z.object({ kind: z.literal("kin"), degrees: z.array(z.enum(KIN_DEGREES)).min(1), to: zKey }),
  // `same: false` : elle a une maison, et pas celle du rôle cité (qui peut n'en avoir aucune, comme un enfant caché).
  z.object({ kind: z.literal("house"), same: z.boolean(), as: zKey }),
  // L'âge en années ; `adult` : à partir de l'âge adulte. Un âge inconnu vaut celui d'un adulte.
  z.object({ kind: z.literal("age"), adult: z.literal(true).optional(), min: z.number().int().min(0).max(1000).optional(), max: z.number().int().min(0).max(1000).optional() }),
]);
export type RoleCondition = z.infer<typeof zRoleCondition>;

/** Une condition sur la ville où l'intrigue germe. */
export const zSiteCondition = z.object({
  kind: z.literal("regime"),
  aggregate: z.enum(REGIME_AGGREGATES),
  ...zBounds,
});
export type SiteCondition = z.infer<typeof zSiteCondition>;

export const zRole = z.object({
  key: zKey,
  kind: z.enum(ROLE_KINDS),
  label: z.string().min(1).max(80),
  conditions: z.array(zRoleCondition).max(8).default([]),
  /** Un rôle facultatif reste vide quand personne ne le remplit ; l'intrigue naît quand même. */
  optional: z.boolean().default(false),
  /** Le personnage joué peut tenir ce rôle, si la destinée le permet (specs/intrigues.md §7). */
  playerEligible: z.boolean().default(false),
});
export type IntrigueRole = z.infer<typeof zRole>;

/**
 * Les effets, appliqués par V3.2-109 par les chemins existants : attitude
 * (`applyDelta`), agrégat du régime, état d'une personne, relation ajoutée.
 * Un delta est borné à ±30 : un effet amorti, jamais un basculement.
 */
const zDelta = z.number().int().min(-30).max(30);
export const zIntrigueEffect = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("attitude"), from: zKey, toward: zKey, trust: zDelta.optional(), affinity: zDelta.optional(), respect: zDelta.optional(), fear: zDelta.optional() }),
  z.object({ kind: z.literal("regime"), aggregate: z.enum(REGIME_AGGREGATES), delta: zDelta }),
  z.object({ kind: z.literal("state"), role: zKey, state: z.enum(PERSON_STATES) }),
  z.object({ kind: z.literal("relation"), from: zKey, type: z.enum(RELATION_TYPES), to: zKey }),
  // V4-235 (specs/intrigues.md §18.1) : un tort qu'aucun état ne dit (une trahison, un déshonneur…).
  z.object({ kind: z.literal("wrong"), wrong: z.enum(WRONG_KINDS), victim: zKey, author: zKey, gravity: z.enum(WRONG_GRAVITIES).optional() }),
  // V4-241 : une personne disparue ou emprisonnée est rendue à la ville (une rançon payée, un enlèvement déjoué).
  z.object({ kind: z.literal("release"), role: zKey }),
  // V4-241 : le témoin parle ; les porteurs des torts de l'auteur qu'il connaît apprennent qui les a commis.
  z.object({ kind: z.literal("reveal"), witness: zKey, author: zKey }),
]);
export type IntrigueEffect = z.infer<typeof zIntrigueEffect>;

/**
 * Un indice : une trace posée sur une personne (un rôle) ou dans un lieu de
 * la ville. `difficulty` suit les paliers des indices déjà construits
 * (V3.2-81 à 87) ; le moteur en tire le DD.
 */
export const zClue = z.object({
  key: zKey,
  label: z.string().min(1).max(160),
  on: z.union([
    z.object({ role: zKey }),
    // V3.2-116 — `of` : la personne près de qui l'indice se trouve (son logis, son travail, sa rue).
    z.object({ place: z.enum(["home", "work", "tavern", "temple", "market", "street"]), of: zKey.optional() }),
  ]),
  difficulty: z.enum(["easy", "medium", "hard"]),
});
export type IntrigueClue = z.infer<typeof zClue>;

export const zStage = z
  .object({
    key: zKey,
    label: z.string().min(1).max(120),
    weeks: z.object({ min: z.number().int().min(1).max(52), max: z.number().int().min(1).max(52) }),
    clues: z.array(zClue).max(4).default([]),
    effects: z.array(zIntrigueEffect).max(6).default([]),
  })
  .refine((s) => s.weeks.min <= s.weeks.max, { message: "une durée dont le minimum dépasse le maximum" });
export type IntrigueStage = z.infer<typeof zStage>;

export const zIntrigueTemplate = z
  .object({
    key: zKey,
    label: z.string().min(1).max(120),
    /** Une phrase, pour le MJ et pour l'habillage par l'IA (V3.2-111). */
    summary: z.string().min(1).max(300),
    /** Poids relatif au tirage parmi les gabarits distribuables. */
    weight: z.number().int().min(1).max(100).default(10),
    siteConditions: z.array(zSiteCondition).max(4).default([]),
    roles: z.array(zRole).min(2).max(6),
    stages: z.array(zStage).min(3).max(5),
    outcomes: z.object({
      success: z.array(zIntrigueEffect).max(6),
      failure: z.array(zIntrigueEffect).max(6),
    }),
    /**
     * V4-236 (specs/intrigues.md §18.1) — Un gabarit de SUITE : il ne se tire
     * jamais au sort, il naît d'un tort (`germerDUnTort`). Son instigateur est
     * le porteur du tort, sa première cible en est l'auteur.
     */
    follows: z.object({ wrongs: z.array(z.enum(WRONG_KINDS)).min(1).max(WRONG_KINDS.length), answer: z.enum(FOLLOW_UP_ANSWERS) }).optional(),
    /**
     * V4-241 (specs/intrigues.md §18.1, ADR 0184 point 11) — Un gabarit dont le
     * cœur est la cruauté : jamais tiré quand « thèmes durs » est coupé. Un
     * meurtre ordinaire ne le porte pas : il existe toujours, et se dit sobrement.
     */
    hard: z.literal("durs").optional(),
    /**
     * V4-239 — Un gabarit de MAISON : il ne se tire jamais au sort, un de ces
     * faits l'ouvre (`declencheursDeMaison`), avec ses rôles de famille posés.
     */
    opensOn: z.array(z.enum(HOUSE_TRIGGERS)).min(1).optional(),
  })
  .superRefine((t, ctx) => {
    const roleKeys = t.roles.map((r) => r.key);
    if (new Set(roleKeys).size !== roleKeys.length) {
      ctx.addIssue({ code: "custom", message: "deux rôles portent la même clé" });
    }
    if (t.roles[0]?.kind !== "instigator" || t.roles[0].optional) {
      ctx.addIssue({ code: "custom", message: "le premier rôle est l'instigateur, et il est obligatoire" });
    }
    if (t.follows && !t.roles.some((r) => r.kind === "target")) {
      ctx.addIssue({ code: "custom", message: "un gabarit de suite a une cible : l'auteur du tort" });
    }
    if (t.opensOn && !t.roles.some((r) => r.conditions.some((c) => c.kind === "kin" || c.kind === "house"))) {
      ctx.addIssue({ code: "custom", message: "un gabarit de maison a au moins une condition `kin` ou `house`" });
    }
    // Un rôle ne cite qu'un rôle distribué AVANT lui.
    t.roles.forEach((role, index) => {
      const before = new Set(roleKeys.slice(0, index));
      for (const c of role.conditions) {
        const cited =
          c.kind === "relation" || c.kind === "no_relation" || c.kind === "kin"
            ? c.to
            : c.kind === "same_site" || c.kind === "other_site" || c.kind === "house"
              ? c.as
              : c.kind === "knows_wrong_of"
                ? c.author
                : c.kind === "wronged"
                  ? c.bearer
                  : null;
        if (cited !== null && !before.has(cited)) {
          ctx.addIssue({ code: "custom", message: `le rôle « ${role.key} » cite « ${cited} », qui n'est pas distribué avant lui` });
        }
      }
    });
    // Les effets et les indices ne citent que des rôles du gabarit.
    const known = new Set(roleKeys);
    const effects = [...t.stages.flatMap((s) => s.effects), ...t.outcomes.success, ...t.outcomes.failure];
    for (const e of effects) {
      const cited = e.kind === "attitude" ? [e.from, e.toward] : e.kind === "state" || e.kind === "release" ? [e.role] : e.kind === "reveal" ? [e.witness, e.author] : e.kind === "relation" ? [e.from, e.to] : e.kind === "wrong" ? [e.victim, e.author] : [];
      for (const k of cited) {
        if (!known.has(k)) ctx.addIssue({ code: "custom", message: `un effet cite le rôle inconnu « ${k} »` });
      }
    }
    for (const clue of t.stages.flatMap((s) => s.clues)) {
      const cited = "role" in clue.on ? clue.on.role : clue.on.of;
      if (cited !== undefined && !known.has(cited)) {
        ctx.addIssue({ code: "custom", message: `l'indice « ${clue.key} » cite le rôle inconnu « ${cited} »` });
      }
    }
  });
export type IntrigueTemplate = z.infer<typeof zIntrigueTemplate>;
/** La forme qu'on écrit à la main : les valeurs par défaut n'ont pas à y figurer. */
export type IntrigueTemplateInput = z.input<typeof zIntrigueTemplate>;
