import { z } from "zod";
import { zObstacles } from "./obstaclesDuCombat";
import { zTrapInstance } from "../schemas/blocks/traps";

/**
 * V3.1-104 (ADR 0041, option B) — Le changement que le moteur produit au nom
 * d'un joueur et que le serveur signe. Un objet FERMÉ : la fonction de la base
 * refuse toute clé hors de cette liste, ce schéma aussi, avant même de signer.
 */
const zStateChange = z
  .object({
    kind: z.enum(["participant", "runtime"]),
    id: z.string().uuid(),
    hp: z.number().int().min(0).optional(),
    temp_hp: z.number().int().min(0).optional(),
    conditions: z.array(z.string().min(1)).max(40).optional(),
  })
  .strict();

/**
 * V3.1-130 (ADR 0073) — poser un effet qui dure sur une instance de combat ou
 * un PJ de la campagne. `effect` est exactement ce que la base accepte : la
 * fonction refuse toute autre clé.
 */
const zEffectAdd = z
  .object({
    kind: z.literal("effect_add"),
    id: z.string().uuid(),
    bearer: z.enum(["participant", "entity"]),
    effect: z
      .object({
        label: z.string().min(1).max(200),
        source_key: z.string().min(1).max(200),
        modifiers: z.array(z.unknown()).max(20),
        duration: z.record(z.string(), z.unknown()),
        payload: z.record(z.string(), z.unknown()),
      })
      .strict(),
  })
  .strict();

/** V3.1-130 : retirer un effet (ligne de `entity_active_effects`) de la campagne. */
const zEffectRemove = z.object({ kind: z.literal("effect_remove"), id: z.string().uuid() }).strict();

/** V3.1-160 (ADR 0075) : le compte de tour d'un participant (réaction datée, usages « une fois par tour »). */
const zTurnUsageChange = z
  .object({
    kind: z.literal("turn_usage"),
    id: z.string().uuid(),
    turn_usage: z
      .object({
        reaction_at: z.string().max(40).nullable(),
        once: z.record(z.string().max(300), z.string().max(40)),
        // V3.1-165 (ADR 0076) : le budget du tour ; la base l'accepte depuis la migration du 165.
        // V4-66 : tout le budget de `zTurnBudget` (migration `20261209180000`), booléens compris ; V4-173 y ajoute deux clés.
        budget: z
          .object({
            at: z.string().max(40),
            action: z.number().int(),
            bonus: z.number().int(),
            attacks: z.number().int(),
            extraNotMagic: z.number().int(),
            moved: z.number().min(0).optional(),
            extraMovement: z.number().min(0).optional(),
            gestures: z.number().int().min(0).optional(),
            lightAttack: z.boolean().optional(),
            disengaged: z.boolean().optional(),
            // V4-173 (Briseur de hordes, migration `20261213120000`) : l'attaque en plus est faite, et l'id de la dernière cible d'arme.
            hordeBreaker: z.boolean().optional(),
            derniereCible: z.string().max(100).optional(),
            // V4-90 (migration `20261213170000`) : l'interaction gratuite du tour est prise.
            interaction: z.boolean().optional(),
          })
          .strict()
          .optional(),
      })
      .strict(),
    // V4-169 (ADR 0168, migration `20261212130000`) : la clé d'offre que ce changement prend ; écrit seulement si la ligne la porte encore.
    expect_once: z.string().min(1).max(300).optional(),
  })
  .strict();

/**
 * V3.1-200 (ADR 0099) — une demande de sauvegarde au nom d'une joueuse (son
 * sort à sauvegarde). `id` : la NOUVELLE demande, tirée par le serveur.
 * Fermée : ni le compte qui répond ni la fiche de la cible, que la base
 * déduit elle-même de la ligne de combat visée.
 */
const zSaveRequestChange = z
  .object({
    kind: z.literal("save_request"),
    id: z.string().uuid(),
    request: z
      .object({
        combat_id: z.string().uuid(),
        target_id: z.string().uuid(),
        label: z.string().min(1).max(300),
        ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
        dc: z.number().int().min(1).max(40),
        effect: z.record(z.string(), z.unknown()),
        origin_roll_id: z.string().uuid().nullable(),
      })
      .strict(),
  })
  .strict();

