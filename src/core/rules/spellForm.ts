import { z } from "zod";
import { zFormulaNode } from "../schemas/rule-blocks/primitives";
import { WORLD_CAPABILITIES } from "./capacitesDeMonde";
import type { FormulaNode } from "../formula/ast";
import type { EffectNode } from "./triggers";
import type { DurableEffect, EffectArea, EffectTargets } from "../schemas/rule-blocks/effectVocabulary";
import { zEffectsBlockData, zSpellCastingBlockData } from "../schemas/rule-blocks/spellBlocks";
import type {
  EffectsBlockData,
  SpellCastingBlockData,
  SpellCastingTime,
  SpellDuration,
  SpellMaterial,
  SpellRange,
} from "../schemas/rule-blocks/spellBlocks";

/**
 * V4-55 — relire une fiche de sort écrite dans l'ancienne forme (version 1),
 * et lire la nouvelle pour le moteur.
 *
 * La version 1 gardait le temps d'incantation, la portée et la durée en texte
 * libre (anglais pour le SRD, français pour les fiches personnelles), la zone
 * et les classes dans le `custom_table` brut, et des champs propres à un sort
 * dans `effects`. Les relectures `v1 → v2` sont pures et reçoivent les autres
 * blocs de la même fiche (`siblings`), là où vivaient la zone, les classes,
 * la durée et la concentration (ADR 0152 §7). C'est le seul endroit du code
 * qui lit encore ces textes : une fois la fiche relue, le moteur ne lit plus
 * que des valeurs typées (`specs/editeur-de-fiche.md` §2.4, règle 7).
 */

// --- la forme 1, telle qu'elle est en base ----------------------------------

export const zSpellCastingV1 = z.object({
  level: z.number().int().min(0),
  school: z.string(),
  casting_time: z.string(),
  range: z.string(),
  components: z.array(z.enum(["V", "S", "M"])),
  material: z.string().optional().nullable(),
  duration: z.string(),
  concentration: z.boolean(),
  ritual: z.boolean(),
});
export type SpellCastingV1 = z.infer<typeof zSpellCastingV1>;

export const zEffectV1 = z.object({
  id: z.string(),
  trigger: z.string().optional(),
  damage_type: z.string().optional(),
  formula: zFormulaNode.optional(),
  save: z.object({ ability: z.string(), effect_on_success: z.string().optional() }).optional(),
  attack: z.object({ range: z.enum(["melee", "ranged"]) }).optional(),
  target: z
    .object({
      creature_types: z.array(z.string().min(1)).optional(),
      exclude_creature_types: z.array(z.string().min(1)).optional(),
      immune_conditions_block: z.array(z.string().min(1)).optional(),
    })
    .optional(),
  repeat_save: z.literal("turn_end").optional(),
  grant: z.enum(["temp_hp", "capability"]).optional(),
  /** V4-110 (E12) : avec `grant: "capability"`, la capacité de monde que le sort donne à sa cible le temps qu'il dure (Respiration aquatique). */
  capability: z.enum(WORLD_CAPABILITIES).optional(),
  /** V4-110 : le nombre de cibles au plus (Respiration aquatique : dix créatures consentantes). Absent : une. */
  targets_max: z.number().int().min(2).max(20).optional(),
  damage_type_choice: z.array(z.string().min(1)).min(2).optional(),
  leap: z.object({ on: z.literal("matching_dice"), range_m: z.number().positive() }).optional(),
  described: z.object({ fr: z.string().min(1), en: z.string().min(1).optional() }).optional(),
  detect: z.object({ what: z.literal("magic"), range_m: z.number().positive() }).optional(),
  /** V4-113 (C11) : sur un échec (ou une touche), la cible poussée ou attirée de `metres` depuis le lanceur. */
  push: z.object({ metres: z.number().positive(), direction: z.enum(["away", "toward"]) }).optional(),
  /** V4-113 (C12) : le lanceur se téléporte (Foulée brumeuse ; Porte dimensionnelle : lieu décrit, un compagnon). */
  teleport: z.object({ range_m: z.number().positive(), to: z.enum(["seen", "described"]).optional(), companions: z.number().int().min(1).optional() }).optional(),
});
export const zEffectsV1 = z.object({ effects: z.array(zEffectV1) });
export type EffectV1 = z.infer<typeof zEffectV1>;

