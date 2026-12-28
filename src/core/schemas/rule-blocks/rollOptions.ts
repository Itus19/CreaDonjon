import { z } from "zod";
import { zLocalized } from "./primitives";
import { SPELL_SCHOOLS } from "./spellBlocks";

/**
 * V4-211 (brique A14, ADR 0190) — l'option au jet : ce qu'une règle propose de cocher AU MOMENT où l'on
 * lance un jet (Témérité, Coup brutal, Métamagie, Arme sacrée…). La fiche dit à quel jet, sous quel libellé,
 * et ce que cocher demande au serveur ; l'écran ne connaît plus aucune classe. Des données, jamais du code :
 * ce que l'option demande est soit un geste que le moteur sait jouer (liste fermée), soit une activation de
 * la MÊME fiche. Le serveur revérifie toujours tout (règle absolue 8).
 */

/**
 * Le jet où l'option se propose. `weapon_attack` et `weapon_damage` valent aussi à mains nues ; `unarmed_*`
 * seulement à mains nues. `after_weapon_attack` : sous le résultat d'une attaque d'arme (une attaque de plus).
 * `spell_attack_missed` : sous une attaque de sort ratée.
 */
export const ROLL_OPTION_ROLLS = [
  "weapon_attack",
  "unarmed_attack",
  "after_weapon_attack",
  "weapon_damage",
  "unarmed_damage",
  "spell_attack",
  "spell_save",
  "spell_effect",
  "heal",
  "spell_attack_missed",
] as const;
export type RollOptionRoll = (typeof ROLL_OPTION_ROLLS)[number];

const TOUT_SORT = ["spell_attack", "spell_save", "spell_effect", "heal"] as const;

/** Les gestes que le moteur joue à un jet, et les jets où chacun a un sens. */
export const ROLL_GESTURES = {
  reckless: ["weapon_attack"],
  brutal_strike: ["weapon_attack"],
  brutal_forceful: ["weapon_damage"],
  brutal_hamstring: ["weapon_damage"],
  brutal_staggering: ["weapon_damage"],
  brutal_sundering: ["weapon_damage"],
  sacred_weapon: ["weapon_attack"],
  true_strike: ["weapon_attack"],
  true_strike_radiant: ["weapon_attack"],
  shillelagh_force: ["weapon_attack"],
  martial_arts_bonus: ["unarmed_attack"],
  flurry_of_blows: ["unarmed_attack"],
  stunning_strike: ["weapon_damage"],
  open_hand_addle: ["unarmed_damage"],
  open_hand_push: ["unarmed_damage"],
  open_hand_topple: ["unarmed_damage"],
  quivering_palm: ["unarmed_damage"],
  horde_breaker: ["after_weapon_attack"],
  superior_prey: ["weapon_damage"],
  overchannel: ["spell_attack", "spell_save"],
  sculpt_spell: ["spell_save"],
  divine_intervention: TOUT_SORT,
  metamagic_careful: ["spell_save"],
  metamagic_distant: TOUT_SORT,
  metamagic_empowered: ["spell_attack", "spell_save"],
  metamagic_extended: TOUT_SORT,
  metamagic_heightened: ["spell_save"],
  metamagic_quickened: TOUT_SORT,
  metamagic_seeking: ["spell_attack_missed"],
  metamagic_subtle: TOUT_SORT,
  metamagic_transmuted: ["spell_attack", "spell_save"],
} as const satisfies Record<string, readonly RollOptionRoll[]>;
export type RollGesture = keyof typeof ROLL_GESTURES;
export const ROLL_GESTURE_IDS = Object.keys(ROLL_GESTURES) as [RollGesture, ...RollGesture[]];

/** Les gestes qui désignent une autre créature proche de la cible : une pastille par créature. */
export const GESTURES_ON_ANOTHER_CREATURE: readonly RollGesture[] = ["horde_breaker", "superior_prey"];

/** Les jets où une activation de la fiche peut s'ajouter (avant le dé ; pour des dégâts, une fois la touche connue). */
export const ACTIVATION_ROLLS: readonly RollOptionRoll[] = ["weapon_attack", "unarmed_attack", "weapon_damage", "unarmed_damage", ...TOUT_SORT];

export const zRollOption = z
  .object({
    /** Unique dans la fiche. */
    id: z.string().min(1).max(80),
    label: zLocalized,
    /** Ce que fait l'option, sous son libellé. */
    detail: zLocalized.optional(),
    rolls: z.array(z.enum(ROLL_OPTION_ROLLS)).min(1),
    asks: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("gesture"), gesture: z.enum(ROLL_GESTURE_IDS) }).strict(),
      /** Une activation de cette même fiche, jouée avec le jet : elle paie son coût, et vise la cible du jet si elle vise une créature. */
      z.object({ kind: z.literal("activation"), activation: z.string().min(1).max(120) }).strict(),
    ]),
    /** L'option n'est offerte que si un choix de cette fiche a reçu cette réponse (Proie du chasseur : `horde-breaker`). */
    if_option: z.string().min(1).optional(),
    /** Aux dégâts seulement : offerte si l'attaque a pris ce geste (un effet du Coup brutal). */
    after: z.enum(ROLL_GESTURE_IDS).optional(),
    /** Pour un sort : lesquels. */
    spell: z
      .object({
        min_level: z.number().int().min(0).max(9).optional(),
        max_level: z.number().int().min(0).max(9).optional(),
        schools: z.array(z.enum(SPELL_SCHOOLS)).min(1).optional(),
        keys: z.array(z.string().min(1)).min(1).max(30).optional(),
      })
      .strict()
      .optional(),
    /** Une autre créature à cette distance de la cible, en mètres : une pastille par créature. */
    other_creature_m: z.number().positive().max(100).optional(),
  })
  .strict()
  .superRefine((o, ctx) => {
    const permis: readonly RollOptionRoll[] = o.asks.kind === "gesture" ? ROLL_GESTURES[o.asks.gesture] : ACTIVATION_ROLLS;
    const refuses = o.rolls.filter((r) => !permis.includes(r));
    if (refuses.length > 0) ctx.addIssue({ code: "custom", path: ["rolls"], message: `Cette option ne se joue pas à ce jet : ${refuses.join(", ")}.` });
    const autre = o.asks.kind === "gesture" && GESTURES_ON_ANOTHER_CREATURE.includes(o.asks.gesture);
    if (autre !== (o.other_creature_m !== undefined)) ctx.addIssue({ code: "custom", path: ["other_creature_m"], message: "La distance d'une autre créature va avec un geste qui en désigne une, et seulement avec lui." });
    if (o.after !== undefined && !o.rolls.every((r) => r === "weapon_damage" || r === "unarmed_damage")) ctx.addIssue({ code: "custom", path: ["after"], message: "« Après un geste » ne vaut qu'aux dégâts." });
    if (o.spell !== undefined && !o.rolls.every((r) => (TOUT_SORT as readonly string[]).includes(r) || r === "spell_attack_missed")) ctx.addIssue({ code: "custom", path: ["spell"], message: "Un filtre de sort ne vaut que pour un sort." });
  });
export type RollOption = z.infer<typeof zRollOption>;

export const zRollOptionsBlockData = z
  .object({ options: z.array(zRollOption).max(20) })
  .refine((d) => new Set(d.options.map((o) => o.id)).size === d.options.length, { message: "Deux options au jet de même identifiant dans une fiche." });
export type RollOptionsBlockData = z.infer<typeof zRollOptionsBlockData>;