/** V3.1-181 (ADR 0078) : le masquage recalculé par le serveur et le total de Discrétion d'un Caché ; la base l'accepte depuis la migration du 181. */
const zPerceptionChange = z
  .object({
    kind: z.literal("perception"),
    id: z.string().uuid(),
    perception: z.object({ hidden_from_players: z.boolean().optional(), stealth_total: z.number().int().min(-10).max(60).nullable().optional() }).strict(),
  })
  .strict();

/** V3.1-183 (ADR 0078) : une créature invoquée par une joueuse ; la base vérifie que celle qui invoque est son PJ. */
const zSummonChange = z
  .object({
    kind: z.literal("summon"),
    id: z.string().uuid(),
    summon: z
      .object({
        summoner_id: z.string().uuid(),
        rule_key: z.string().min(1).max(200),
        label: z.string().min(1).max(200),
        ac: z.number().int().min(0).max(40).nullable(),
        hp_max: z.number().int().min(1).max(2000).nullable(),
        source_rule_key: z.string().min(1).max(200).nullable(),
      })
      .strict(),
  })
  .strict();

/** V3.1-183 : retirer une créature que la joueuse pilote (fin de l'effet). */
const zUnsummonChange = z.object({ kind: z.literal("unsummon"), id: z.string().uuid() }).strict();

/** V3.1-183 : poser (ou ôter, `null`) la forme portée. */
const zFormChange = z
  .object({
    kind: z.literal("form"),
    id: z.string().uuid(),
    form: z
      .object({ rule_key: z.string().min(1).max(200), mode: z.enum(["overlay", "replace"]), label: z.string().min(1).max(200), source_rule_key: z.string().min(1).max(200).optional() })
      .strict()
      .nullable(),
  })
  .strict();

/** V4-172 (Porté par le vent) : la place d'une créature alliée emportée par le moine ; la base n'accepte qu'une ligne alliée (migration du 12 décembre, 170000). */
const zPositionChange = z
  .object({
    kind: z.literal("position"),
    id: z.string().uuid(),
    position: z.object({ x: z.number().min(-1000).max(1000), y: z.number().min(-1000).max(1000) }).strict(),
  })
  .strict();

/** V4-191 (Vigilant) : l'Initiative d'une ligne, échangée avec un allié ; la base la refuse hors de la fenêtre de l'échange (migration du 17 décembre, 120000). */
const zInitiativeChange = z
  .object({
    kind: z.literal("initiative"),
    id: z.string().uuid(),
    initiative: z.number().int().min(-10).max(60),
  })
  .strict();

const zChange = z.union([zStateChange, zEffectAdd, zEffectRemove, zTurnUsageChange, zSaveRequestChange, zPerceptionChange, zSummonChange, zUnsummonChange, zFormChange, zPositionChange, zInitiativeChange]);

export const zEngineChange = z
  .object({
    key_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    nonce: z.string().uuid(),
    issued_at: z.string().datetime(),
    campaign_id: z.string().uuid(),
    changes: z.array(zChange).min(1).max(50),
  })
  .strict();

export type EngineChange = z.infer<typeof zEngineChange>;

/** V3.1-107 (ADR 0069) — une demande de LECTURE des participants d'un combat, signée comme un changement. Fermée, et sans `changes` : l'une ne passe jamais pour l'autre. */
export const zEngineReadRequest = z
  .object({
    key_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    nonce: z.string().uuid(),
    issued_at: z.string().datetime(),
    campaign_id: z.string().uuid(),
    combat_id: z.string().uuid(),
  })
  .strict();

export type EngineReadRequest = z.infer<typeof zEngineReadRequest>;

/**
 * V4-127 — les usages et la concentration d'un participant, écrits au nom d'une joueuse (le sort d'un
 * monstre qui part après sa réponse au Contresort) : `engine_set_participant_usage`, à part du changement
 * général. Fermé comme lui.
 */