// --- les textes de la forme 1 -----------------------------------------------

function sansAccents(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

function nombreFr(t: string): number {
  return Number(t.replace(/\s/g, "").replace(",", "."));
}

/** Pieds en mètres, à la manière du SRD français : 5 pieds = 1,50 m. */
export function feetToMeters(feet: number): number {
  return Math.round(feet * 0.3 * 100) / 100;
}

/** « 1 action », « Action Bonus, juste après… », « 1 reaction », « 10 minutes », « 8 hours ». Illisible : une action, jamais un coût deviné plus court que la règle. */
export function parseCastingTime(text: string): SpellCastingTime {
  const brut = text.trim();
  const t = sansAccents(brut);
  const virgule = brut.indexOf(",");
  const suite = virgule >= 0 ? brut.slice(virgule + 1).trim() : "";
  const fr = /\b(action bonus|reaction|heure|juste|apres)\b/.test(t) && !/\b(which|you|bonus action)\b/.test(t);
  const trigger: { trigger?: Record<string, string> } = suite && !/^ou rituel$/i.test(suite) ? { trigger: { [fr ? "fr" : "en"]: suite } } : {};
  const n = /^(\d+)/.exec(t);
  const amount = n ? Number(n[1]) : 1;
  if (/bonus/.test(t)) return { unit: "bonus_action", amount: 1, ...trigger };
  if (/reaction/.test(t)) return { unit: "reaction", amount: 1, ...trigger };
  if (/minute/.test(t)) return { unit: "minute", amount };
  if (/hour|heure/.test(t)) return { unit: "hour", amount };
  return { unit: "action", amount: 1 };
}

/** « 150 feet », « Self », « Touch », « 1 mile », « 18 m », « Personnelle », « 1,50 m ». Illisible : spéciale. */
export function parseRange(text: string): SpellRange {
  const t = sansAccents(text);
  if (/^(self|personnelle)/.test(t)) return { kind: "self" };
  if (/^(touch|contact)/.test(t)) return { kind: "touch" };
  if (/^(sight|vue|champ de vision)/.test(t)) return { kind: "sight" };
  if (/^(unlimited|illimitee)/.test(t)) return { kind: "unlimited" };
  const pieds = /^([\d,.]+)\s*(feet|foot|ft|pieds?)\b/.exec(t);
  if (pieds) return { kind: "distance", value: feetToMeters(nombreFr(pieds[1]!)), unit: "m" };
  const miles = /^([\d,.]+)\s*miles?\b/.exec(t);
  if (miles) return { kind: "distance", value: nombreFr(miles[1]!) * 1500, unit: "m" };
  const km = /^([\d,.]+)\s*km\b/.exec(t);
  if (km) return { kind: "distance", value: nombreFr(km[1]!) * 1000, unit: "m" };
  const metres = /^([\d,.]+)\s*(m|metres?)\b/.exec(t);
  if (metres) return { kind: "distance", value: nombreFr(metres[1]!), unit: "m" };
  return { kind: "special" };
}

/** « Instantaneous », « Up to 1 minute », « Until dispelled », « Concentration, jusqu'à 1 heure », « 8 heures ». Illisible : spéciale. */
export function parseDuration(text: string): SpellDuration {
  const t = sansAccents(text);
  if (/instantan/.test(t)) return { unit: "instantaneous" };
  if (/until dispelled|jusqu.a (sa )?dissipation|jusqu.a ce qu.il soit dissipe/.test(t)) {
    return /trigger|declench/.test(t) ? { unit: "until_dispelled", or_triggered: true } : { unit: "until_dispelled" };
  }
  const m = /(\d+)\s*(round|minute|hour|heure|day|jour)/.exec(t);
  if (!m) return { unit: "special" };
  const amount = Number(m[1]);
  const u = m[2]!;
  if (u === "round") return { unit: "round", amount };
  if (u === "minute") return { unit: "minute", amount };
  if (u === "hour" || u === "heure") return { unit: "hour", amount };
  return { unit: "day", amount };
}

/** Le prix (« worth at least 300 gp », « valant au moins 300 po ») et la consommation (« which the spell consumes », « que le sort consume »). */
export function parseMaterial(text: string | null | undefined): SpellMaterial | undefined {
  const brut = text?.trim();
  if (!brut) return undefined;
  const t = sansAccents(brut);
  const prix = /([\d][\d,. ]*)\+?\s*(gp|po)\b/.exec(t);
  const consumed = /consum|detrui/.test(t);
  return { text: brut, ...(prix ? { cost_gp: Number(prix[1]!.replace(/[,. ]/g, "")) } : {}), consumed };
}

const SHAPES: Record<string, EffectArea["shape"]> = { sphere: "sphere", cube: "cube", cylinder: "cylinder", line: "line", cone: "cone", emanation: "emanation" };

/** La zone brute du SRD (`area_of_effect`, en pieds) : géométrique, en mètres. Une ligne a 1,50 m de large. */
export function areaFromSrd(raw: unknown, range: SpellRange): EffectArea | undefined {
  if (raw === null || typeof raw !== "object" || !("type" in raw) || !("size" in raw)) return undefined;
  const shape = typeof raw.type === "string" ? SHAPES[raw.type.toLowerCase()] : undefined;
  if (!shape || typeof raw.size !== "number" || raw.size <= 0) return undefined;
  const size = feetToMeters(raw.size);
  // Interdiction (40 000 pieds carrés, lus en cube par la source) : pas une zone de combat ; le texte la décrit.
  if (size > 300) return undefined;
  return {
    shape,
    size,
    ...(shape === "line" ? { width: 1.5 } : {}),
    origin: range.kind === "self" || shape === "emanation" ? "self" : "point",
  };
}

// --- les autres blocs de la fiche, pour la relecture ------------------------

/** Les champs du `custom_table` brut (`field` / `value`, valeur en JSON ou en texte). */
export function rawFields(customTable: unknown): Record<string, unknown> {
  const rows = customTable !== null && typeof customTable === "object" && "rows" in customTable && Array.isArray(customTable.rows) ? customTable.rows : [];
  const out: Record<string, unknown> = {};
  for (const row of rows as unknown[]) {
    if (row === null || typeof row !== "object" || !("field" in row) || typeof row.field !== "string" || !("value" in row)) continue;
    const v = row.value;
    if (typeof v !== "string") {
      out[row.field] = v;
      continue;
    }
    try {
      out[row.field] = JSON.parse(v);
    } catch {
      // catch-attendu : une valeur brute qui n'est pas du JSON est du texte (« 3 », « wizard ») : on la garde telle quelle.
      out[row.field] = v;
    }
  }
  return out;
}

function classesFrom(fields: Record<string, unknown>): string[] {
  const raw = fields.classes;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((c: unknown) => (typeof c === "string" ? [c] : c !== null && typeof c === "object" && "index" in c && typeof c.index === "string" ? [c.index] : []));
}

/** Les autres blocs de la fiche (données en base, à leur version écrite), par type. */
export type Siblings = ReadonlyMap<string, unknown>;

/** Relecture de `spell_casting` v1 → v2. La zone et les classes viennent du `custom_table` brut de la fiche. */
export function spellCastingV1ToV2(data: unknown, siblings: Siblings = new Map()): SpellCastingBlockData {
  // Déjà en v2 : l'import SRD écrit par une fonction Postgres qui ne pose pas
  // `schema_version` (la ligne garde la valeur par défaut 1), la relecture
  // laisse donc passer telle quelle une donnée qui a déjà la forme 2.
  const deja = zSpellCastingBlockData.safeParse(data);
  if (deja.success) return deja.data;
  const v1 = zSpellCastingV1.parse(data);
  const fields = rawFields(siblings.get("custom_table"));
  const range = parseRange(v1.range);
  const area = areaFromSrd(fields.area_of_effect, range);
  const material = parseMaterial(v1.material);
  return {
    level: v1.level,
    school: v1.school,
    classes: classesFrom(fields),
    casting_time: parseCastingTime(v1.casting_time),
    range,
    ...(area ? { area } : {}),
    duration: parseDuration(v1.duration),
    concentration: v1.concentration,
    components: v1.components,
    ...(material ? { material } : {}),
    ritual: v1.ritual || /rituel|ritual/i.test(v1.casting_time),
  };
}

/** La durée d'un sort, en durée d'effet qui dure (ADR 0152 §4). Instantanée ou spéciale : jusqu'au repos, faute de mieux. */
export function durableDurationOf(d: SpellDuration): DurableEffect["duration"] {
  switch (d.unit) {
    case "round":
    case "minute":
    case "hour":
    case "day":
      return { unit: d.unit, amount: d.amount };
    case "until_dispelled":
      return { unit: "permanent" };
    default:
      return { unit: "until_rest" };
  }
}

const SPELL_SAVE_DC: FormulaNode = { op: "ref", name: "spell_save_dc" };

/** V4-110 : l'effet qui dure d'un sort qui donne une capacité de monde. */
export const SPELL_CAPABILITY = "spell_capability";

/** La moitié, arrondie à l'inférieur (règle de la sauvegarde réussie). */
export function halfOf(f: FormulaNode): FormulaNode {
  return { op: "floor", args: [{ op: "div", args: [f, { op: "num", value: 2 }] }] };
}

function lower(t: string | undefined): string | undefined {
  return t ? t.toLowerCase() : undefined;
}

/**
 * Relecture de `effects` v1 → v2 : chaque champ propre à un sort devient une
 * brique du vocabulaire commun (ADR 0152 §5). La durée et la concentration
 * d'un état tenu viennent de `spell_casting` (v1 ou v2) de la même fiche.
 *
 * L'attaque de sort attend l'effet « jet d'attaque » de V4-104 ; d'ici là,
 * elle se relit en dégâts sur la cible, avec `attack` noté pour le lancer.
 */
export function effectsV1ToV2(data: unknown, siblings: Siblings = new Map()): EffectsBlockData {
  // Déjà en v2 (voir `spellCastingV1ToV2`) : laissée telle quelle.
  const deja = zEffectsBlockData.safeParse(data);
  if (deja.success) return deja.data;
  const v1 = zEffectsV1.parse(data);
  const e = v1.effects[0];
  if (!e) return EMPTY_PAYLOAD;
  const casting = castingOf(siblings.get("spell_casting"));
  const durable: DurableEffect[] = [];
  const filter =
    e.target?.creature_types || e.target?.exclude_creature_types
      ? {
          filter: {
            ...(e.target.creature_types?.length ? { creature_types: e.target.creature_types } : {}),
            ...(e.target.exclude_creature_types?.length ? { exclude_creature_types: e.target.exclude_creature_types } : {}),
          },
        }
      : {};
  const damageType = lower(e.damage_type);
  const deal = (type: string | undefined, amount: FormulaNode): EffectNode => ({ action: "deal_damage", who: "target", amount, ...(type ? { damage_type: type } : {}) });

  const build = (type: string | undefined): { effects: EffectNode[]; kind: EffectTargets["kind"] } => {
    if (e.save) {
      const onFail: EffectNode[] = [];
      const onPass: EffectNode[] = [];
      if (e.formula) {
        onFail.push(deal(type, e.formula));
        if (sansAccents(e.save.effect_on_success ?? "") === "half") onPass.push(deal(type, halfOf(e.formula)));
      }
      if (e.push) onFail.push(pushEffect(e.push));
      const conditions = e.target?.immune_conditions_block ?? [];
      if (conditions.length > 0) {
        if (!durable.some((d) => d.id === "spell_condition")) {
          durable.push({
            id: "spell_condition",
            label: { fr: "Effet du sort" },
            conditions,
            modifiers: [],
            duration: casting ? durableDurationOf(casting.duration) : { unit: "until_rest" },
            concentration: casting?.concentration ?? false,
            ends_on: [],
            token: null,
            ...(e.repeat_save ? { repeat_save: { ability: abilityOf(e.save.ability), dc: SPELL_SAVE_DC } } : {}),
          });
        }
        onFail.push({ action: "apply_effect", who: "target", effect: "spell_condition" });
      }
      return {
        effects: [{ action: "saving_throw", who: "target", ability: abilityOf(e.save.ability), dc: SPELL_SAVE_DC, ...(onFail.length ? { on_fail: onFail } : {}), ...(onPass.length ? { on_pass: onPass } : {}) }],
        kind: "creature",
      };
    }
    if (e.attack) return { effects: [attackEffect(e.attack.range, [...(e.formula ? [deal(type, e.formula)] : []), ...(e.push ? [pushEffect(e.push)] : [])])], kind: "creature" };
    if (e.teleport) {
      const t = e.teleport;
      return { effects: [{ action: "teleport", who: "self", range_m: t.range_m, ...(t.to ? { to: t.to } : {}), ...(t.companions ? { companions: t.companions } : {}) }], kind: "self" };
    }
    if (e.grant === "capability" && e.capability) {
      // V4-110 : un effet qui dure sur la cible (soi par défaut), porteur de la capacité de monde.
      if (!durable.some((d) => d.id === SPELL_CAPABILITY)) {
        durable.push({
          id: SPELL_CAPABILITY,
          label: { fr: "Effet du sort" },
          conditions: [],
          modifiers: [{ target: e.capability, op: "set", value: 1 }],
          duration: casting ? durableDurationOf(casting.duration) : { unit: "hour", amount: 1 },
          concentration: casting?.concentration ?? false,
          ends_on: [],
          token: null,
        });
      }
      return { effects: [{ action: "apply_effect", who: "target", effect: SPELL_CAPABILITY }], kind: "creature" };
    }
    if (e.formula && e.grant === "temp_hp") return { effects: [{ action: "temp_hp", who: "self", amount: e.formula }], kind: "self" };
    if (e.formula && !type && !e.attack) return { effects: [{ action: "heal", who: "target", amount: e.formula }], kind: "creature" };
    if (e.formula) return { effects: [deal(type, e.formula)], kind: "creature" };
    if (e.described) return { effects: [{ action: "narrate_hint", text: e.described.fr }], kind: "point" };
    if (e.detect) return { effects: [revealEffect(e.detect.what, e.detect.range_m)], kind: "self" };
    return { effects: [], kind: "creature" };
  };

  const choix = e.damage_type_choice?.map((t) => t.toLowerCase());
  const base = build(choix ? choix[0] : damageType);
  if (base.effects.length === 0) return EMPTY_PAYLOAD;
  const variants = choix ? choix.map((t) => ({ id: t, label: { en: t }, effects: build(t).effects })) : null;
  return {
    targets: { kind: base.kind, ...filter, ...(e.targets_max ? { count: { op: "num" as const, value: e.targets_max } } : {}) },
    effects: base.effects,
    durable_effects: durable,
    variants,
    ...(e.leap ? { leap: e.leap } : {}),
  };
}

const EMPTY_PAYLOAD: EffectsBlockData = { targets: { kind: "creature" }, effects: [], durable_effects: [], variants: null };

/** L'attaque de sort : l'effet « jet d'attaque » de V4-104, à branches. */
/** Le bonus d'attaque des sorts du lanceur, lu dans ses nombres comme le DD (`spell_save_dc`). */
const SPELL_ATTACK_BONUS: FormulaNode = { op: "ref", name: "spell_attack_bonus" };

/** Attaque de sort (V4-104) : le d20 contre la CA de la cible, les dégâts au toucher (doublés au critique par le moteur). */
function attackEffect(reach: "melee" | "ranged", onHit: EffectNode[]): EffectNode {
  return { action: "attack", who: "target", reach, source: "spell", bonus: SPELL_ATTACK_BONUS, ...(onHit.length > 0 ? { on_hit: onHit } : {}) };
}

/** V4-113 (C11) : pousser ou attirer la cible depuis le lanceur. */
function pushEffect(p: { metres: number; direction: "away" | "toward" }): EffectNode {
  return { action: "move", who: "target", forced: { metres: p.metres, direction: p.direction, from: "self" } };
}

/** Détection de la magie : l'effet « révéler » (C16), dans sa forme minimale. */
function revealEffect(what: "magic", rangeM: number): EffectNode {
  return { action: "reveal", who: "self", what, range_m: rangeM };
}

function abilityOf(raw: string): "str" | "dex" | "con" | "int" | "wis" | "cha" {
  const k = raw.toLowerCase().slice(0, 3);
  if (k === "str" || k === "dex" || k === "con" || k === "int" || k === "wis" || k === "cha") return k;
  throw new Error(`caractéristique de sauvegarde illisible : ${raw}`);
}

/** `spell_casting` d'une fiche, qu'il soit encore en version 1 ou déjà en version 2. */
function castingOf(data: unknown): { duration: SpellDuration; concentration: boolean } | null {
  const v1 = zSpellCastingV1.safeParse(data);
  if (v1.success) return { duration: parseDuration(v1.data.duration), concentration: v1.data.concentration };
  if (data !== null && typeof data === "object" && "duration" in data && "concentration" in data && typeof data.concentration === "boolean") {
    const d = data.duration as SpellDuration;
    if (d && typeof d === "object" && "unit" in d) return { duration: d, concentration: data.concentration };
  }
  return null;
}

/**
 * Une donnée de bloc sans numéro de version (charge d'une surcharge de
 * variante, d'une version maison, d'une fiche maison rouverte) : la forme 2
 * si elle s'y lit, sinon la forme 1 relue. Les deux schémas ne se recouvrent
 * pas (la forme 1 a des textes là où la 2 a des objets), donc ce n'est pas
 * une devinette. `null` : aucune des deux.
 */
export function readUnversionedSpellBlock(blockType: "spell_casting" | "effects", data: unknown, siblings: Siblings = new Map()): unknown {
  if (blockType === "spell_casting") {
    const v2 = zSpellCastingBlockData.safeParse(data);
    if (v2.success) return v2.data;
    return zSpellCastingV1.safeParse(data).success ? spellCastingV1ToV2(data, siblings) : null;
  }
  const v2 = zEffectsBlockData.safeParse(data);
  if (v2.success) return v2.data;
  return zEffectsV1.safeParse(data).success ? effectsV1ToV2(data, siblings) : null;
}

/**
 * V4-55 : niveau, listes de classes et école d'un sort, lus dans son bloc
 * `spell_casting` (v2, ou v1 relu par la conversion tolérante avec ses blocs
 * voisins). C'est la seule source de la création de personnage : le tableau
 * brut `custom_table` de l'import SRD n'est plus lu. École en minuscules
 * (`evocation`), comme les choix de sorts l'attendent.
 */
export function spellMeta(blocks: Siblings): { level: number; classes: string[]; school: string; castingAction: boolean; ritual: boolean } | null {
  const raw = blocks.get("spell_casting");
  if (raw === undefined) return null;
  const lu = zSpellCastingBlockData.safeParse(readUnversionedSpellBlock("spell_casting", raw, blocks));
  if (!lu.success) return null;
  // V4-129 : « un temps d'incantation d'une action » (Maîtrise des sorts).
  const castingAction = lu.data.casting_time.unit === "action" && lu.data.casting_time.amount === 1;
  return { level: lu.data.level, classes: [...lu.data.classes], school: lu.data.school.toLowerCase(), castingAction, ritual: lu.data.ritual };
}

/**
 * V4-55 — passe en v2 les blocs `spell_casting` et `effects` d'une liste de
 * blocs (fiche personnelle, version maison, fiche maison), chacun relu avec
 * ses voisins. Les autres blocs sont rendus tels quels. `errors` nomme un
 * bloc illisible, laissé intact pour que la personne qui convertit le voie.
 */
export function upgradeSpellBlockList<B extends { block_type: string; data: unknown }>(blocks: readonly B[]): { blocks: B[]; changed: number; errors: string[] } {
  const siblings = new Map<string, unknown>(blocks.map((b) => [b.block_type, b.data]));
  const errors: string[] = [];
  let changed = 0;
  const out = blocks.map((b) => {
    if (b.block_type !== "spell_casting" && b.block_type !== "effects") return b;
    const deja = b.block_type === "spell_casting" ? zSpellCastingBlockData.safeParse(b.data).success : zEffectsBlockData.safeParse(b.data).success;
    if (deja) return b;
    const lu = readUnversionedSpellBlock(b.block_type, b.data, siblings);
    if (lu === null) {
      errors.push(`${b.block_type} : ni v1 ni v2`);
      return b;
    }
    changed++;
    return { ...b, data: lu };
  });
  return { blocks: out, changed, errors };
}