export const zEngineUsageChange = z
  .object({
    key_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    nonce: z.string().uuid(),
    issued_at: z.string().datetime(),
    campaign_id: z.string().uuid(),
    participant_id: z.string().uuid(),
    resources_used: z.record(z.string().max(120), z.number().int().min(0)).optional(),
    concentration: z.object({ label: z.string().min(1).max(200) }).strict().nullable().optional(),
  })
  .strict();

/**
 * V4-175 — relever au nom d'une joueuse (`public.engine_raise_dead`) : une fiche (`entity_id`) ou une ligne de
 * combat (`participant_id`), exactement l'une des deux, et les PV rendus que le serveur a tranchés.
 */
export const zEngineRaiseDead = z
  .object({
    key_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    nonce: z.string().uuid(),
    issued_at: z.string().datetime(),
    campaign_id: z.string().uuid(),
    entity_id: z.string().uuid().optional(),
    participant_id: z.string().uuid().optional(),
    hp: z.number().int().min(1).max(10000),
  })
  .strict()
  .refine((b) => (b.entity_id === undefined) !== (b.participant_id === undefined), { message: "Une fiche ou une ligne, exactement l'une des deux." });

/**
 * La forme canonique d'une valeur JSON : clés d'objet triées à tous les
 * niveaux, aucun espace. Le serveur signe CE texte, et l'envoie tel quel à la
 * base, qui calcule l'HMAC sur les mêmes octets : la signature ne dépend
 * d'aucun ordre d'insertion des clés.
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/**
 * V3.1-160 (ADR 0075) — ouvrir une fenêtre de réaction : la partie lisible et
 * l'état figé, signés ensemble. La base les range sans rien recalculer ; une
 * joueuse ne peut ni fabriquer ni retoucher un jet suspendu.
 */
export const zEngineWindowOpen = z
  .object({
    key_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    nonce: z.string().uuid(),
    issued_at: z.string().datetime(),
    campaign_id: z.string().uuid(),
    window: z
      .object({
        combat_id: z.string().uuid().nullable(),
        kind: z.enum(["attack", "save", "check", "damage"]),
        label: z.string().min(1).max(300),
        view: z.record(z.string(), z.unknown()),
        choices: z.array(z.object({ user_id: z.string().uuid().nullable() }).passthrough()).min(1).max(20),
        state: z.record(z.string(), z.unknown()),
      })
      .strict(),
  })
  .strict();

/** V3.1-160 : reprendre une fenêtre fermée (lire son état figé, une fois). */
export const zEngineWindowResume = z
  .object({
    key_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    nonce: z.string().uuid(),
    issued_at: z.string().datetime(),
    campaign_id: z.string().uuid(),
    window_id: z.string().uuid(),
  })
  .strict();

/**
 * V4-96 (esquisse C) — le piège du plan qui a joué au pas d'une joueuse (`public.engine_spring_trap`) :
 * son état d'après dans son bloc (version vérifiée) et les obstacles du combat avec ses cases. Fermé.
 */
export const zEngineTrapSpring = z
  .object({
    key_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    nonce: z.string().uuid(),
    issued_at: z.string().datetime(),
    campaign_id: z.string().uuid(),
    combat_id: z.string().uuid(),
    block_id: z.string().uuid(),
    expected_version: z.number().int().min(1),
    trap: zTrapInstance,
    obstacles: zObstacles,
  })
  .strict();

/**
 * V4-195 (Glyphe de garde) — le glyphe tracé par une personne qui joue (`public.engine_place_spell_trap`) : le piège
 * posé par un sort (avec `sort`), sans identifiant (la base donne le premier libre), les détections que le lanceur
 * connaît d'office, et l'affichage du bloc s'il faut le créer.
 */
export const zEngineSpellTrapPlace = z
  .object({
    key_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    nonce: z.string().uuid(),
    issued_at: z.string().datetime(),
    campaign_id: z.string().uuid(),
    location_id: z.string().uuid(),
    user_id: z.string().uuid(),
    trap: zTrapInstance.omit({ id: true }).required({ sort: true }).strict(),
    detections: z.array(z.string().regex(/^[a-z0-9_-]{1,20}$/)).max(10),
    display: z.record(z.string(), z.unknown()),
  })
  .strict();
export type EngineSpellTrapPlace = z.infer<typeof zEngineSpellTrapPlace>;
