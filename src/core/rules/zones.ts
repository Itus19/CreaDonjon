import { z } from "zod";
import type { Rng } from "../dice/rng";
import { evaluate } from "../formula/evaluate";
import type { FormulaNode } from "../formula/ast";
import type { ResolvedEffect } from "./triggers";
import { substituteRefs } from "../formula/inspect";
import { ACTION_RESTRICTIONS, ZONE_MOMENTS, zEffectArea, zImmuniteSelonLaSource, zRollsBrick, zZoneScene, zZoneWall, type ActionRestriction, type PeriodicBrick, type ZoneBrick, type ZoneWall } from "../schemas/rule-blocks/effectVocabulary";
import { zFormulaNode, zModifierCondition, type ModifierCondition } from "../schemas/rule-blocks/primitives";
import { inArea, type AreaSpec, type Point } from "./geometry";
import { caseBruleeAuPoint, enFeuAuPoint, type CaseBrulee, type Quadrillage } from "./toileQuiBrule";
import { TAILLES, type Taille } from "./tailles";
import { SKILLS, type Skill } from "./abilities";
import { profilDEtats, type BriquesDEffet, type DefinitionsDEtats } from "./etats";

/**
 * V4-108 (D5, D6, D11) — les zones qui durent et l'effet de chaque tour, en
 * fonctions PURES. Aucun dé hors du `Rng` injecté (règle absolue 8), aucune
 * base : le service lit les effets posés et les positions, et applique ce
 * qui est rendu.
 *
 * À la pose, une zone et un effet de chaque tour se FIGENT avec les nombres
 * de leur source (le DD de sauvegarde du lanceur, le niveau d'emplacement) :
 * la zone n'a plus besoin de relire la fiche du lanceur à chaque tour. Les
 * dés restent des dés, lancés à chaque coup.
 */

/** Ce que la zone fait à une créature, figé : le DD est un nombre, les dégâts une formule sans référence. */
export interface CoupFige {
  when: (typeof ZONE_MOMENTS)[number][];
  save?: { ability: "str" | "dex" | "con" | "int" | "wis" | "cha"; dc: number; half_on_success?: boolean };
  damage?: { amount: FormulaNode; damage_type: string };
  /** V4-247 (Tempête radieuse) : d'autres dégâts du même coup, d'un autre type, sous la même sauvegarde. */
  also_damage?: { amount: FormulaNode; damage_type: string };
  /** V4-193 : frappe par tranche de tant de mètres parcourus dans la zone (Croissance d'épines). */
  per_metres?: number;
  conditions?: string[];
  /** V4-195 (Tempête de neige) : raté, la créature frappée perd sa Concentration. */
  breaks_concentration?: boolean;
  /** Les états tombent quand la créature sort de la zone. */
  while_inside?: boolean;
  /** Se libérer : une action, un test contre un DD figé. */
  escape?: { ability: "str" | "dex" | "con" | "int" | "wis" | "cha"; skill?: string; dc: number; /** V4-132 : les dégâts d'un test raté (Piège à mâchoires). */ fail_damage?: { amount: FormulaNode; damage_type: string } };
  /** V4-143 : un coup de mur frappe dans le mur (défaut) ou près de son côté actif ; V4-181 : ou dans une brèche. */
  /** V4-195 (Toile d'araignée) : `burning`, le coup du feu, dans une case qui brûle encore (jamais stocké : `coupsActifs` le forme). */
  where?: "inside" | "active_side" | "breach" | "near" | "burning";
  /** V4-181 : la distance au mur d'un coup `near`. */
  reach?: number;
  /** V4-181 : la couche du mur qui porte ce coup. */
  layer?: string;
  /** V4-181 : seule une créature qui voit est prise. */
  needs_sight?: boolean;
  /** V4-181 : les états tiennent par un effet qui dure (durée, sauvegarde répétée au DD figé). */
  hold?: TenueFigee;
  /** V4-187 : sur un échec, repoussée le long de la ligne (Bourrasque). */
  push?: { metres: number };
  /** V4-132 : le coup referme la zone (Piège à mâchoires) : touché, il ne frappe plus. */
  springs?: boolean;
  /** V4-132 (règles 2014) : qui traverse à la moitié de sa Vitesse n'a pas de jet (chausse-trappes, billes). */
  half_speed_safe?: boolean;
}

/** V4-181 — la tenue d'un état posé par un coup de zone, figée à la pose. */
export interface TenueFigee {
  rounds?: number;
  until_turn_end?: boolean;
  /** V4-258 : jusqu'au début du prochain tour de qui le subit. */
  until_next_turn_start?: true;
  restrictions?: ActionRestriction[];
  /** V4-197 : l'état tombe aussi aux dégâts subis. */
  ends_on_damage?: boolean;
  /** V4-197 : les attaques contre la créature, changées tant qu'il tient. */
  attacks_against?: { roll: "advantage" | "disadvantage"; range: "any" | "contact" | "beyond_contact" }[];
  repeat_save?: { ability: "str" | "dex" | "con" | "int" | "wis" | "cha"; dc: number; on?: "turn_end" | "source_turn_start"; needed?: number; on_fail_limit?: string[]; leaves_plan?: boolean };
}

/** V4-143 — un mur figé : ce qu'il bloque, son côté actif, et son orientation sur le plan (degrés, 0 : vers +x). */
export interface MurFige extends ZoneWall {
  angle: number;
  /** La longueur (ligne) ou le rayon (anneau) posé sur le plan, au plus celui de la fiche ; absent, celui de la fiche. */
  size?: number;
  /** V4-181 : le tracé d'un mur à coudes (Mur de vent), en points relatifs à son centre. */
  trace?: Point[];
}

export interface ZoneFigee {
  area: ZoneBrick["area"];
  anchor: ZoneBrick["anchor"];
  affects: ZoneBrick["affects"];
  self?: boolean;
  /** V4-149 : la zone est l'aura de son porteur (Nimbe sacré). */
  aura?: true;
  /** Les créatures désignées au lancement (clés de porteur) : la zone touche tout le monde sauf elles. */
  spared?: string[];
  hits?: CoupFige[];
  scene?: NonNullable<ZoneBrick["scene"]>;
  /** V4-195 : ce que la zone dissipe en se posant (Lumière du jour : les Ténèbres de niveau 3 ou moins). */
  dispels?: NonNullable<ZoneBrick["dispels"]>;
  /** V4-195 : le niveau d'emplacement du sort qui l'a posée, figé à la pose ; absent : inconnu. */
  level?: number;
  /** V4-167 : ce que la zone donne à qui elle touche, figé (cibles résolues, valeurs en nombres). */
  modifiers?: ModificateurDeZone[];
  /** V4-195 (Invocation d'animaux) : ce que la zone donne à son lanceur seul, à `within_m` mètres au plus de son centre. */
  source_modifiers?: { within_m: number; modifiers: ModificateurDeZone[] };
  /** V4-193 (Cercle magique) : les jets subis et l'immunité selon la source de qui s'y trouve. */
  rolls?: NonNullable<ZoneBrick["rolls"]>;
  condition_immunity_vs?: NonNullable<ZoneBrick["condition_immunity_vs"]>;
  /** V4-193 (Cercle magique) : la barrière par type, et la protection donnée hors de la zone (cercle inversé). */
  barrier?: { creature_types: string[]; blocks: "entering" | "leaving"; teleport_dc?: number };
  protects_outside?: true;
  /** V4-143 : la zone est un mur. */
  wall?: MurFige;
  /** V4-132 : un coup `springs` a déjà touché ; ces coups-là ne frappent plus (la libération reste). */
  sprung?: boolean;
  /** V4-247 (Cordon de flèches) : les tirs qui restent ; à zéro, plus aucun coup ne part. Absent : sans compte. */
  ammo?: number;
  /** V4-181 : elle s'éloigne de sa source au début de chacun de ses tours (Brume mortelle). */
  drift?: NonNullable<ZoneBrick["drift"]>;
  /** V4-187 : une ligne dirigée depuis son porteur (Bourrasque) ; `aim`, sa direction en degrés une fois choisie. */
  aimed?: true;
  aim?: number;
  wind?: NonNullable<ZoneBrick["wind"]>;
  /** V4-195 (Toile d'araignée) : la zone brûle par cases (`toileQuiBrule.ts`). */
  flammable?: { cell_m: number; damage: { amount: FormulaNode; damage_type: string } };
  /** V4-195 (Toile d'araignée) : sans sol ni masse solide sous elle, la zone s'effondre (`toileSansAppui.ts`). */
  needs_support?: true;
  /** V4-195 (Croissance d'épines) : la zone se camoufle ; DD figé à la pose (`solPiege.ts`). */
  camouflaged?: { dc: number; skills: Skill[] };
}

/** Un modificateur qu'une zone donne, figé à la pose. */
export interface ModificateurDeZone {
  target: string;
  op: "add" | "set" | "min" | "max" | "advantage" | "disadvantage";
  value?: number;
  /** V4-247 (Cercle de pouvoir) : ne joue que dans cette situation (contre la magie), lue au jet. */
  if?: ModifierCondition;
}

export interface PeriodiqueFige {
  when: PeriodicBrick["when"];
  kind: PeriodicBrick["kind"];
  amount: FormulaNode;
  damage_type?: string;
  /** V4-115 (F5) : ne joue pas si le porteur a subi ces types de dégâts depuis son dernier tour. */
  unless_damaged_by?: string[];
}

/** La zone figée telle qu'elle se range dans `payload` (relue par `effectFromRow`). */
/** V4-181 : le nombre de coudes d'un mur à forme libre (Mur de vent), au plus. */
export const MAX_COUDES = 10;

export const zZoneFigee = z.object({
  area: zEffectArea,
  anchor: z.enum(["bearer", "spell_object"]),
  affects: z.enum(["all", "enemies", "allies"]),
  self: z.boolean().optional(),
  aura: z.literal(true).optional(),
  spared: z.array(z.string().min(1)).max(100).optional(),
  hits: z
    .array(
      z.object({
        when: z.array(z.enum(ZONE_MOMENTS)).min(1),
        save: z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: z.number().int(), half_on_success: z.boolean().optional() }).optional(),
        damage: z.object({ amount: zFormulaNode, damage_type: z.string().min(1) }).optional(),
        also_damage: z.object({ amount: zFormulaNode, damage_type: z.string().min(1) }).optional(),
        conditions: z.array(z.string().min(1)).optional(),
        /** V4-195 (Tempête de neige). */
        breaks_concentration: z.boolean().optional(),
        while_inside: z.boolean().optional(),
        escape: z
          .object({
            ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
            skill: z.string().min(1).optional(),
            dc: z.number().int(),
            fail_damage: z.object({ amount: zFormulaNode, damage_type: z.string().min(1) }).optional(),
          })
          .optional(),
        where: z.enum(["inside", "active_side", "breach", "near", "burning"]).optional(),
        reach: z.number().positive().optional(),
        layer: z.string().min(1).optional(),
        needs_sight: z.boolean().optional(),
        per_metres: z.number().positive().optional(),
        hold: z
          .object({
            rounds: z.number().int().positive().optional(),
            until_turn_end: z.boolean().optional(),
            until_next_turn_start: z.literal(true).optional(),
            restrictions: z.array(z.enum(ACTION_RESTRICTIONS)).optional(),
            repeat_save: z
              .object({
                ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
                dc: z.number().int(),
                on: z.enum(["turn_end", "source_turn_start"]).optional(),
                needed: z.number().int().min(1).optional(),
                on_fail_limit: z.array(z.string().min(1)).optional(),
                leaves_plan: z.boolean().optional(),
              })
              .optional(),
          })
          .optional(),
        push: z.object({ metres: z.number().positive() }).optional(),
        springs: z.boolean().optional(),
        half_speed_safe: z.boolean().optional(),
      }),
    )
    .optional(),
  scene: zZoneScene.optional(),
  /** V4-195 (Lumière du jour, Ténèbres) : ce qu'elle dissipe en se posant, et le niveau de son sort. */
  dispels: z.object({ what: z.enum(["magical_darkness", "magical_light"]), max_level: z.number().int().min(0).max(9) }).optional(),
  level: z.number().int().min(0).max(9).optional(),
  flammable: z.object({ cell_m: z.number().positive().max(6), damage: z.object({ amount: zFormulaNode, damage_type: z.string().min(1).max(30) }) }).optional(),
  needs_support: z.literal(true).optional(),
  camouflaged: z.object({ dc: z.number().int(), skills: z.array(z.enum(SKILLS as unknown as [Skill, ...Skill[]])).min(1) }).optional(),
  modifiers: z
    .array(z.object({ target: z.string().min(1).max(120), op: z.enum(["add", "set", "min", "max", "advantage", "disadvantage"]), value: z.number().optional(), if: zModifierCondition.optional() }))
    .max(20)
    .optional(),
  source_modifiers: z
    .object({
      within_m: z.number().positive().max(30),
      modifiers: z.array(z.object({ target: z.string().min(1).max(120), op: z.enum(["add", "set", "min", "max", "advantage", "disadvantage"]), value: z.number().optional(), if: zModifierCondition.optional() })).min(1).max(20),
    })
    .optional(),
  /** V4-193 (Cercle magique) : les jets subis et l'immunité selon la source de qui s'y trouve. */
  rolls: zRollsBrick.optional(),
  condition_immunity_vs: zImmuniteSelonLaSource.optional(),
  barrier: z.object({ creature_types: z.array(z.string().min(1).max(40)).min(1).max(14), blocks: z.enum(["entering", "leaving"]), teleport_dc: z.number().int().optional() }).optional(),
  protects_outside: z.literal(true).optional(),
  drift: z.object({ metres: z.number().positive().max(30), away_from: z.literal("source") }).optional(),
  aimed: z.literal(true).optional(),
  aim: z.number().min(-360).max(360).optional(),
  wind: z.object({ disperses_gas: z.boolean().optional(), headwind: z.boolean().optional() }).optional(),
  wall: zZoneWall
    .extend({
      angle: z.number().min(-360).max(360),
      size: z.number().positive().max(300).optional(),
      /** V4-181 : le tracé d'un mur à coudes, en points relatifs à son centre (l'objet du sort), dans l'ordre. */
      trace: z.array(z.object({ x: z.number(), y: z.number() })).min(2).max(MAX_COUDES + 1).optional(),
    })
    .optional(),
  sprung: z.boolean().optional(),
  ammo: z.number().int().min(0).optional(),
});

export const zPeriodiqueFige = z.object({
  when: z.enum(["turn_start", "turn_end"]),
  kind: z.enum(["damage", "heal", "temp_hp"]),
  amount: zFormulaNode,
  damage_type: z.string().min(1).optional(),
  unless_damaged_by: z.array(z.string().min(1)).optional(),
});

/** Un nombre de la source : une référence inconnue ou un dé dans un DD est une faute de donnée, levée comme à l'évaluation. */
const SANS_DE: Rng = {
  nextInt() {
    throw new Error("un DD de zone ne lance pas de dé");
  },
};

/**
 * Fige une zone avec les nombres de sa source. Lève sur une référence inconnue
 * (l'appelant la refuse). `spared` : les créatures désignées au lancement,
 * gardées seulement si la zone le permet (`spare_chosen`).
 */
export function figerZone(
  zone: ZoneBrick,
  refs: Readonly<Record<string, number>>,
  spared?: readonly string[],
  /** V4-167 : la cible d'un modificateur `{choice:…}` selon les choix du lanceur ; `null` : rien à donner. Absent : la cible telle quelle. */
  resoudreCible?: (target: string) => string | null,
  /** V4-143 : l'orientation d'un mur sur le plan, en degrés (0 : vers +x) ; absent, 0. Le MJ la règle ensuite sur le plan. */
  angle = 0,
): ZoneFigee {
  const figer = (m: NonNullable<ZoneBrick["modifiers"]>[number]): ModificateurDeZone[] => {
    const target = resoudreCible ? resoudreCible(m.target) : m.target;
    if (target === null || target.includes("{choice:")) return [];
    if (m.op !== "add" && m.op !== "set" && m.op !== "min" && m.op !== "max" && m.op !== "advantage" && m.op !== "disadvantage") return [];
    const value = m.value === undefined ? undefined : typeof m.value === "number" ? m.value : evaluate(m.value, refs, SANS_DE, "roll").value;
    return [{ target, op: m.op, ...(value !== undefined ? { value } : {}), ...(m.if ? { if: m.if } : {}) }];
  };
  const modifiers = (zone.modifiers ?? []).flatMap(figer);
  const duLanceur = (zone.source_modifiers?.modifiers ?? []).flatMap(figer);
  const taille = zone.area_size ? evaluate(zone.area_size, refs, SANS_DE, "roll").value : null;
  return {
    area: taille !== null && taille > 0 ? { ...zone.area, size: taille } : zone.area,
    anchor: zone.anchor,
    affects: zone.affects,
    ...(zone.self ? { self: true } : {}),
    ...(zone.aura ? { aura: true as const } : {}),
    ...(zone.spare_chosen && spared ? { spared: [...new Set(spared)] } : {}),
    ...(zone.hits && zone.hits.length > 0
      ? {
          hits: zone.hits.map((h) => ({
            when: [...h.when],
            ...(h.save ? { save: { ability: h.save.ability, dc: evaluate(h.save.dc, refs, SANS_DE, "roll").value, ...(h.save.half_on_success ? { half_on_success: true } : {}) } } : {}),
            ...(h.damage ? { damage: { amount: substituteRefs(h.damage.amount, refs), damage_type: h.damage.damage_type } } : {}),
            ...(h.also_damage ? { also_damage: { amount: substituteRefs(h.also_damage.amount, refs), damage_type: h.also_damage.damage_type } } : {}),
            ...(h.conditions && h.conditions.length > 0 ? { conditions: [...h.conditions] } : {}),
            ...(h.while_inside ? { while_inside: true } : {}),
            ...(h.breaks_concentration ? { breaks_concentration: true } : {}),
            ...(h.escape
              ? {
                  escape: {
                    ability: h.escape.ability,
                    ...(h.escape.skill ? { skill: h.escape.skill } : {}),
                    dc: evaluate(h.escape.dc, refs, SANS_DE, "roll").value,
                    ...(h.escape.fail_damage ? { fail_damage: { amount: substituteRefs(h.escape.fail_damage.amount, refs), damage_type: h.escape.fail_damage.damage_type } } : {}),
                  },
                }
              : {}),
            ...(h.where ? { where: h.where } : {}),
            ...(h.springs ? { springs: true } : {}),
            ...(h.half_speed_safe ? { half_speed_safe: true } : {}),
            ...(h.reach !== undefined ? { reach: h.reach } : {}),
            ...(h.layer ? { layer: h.layer } : {}),
            ...(h.needs_sight ? { needs_sight: true } : {}),
            ...(h.per_metres !== undefined ? { per_metres: h.per_metres } : {}),
            ...(h.hold
              ? {
                  hold: {
                    ...(h.hold.rounds !== undefined ? { rounds: h.hold.rounds } : {}),
                    ...(h.hold.until_turn_end ? { until_turn_end: true } : {}),
                    ...(h.hold.until_next_turn_start ? { until_next_turn_start: true as const } : {}),
                    ...(h.hold.restrictions ? { restrictions: [...h.hold.restrictions] } : {}),
                    ...(h.hold.ends_on_damage ? { ends_on_damage: true } : {}),
                    ...(h.hold.attacks_against ? { attacks_against: h.hold.attacks_against.map((a) => ({ ...a })) } : {}),
                    ...(h.hold.repeat_save
                      ? {
                          repeat_save: {
                            ability: h.hold.repeat_save.ability,
                            dc: evaluate(h.hold.repeat_save.dc, refs, SANS_DE, "roll").value,
                            ...(h.hold.repeat_save.on ? { on: h.hold.repeat_save.on } : {}),
                            ...(h.hold.repeat_save.needed !== undefined ? { needed: h.hold.repeat_save.needed } : {}),
                            ...(h.hold.repeat_save.on_fail_limit ? { on_fail_limit: [...h.hold.repeat_save.on_fail_limit] } : {}),
                            ...(h.hold.repeat_save.leaves_plan ? { leaves_plan: true } : {}),
                          },
                        }
                      : {}),
                  },
                }
              : {}),
            ...(h.push ? { push: { metres: h.push.metres } } : {}),
          })),
        }
      : {}),
    ...(zone.scene ? { scene: { ...zone.scene } } : {}),
    ...(zone.dispels ? { dispels: { ...zone.dispels } } : {}),
    ...(zone.ammo ? { ammo: Math.max(0, evaluate(zone.ammo, refs, SANS_DE, "roll").value) } : {}),
    ...(refs["slot.level"] !== undefined ? { level: refs["slot.level"] } : {}),
    ...(modifiers.length > 0 ? { modifiers } : {}),
    ...(zone.source_modifiers && duLanceur.length > 0 ? { source_modifiers: { within_m: zone.source_modifiers.within_m, modifiers: duLanceur } } : {}),
    ...(zone.rolls ? { rolls: zone.rolls } : {}),
    ...(zone.condition_immunity_vs ? { condition_immunity_vs: zone.condition_immunity_vs } : {}),
    ...(zone.barrier ? { barrier: { creature_types: [...zone.barrier.creature_types], blocks: zone.barrier.blocks, ...(zone.barrier.teleport_save_dc ? { teleport_dc: evaluate(zone.barrier.teleport_save_dc, refs, SANS_DE, "roll").value } : {}) } } : {}),
    ...(zone.protects_outside ? { protects_outside: true as const } : {}),
    ...(zone.wall ? { wall: { ...zone.wall, angle: normaliserAngle(angle) } } : {}),
    ...(zone.drift ? { drift: { ...zone.drift } } : {}),
    ...(zone.aimed ? { aimed: true as const } : {}),
    ...(zone.wind ? { wind: { ...zone.wind } } : {}),
    ...(zone.needs_support ? { needs_support: true as const } : {}),
    ...(zone.camouflaged ? { camouflaged: { dc: evaluate(zone.camouflaged.dc, refs, SANS_DE, "roll").value, skills: [...zone.camouflaged.skills] } } : {}),
    ...(zone.flammable ? { flammable: { cell_m: zone.flammable.cell_m, damage: { amount: zone.flammable.damage.amount, damage_type: zone.flammable.damage.damage_type } } } : {}),
  };
}

/**
 * V4-181 — où va une zone qui dérive (Brume mortelle) au début du tour de sa
 * source : `metres` plus loin d'elle, en ligne droite depuis sa place.
 * `null` : la source est au centre même (aucune direction n'est « plus loin »).
 */
export function pointDeDerive(centre: Point, source: Point, metres: number): Point | null {
  const dx = centre.x - source.x;
  const dy = centre.y - source.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return null;
  const arrondi = (n: number) => Math.round(n * 100) / 100;
  return { x: arrondi(centre.x + (dx / d) * metres), y: arrondi(centre.y + (dy / d) * metres) };
}

/** Un angle ramené entre −180 et 180 degrés. */
export function normaliserAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const a = ((((deg + 180) % 360) + 360) % 360) - 180;
  return Math.round(a * 100) / 100;
}

/**
 * V4-167 — ce que les zones posées donnent à une créature là où elle se tient
 * (Sanctuaire de dame Nature : Abri partiel, Résistance), une entrée par zone
 * qui la touche. Lu comme une aura reçue : recalculé à chaque jet, jamais
 * stocké (règle 16). Sans position, rien.
 */
export function modificateursDesZones(
  zones: readonly ZonePosee[],
  creature: CreatureEnZone & { pos: Point | null },
  campDe: (id: string) => string | null,
): { key: string; label: string; modifiers: ModificateurDeZone[] }[] {
  if (!creature.pos) return [];
  const pos = creature.pos;
  const recus = zones
    .filter((z) => (z.zone.modifiers ?? []).length > 0 && dansLaZone(z, pos) && toucheParLaZone(z, creature, campDe))
    .map((z) => ({ key: `zone:${z.instanceId}`, label: z.label, modifiers: z.zone.modifiers ?? [] }));
  // V4-195 (Invocation d'animaux) : le lanceur seul, à portée du centre de sa zone (la meute), quel que soit son camp.
  const duLanceur = zones.flatMap((z) => {
    const s = z.zone.source_modifiers;
    if (!s || z.source !== creature.id || Math.hypot(pos.x - z.centre.x, pos.y - z.centre.y) > s.within_m + 1e-9) return [];
    return [{ key: `zone:${z.instanceId}:lanceur`, label: z.label, modifiers: s.modifiers }];
  });
  return [...recus, ...duLanceur];
}

/**
 * V4-193 (Cercle magique) — les briques d'état que les zones posées donnent à une créature là où elle se tient : les
 * jets subis (le Désavantage des attaques d'un Fiélon contre elle) et l'immunité d'état selon la source. Lues comme
 * celles d'un effet qu'elle porterait (`profilDEtats`), recalculées à chaque jet. Sans position, rien.
 */
export function briquesDesZones(
  zones: readonly ZonePosee[],
  creature: CreatureEnZone & { pos: Point | null },
  campDe: (id: string) => string | null,
): BriquesDEffet[] {
  if (!creature.pos) return [];
  const pos = creature.pos;
  return zones
    // V4-193 (Cercle magique inversé) : la protection vaut hors de la zone.
    .filter((z) => (z.zone.rolls || z.zone.condition_immunity_vs) && dansLaZone(z, pos) !== (z.zone.protects_outside === true) && toucheParLaZone(z, creature, campDe))
    .map((z) => ({
      sourceId: z.source,
      ...(z.zone.rolls ? { rolls: z.zone.rolls } : {}),
      ...(z.zone.condition_immunity_vs ? { immuniteContre: z.zone.condition_immunity_vs } : {}),
    }));
}

export function figerPeriodiques(list: readonly PeriodicBrick[], refs: Readonly<Record<string, number>>): PeriodiqueFige[] {
  return list.map((p) => ({ when: p.when, kind: p.kind, amount: substituteRefs(p.amount, refs), ...(p.damage_type ? { damage_type: p.damage_type } : {}), ...(p.unless_damaged_by ? { unless_damaged_by: [...p.unless_damaged_by] } : {}) }));
}

// --- où sont les zones ---

/** Ce qu'il faut d'un effet posé pour en tirer sa zone (structurel : `ActiveDurableEffect` convient). */
export interface EffetAZone {
  instanceId: string;
  label: string;
  source: string;
  bearer: string;
  zone?: ZoneFigee;
  /** La clé de la règle qui l'a posé : celle de son objet de sort. */
  ruleKey?: string;
}

export interface ZonePosee {
  instanceId: string;
  label: string;
  /** Le lanceur : son camp décide des adversaires et des alliés. */
  source: string;
  /** Le porteur de l'effet (pour une zone qui suit, le centre). */
  bearer: string;
  centre: Point;
  zone: ZoneFigee;
  ruleKey?: string;
  /** V4-179 : les pans brisés d'un mur (leur rang le long du tracé) : le pas et la vue y passent. */
  breches?: number[];
  /** V4-181 : les couches tombées d'un mur en couches (Mur prismatique) : leurs coups et ce qu'elles arrêtaient cessent. */
  couchesTombees?: string[];
  /** V4-181 : pour un gaz, les murs qui le tiennent à distance (Mur de vent) : là où ils se dressent, il n'est plus. */
  chasseePar?: ZonePosee[];
  /** V4-195 (Toile d'araignée) : les cases brûlées ou en feu, lues sur l'objet du sort (`casesBrulees`). */
  brulees?: CaseBrulee[];
}

/**
 * Les zones posées sur le plan. `centreDe` dit où est chaque zone : la place
 * du porteur (`bearer`) ou celle de l'objet du sort (`spell_object`) ; `null`
 * quand ce jeton n'est pas posé, et la zone n'est alors nulle part.
 */
export function zonesPosees(
  effects: readonly EffetAZone[],
  centreDe: (e: EffetAZone & { zone: ZoneFigee }) => Point | null,
  /** V4-179 : les pans brisés d'un mur, lus sur son objet de sort (`brechesDuMur`). */
  brechesDe?: (e: EffetAZone & { zone: ZoneFigee }) => number[],
  /** V4-181 : les couches tombées d'un mur en couches, lues sur son objet de sort (`couchesTombees`). */
  couchesDe?: (e: EffetAZone & { zone: ZoneFigee }) => string[],
  /** V4-195 : les cases brûlées d'une zone qui brûle, lues sur son objet de sort (`casesBrulees`). */
  bruleesDe?: (e: EffetAZone & { zone: ZoneFigee }) => CaseBrulee[],
): ZonePosee[] {
  const out: ZonePosee[] = [];
  for (const e of effects) {
    if (!e.zone) continue;
    const avecZone = { ...e, zone: e.zone };
    const centre = centreDe(avecZone);
    if (!centre) continue;
    const breches = e.zone.wall?.panels && brechesDe ? brechesDe(avecZone) : [];
    const couchesTombees = e.zone.wall?.layers && couchesDe ? couchesDe(avecZone) : [];
    const brulees = e.zone.flammable && bruleesDe ? bruleesDe(avecZone) : [];
    out.push({
      instanceId: e.instanceId,
      label: e.label,
      source: e.source,
      bearer: e.bearer,
      centre,
      zone: e.zone,
      ...(e.ruleKey ? { ruleKey: e.ruleKey } : {}),
      ...(breches.length > 0 ? { breches } : {}),
      ...(couchesTombees.length > 0 ? { couchesTombees } : {}),
      ...(brulees.length > 0 ? { brulees } : {}),
    });
  }
  // V4-181 : un gaz (Nappe de brouillard, Nuage nauséabond) n'est pas là où souffle un Mur de vent.
  const vents = out.filter((z) => z.zone.wall?.repels_gas === true);
  if (vents.length === 0) return out;
  return out.map((z) => (z.zone.scene?.gas ? { ...z, chasseePar: vents } : z));
}

const forme = (z: ZoneFigee): AreaSpec => ({ shape: z.area.shape, size: z.area.size, ...(z.area.width !== undefined ? { width: z.area.width } : {}) });

/** Le point est-il dans la zone ? Une zone qui dure est ronde ou carrée : la direction n'y entre pas. V4-143 : dans un mur, dans son épaisseur. */
/** V4-195 — le rayon d'une zone ronde ou carrée, pour savoir si deux zones se chevauchent ; `null` : une ligne ou un mur. */
function rayonDeLaZone(z: ZonePosee): number | null {
  if (z.zone.wall || z.zone.aimed) return null;
  const { shape, size } = z.zone.area;
  if (shape === "sphere" || shape === "cylinder" || shape === "emanation") return size;
  if (shape === "cube") return (size / 2) * Math.SQRT2;
  return null;
}

/**
 * V4-195 (Lumière du jour, Ténèbres) — les zones que `nouvelle` dissipe en se posant : celles qu'elle chevauche
 * (deux disques qui se touchent), qui font ce qu'elle dissipe, et dont le sort a été lancé au niveau qu'elle
 * permet ou moins (un niveau inconnu compte comme 0). Jamais elle-même.
 */
export function zonesDissipees(nouvelle: ZonePosee, zones: readonly ZonePosee[]): ZonePosee[] {
  const d = nouvelle.zone.dispels;
  const r1 = rayonDeLaZone(nouvelle);
  if (!d || r1 === null) return [];
  return zonesDissipeesDansLeRayon({ centre: nouvelle.centre, rayon: r1, ...d }, zones.filter((z) => z.instanceId !== nouvelle.instanceId));
}

/**
 * V4-197 (Radiance de l'aube : « toutes les Ténèbres magiques de cette zone sont dissipées ») — les zones qui font
 * `what`, lancées au niveau `max_level` ou moins (absent : tout niveau), et qui chevauchent le disque donné.
 */
export function zonesDissipeesDansLeRayon(
  d: { centre: Point; rayon: number; what: "magical_darkness" | "magical_light"; max_level?: number },
  zones: readonly ZonePosee[],
): ZonePosee[] {
  return zones.filter((z) => {
    const fait = d.what === "magical_darkness" ? z.zone.scene?.darkness === "magical" : z.zone.scene?.light !== undefined;
    if (!fait || (d.max_level !== undefined && (z.zone.level ?? 0) > d.max_level)) return false;
    const r2 = rayonDeLaZone(z);
    return r2 !== null && Math.hypot(z.centre.x - d.centre.x, z.centre.y - d.centre.y) < d.rayon + r2;
  });
}

/** V4-195 — les sorts de lumière qui se portent sur une créature (l'objet qu'elle tient), avec leur niveau. */
export const NIVEAU_DES_LUMIERES_PORTEES: Readonly<Record<string, number>> = { light: 0, "continual-flame": 2 };

/**
 * V4-195 (Ténèbres) — la lumière d'un sort portée par une créature (Lumière, Flamme éternelle) que la zone nouvelle
 * chevauche : son éclat (Lumière vive puis faible, en rond autour du porteur) touche la sphère. Une lumière couverte
 * (sans éclat) n'éclaire rien et reste. Rend les effets dissipés.
 */
export function lumieresPorteesDissipees<E extends { instanceId: string; label: string; bearer: string; ruleKey?: string | null; modifiers: readonly { target: string; value?: unknown }[] }>(
  nouvelle: ZonePosee,
  porteurs: readonly { cle: string; pos: Point | null }[],
  effets: readonly E[],
): E[] {
  const d = nouvelle.zone.dispels;
  const r1 = rayonDeLaZone(nouvelle);
  if (d?.what !== "magical_light" || r1 === null) return [];
  return effets.filter((e) => {
    const niveau = e.ruleKey ? NIVEAU_DES_LUMIERES_PORTEES[e.ruleKey] : undefined;
    if (niveau === undefined || (d.max_level !== undefined && niveau > d.max_level)) return false;
    const eclat = e.modifiers.reduce((n, m) => (m.target === "light.bright" || m.target === "light.dim") && typeof m.value === "number" ? n + Math.max(0, m.value) : n, 0);
    const pos = porteurs.find((p) => p.cle === e.bearer)?.pos;
    return eclat > 0 && pos !== undefined && pos !== null && Math.hypot(pos.x - nouvelle.centre.x, pos.y - nouvelle.centre.y) < r1 + eclat;
  });
}

/** V4-195 — le quadrillage d'une zone qui brûle par cases (un cube), ou `null`. */
export function quadrillageDe(z: Pick<ZonePosee, "centre" | "zone">): Quadrillage | null {
  const f = z.zone.flammable;
  return f && z.zone.area.shape === "cube" ? { centre: z.centre, size: z.zone.area.size, cell: f.cell_m } : null;
}

export function dansLaZone(z: ZonePosee, p: Point): boolean {
  if (z.zone.wall) return dansLeMur(z, p);
  // V4-195 (Toile d'araignée) : une case brûlée n'est plus de la toile.
  const q = quadrillageDe(z);
  if (q && z.brulees && caseBruleeAuPoint(q, z.brulees, p)) return false;
  // V4-181 : le vent fort d'un Mur de vent tient le gaz à distance là où il se dresse.
  if (z.chasseePar?.some((w) => dansLeMur(w, p))) return false;
  if (z.zone.aimed) {
    const bout = boutDeLaLigne(z);
    return bout !== null && inArea(forme(z.zone), z.centre, bout, p);
  }
  return inArea(forme(z.zone), z.centre, z.centre, p);
}

// --- la ligne dirigée (V4-187 : Bourrasque) ---

/** La direction d'une ligne dirigée (vecteur unitaire), `null` tant qu'elle n'est pas dirigée. */
export function directionDeLaLigne(z: { zone: ZoneFigee }): Point | null {
  if (!z.zone.aimed || z.zone.aim === undefined) return null;
  const a = (z.zone.aim * Math.PI) / 180;
  return { x: Math.cos(a), y: Math.sin(a) };
}

/** Le bout de la ligne, à sa longueur depuis son porteur ; `null` tant qu'elle n'est pas dirigée. */
export function boutDeLaLigne(z: ZonePosee): Point | null {
  const u = directionDeLaLigne(z);
  return u ? { x: z.centre.x + u.x * z.zone.area.size, y: z.centre.y + u.y * z.zone.area.size } : null;
}

/** L'angle (degrés) d'une ligne dirigée du porteur vers le point touché ; `null` si l'on touche le porteur même. */
export function angleVers(depuis: Point, vers: Point): number | null {
  const dx = vers.x - depuis.x;
  const dy = vers.y - depuis.y;
  if (Math.hypot(dx, dy) < 1e-6) return null;
  return normaliserAngle((Math.atan2(dy, dx) * 180) / Math.PI);
}

/** Où une créature repoussée le long d'une ligne dirigée arrive : `metres` plus loin dans sa direction. */
export function repousseeLeLongDeLaLigne(z: { zone: ZoneFigee }, p: Point, metres: number): Point | null {
  const u = directionDeLaLigne(z);
  if (!u) return null;
  const arrondi = (n: number) => Math.round(n * 100) / 100;
  return { x: arrondi(p.x + u.x * metres), y: arrondi(p.y + u.y * metres) };
}

/**
 * V4-247 (Présence royale de Yolane) — où une créature repoussée par une zone arrive : le long de la ligne pour une
 * ligne dirigée ; sinon, droit loin du centre de la zone (une émanation : loin de son porteur). Au centre même, nulle part.
 */
export function repousseeParLaZone(z: Pick<ZonePosee, "zone" | "centre">, p: Point, metres: number): Point | null {
  if (z.zone.aimed) return repousseeLeLongDeLaLigne(z, p, metres);
  const dx = p.x - z.centre.x;
  const dy = p.y - z.centre.y;
  const n = Math.hypot(dx, dy);
  if (n < 1e-6) return null;
  const arrondi = (v: number) => Math.round(v * 100) / 100;
  return { x: arrondi(p.x + (dx / n) * metres), y: arrondi(p.y + (dy / n) * metres) };
}

/**
 * Les gaz que touche une ligne de vent qui les disperse (Bourrasque) : la
 * ligne et le gaz ont un point commun (échantillonné tous les demi-mètres,
 * sur l'axe et sur les deux bords de la ligne).
 */
export function gazDisperses(zones: readonly ZonePosee[], vent: ZonePosee): ZonePosee[] {
  const u = directionDeLaLigne(vent);
  if (!u || !vent.zone.wind?.disperses_gas) return [];
  const demi = (vent.zone.area.width ?? 3) / 2 - 0.01;
  const n = { x: -u.y, y: u.x };
  const points: Point[] = [];
  for (let t = 0.5; t <= vent.zone.area.size + 1e-9; t += 0.5) {
    for (const k of [-demi, 0, demi]) points.push({ x: vent.centre.x + u.x * t + n.x * k, y: vent.centre.y + u.y * t + n.y * k });
  }
  return zones.filter((g) => g.instanceId !== vent.instanceId && g.zone.scene?.gas && points.some((q) => inArea(forme(g.zone), g.centre, g.centre, q)));
}

/**
 * V4-187 — les flammes nues qu'un vent souffle (Bourrasque : « elle éteint les
 * bougies, torches et autres flammes nues dans la zone ») : les meubles du plan
 * dont la lumière est une flamme nue et dont le centre est dans la ligne.
 */
export function flammesSoufflees<F extends { id: string; x: number; y: number; w: number; d: number; light?: { open?: boolean } }>(meubles: readonly F[], vent: ZonePosee): F[] {
  if (!vent.zone.wind || !directionDeLaLigne(vent)) return [];
  return meubles.filter((f) => f.light?.open === true && dansLaZone(vent, { x: f.x + f.w / 2, y: f.y + f.d / 2 }));
}

// --- les murs (V4-143) ---

/**
 * Un jeton est un point au centre de sa case : une créature est « dans » un
 * mur quand le tracé passe à moins d'une demi-case de son centre (sa case est
 * traversée), ou dans l'épaisseur du mur s'il est plus épais.
 */
const DEMI_CASE = 0.75;
/** Une ligne qui frôle le bout d'un mur sans le croiser ne le traverse pas. */
const FROLE = 0.05;
const EPS_MUR = 1e-6;

const estUnMur = (z: ZonePosee): z is ZonePosee & { zone: ZoneFigee & { wall: MurFige } } => z.zone.wall !== undefined;
const enAnneau = (z: ZonePosee) => z.zone.area.shape !== "line";
const demiBande = (z: ZonePosee) => Math.max((z.zone.area.width ?? 0.3) / 2, DEMI_CASE);
/** La longueur (ligne) ou le rayon (anneau) du mur tel qu'il est posé. */
export const tailleDuMur = (z: { zone: ZoneFigee }) => Math.min(z.zone.wall?.size ?? z.zone.area.size, z.zone.area.size);

/** Les deux bouts d'un mur en ligne, de part et d'autre de son centre, selon son angle ; `null` pour un anneau ou une zone qui n'est pas un mur. */
export function boutsDuMur(z: ZonePosee): [Point, Point] | null {
  if (!estUnMur(z) || enAnneau(z)) return null;
  const r = (z.zone.wall.angle * Math.PI) / 180;
  const h = tailleDuMur(z) / 2;
  const ux = Math.cos(r);
  const uy = Math.sin(r);
  return [
    { x: z.centre.x - ux * h, y: z.centre.y - uy * h },
    { x: z.centre.x + ux * h, y: z.centre.y + uy * h },
  ];
}

/**
 * V4-181 — les tronçons d'un mur en ligne : ceux de son tracé à coudes (Mur de vent), ou ses deux bouts ;
 * `null` pour un anneau.
 */
export function tronconsDuMur(z: ZonePosee): [Point, Point][] | null {
  if (!estUnMur(z) || enAnneau(z)) return null;
  const trace = z.zone.wall.trace;
  if (!trace) return [boutsDuMur(z)!];
  const pts = trace.map((p) => ({ x: z.centre.x + p.x, y: z.centre.y + p.y }));
  return pts.slice(1).map((q, i) => [pts[i]!, q]);
}

/** V4-181 — la distance d'un point au tracé d'un mur en ligne (le tronçon le plus proche). */
function distanceAuTrace(z: ZonePosee, p: Point): number {
  return Math.min(...tronconsDuMur(z)!.map(([a, b]) => distanceAuSegment(p, a, b)));
}

/** V4-181 — le tronçon le plus proche d'un point (pour son côté). */
function tronconProche(z: ZonePosee, p: Point): [Point, Point] {
  const t = tronconsDuMur(z)!;
  return t.reduce((m, s) => (distanceAuSegment(p, ...s) < distanceAuSegment(p, ...m) ? s : m), t[0]!);
}

function distanceAuSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Le côté d'un point par rapport au tracé a→b, tel qu'on le voit sur le plan (y vers le bas) : positif à droite. */
function cote(p: Point, a: Point, b: Point): number {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

/** Les segments [a, b] et [c, d] se coupent-ils (bouts compris) ? */
function seCoupent(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cote(c, a, b);
  const d2 = cote(d, a, b);
  const d3 = cote(a, c, d);
  const d4 = cote(b, c, d);
  if (((d1 > EPS_MUR && d2 < -EPS_MUR) || (d1 < -EPS_MUR && d2 > EPS_MUR)) && ((d3 > EPS_MUR && d4 < -EPS_MUR) || (d3 < -EPS_MUR && d4 > EPS_MUR))) return true;
  return distanceAuSegment(c, a, b) <= FROLE || distanceAuSegment(d, a, b) <= FROLE || distanceAuSegment(a, c, d) <= FROLE || distanceAuSegment(b, c, d) <= FROLE;
}

/** Le segment [p, q] croise-t-il le cercle de centre c et de rayon r ? */
function croiseLeCercle(p: Point, q: Point, c: Point, r: number): boolean {
  const dp = Math.hypot(p.x - c.x, p.y - c.y) - r;
  const dq = Math.hypot(q.x - c.x, q.y - c.y) - r;
  if ((dp <= 0 && dq >= 0) || (dp >= 0 && dq <= 0)) return true;
  // Les deux bouts dehors : la corde passe-t-elle dans le cercle ?
  return dp > 0 && dq > 0 && distanceAuSegment(c, p, q) < r;
}

/** Le point est-il dans l'épaisseur du mur (sa case traversée par le tracé) ? V4-179 : pas dans une brèche. */
export function dansLeMur(z: ZonePosee, p: Point): boolean {
  if (!estUnMur(z)) return false;
  const bande = demiBande(z) - EPS_MUR;
  const dedans = enAnneau(z) ? Math.abs(Math.hypot(p.x - z.centre.x, p.y - z.centre.y) - tailleDuMur(z)) < bande : distanceAuTrace(z, p) < bande;
  return dedans && !dansUneBreche(z, p);
}

// --- V4-179 (esquisse A) : les pans d'un mur qu'on brise ---

/** Le nombre de pans d'un mur qu'on brise, le long de son tracé posé (0 : un mur sans pans). */
export function nombreDePans(z: { zone: ZoneFigee }): number {
  const pans = z.zone.wall?.panels;
  if (!pans) return 0;
  const long = z.zone.area.shape === "line" ? tailleDuMur(z) : 2 * Math.PI * tailleDuMur(z);
  return Math.max(1, Math.ceil(long / pans.length - 1e-6));
}

/** Le rang du pan le plus proche d'un point (sa projection sur le tracé) ; `null` sans pans. */
export function panDuPoint(z: ZonePosee, p: Point): number | null {
  const n = nombreDePans(z);
  if (n === 0) return null;
  const long = z.zone.wall!.panels!.length;
  let abscisse: number;
  if (enAnneau(z)) {
    const angle = Math.atan2(p.y - z.centre.y, p.x - z.centre.x);
    abscisse = (angle < 0 ? angle + 2 * Math.PI : angle) * tailleDuMur(z);
  } else {
    const [a, b] = boutsDuMur(z)!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    abscisse = t * Math.sqrt(l2);
  }
  return Math.min(n - 1, Math.max(0, Math.floor(abscisse / long)));
}

/** Le milieu d'un pan sur le tracé (pour le dessiner et viser). */
export function milieuDuPan(z: ZonePosee, rang: number): Point {
  const long = z.zone.wall?.panels?.length ?? tailleDuMur(z);
  if (enAnneau(z)) {
    const r = tailleDuMur(z);
    const milieu = (rang * long + Math.min((rang + 1) * long, 2 * Math.PI * r)) / 2;
    const angle = r === 0 ? 0 : milieu / r;
    return { x: z.centre.x + r * Math.cos(angle), y: z.centre.y + r * Math.sin(angle) };
  }
  const [a, b] = boutsDuMur(z)!;
  const total = tailleDuMur(z);
  const t = total === 0 ? 0 : (rang * long + Math.min((rang + 1) * long, total)) / 2 / total;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** V4-179 : le pan debout le plus proche d'un point (celui que le personnage solo frappe) ; `null` sans pans ou tous brisés. */
export function panDeboutLePlusProche(z: ZonePosee, p: Point): number | null {
  let meilleur: { rang: number; d: number } | null = null;
  for (let rang = 0; rang < nombreDePans(z); rang++) {
    if (z.breches?.includes(rang)) continue;
    const m = milieuDuPan(z, rang);
    const d = Math.hypot(m.x - p.x, m.y - p.y);
    if (!meilleur || d < meilleur.d) meilleur = { rang, d };
  }
  return meilleur?.rang ?? null;
}

const dansUneBreche = (z: ZonePosee, p: Point): boolean => {
  if (!z.breches || z.breches.length === 0) return false;
  const rang = panDuPoint(z, p);
  return rang !== null && z.breches.includes(rang);
};

/** La marque d'un pan abîmé, sur la ligne de l'objet du sort du mur : `pan:<rang>:<dégâts subis>`. */
export const MARQUE_DE_PAN = "pan:";

/** Les dégâts subis par chaque pan, lus sur les marques de l'objet du sort. */
export function degatsDesPans(conditions: readonly string[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const c of conditions) {
    if (!c.startsWith(MARQUE_DE_PAN)) continue;
    const [rang, degats] = c.slice(MARQUE_DE_PAN.length).split(":").map(Number);
    if (Number.isInteger(rang) && Number.isFinite(degats)) out.set(rang!, degats!);
  }
  return out;
}

/** Les pans brisés (dégâts subis au moins égaux à leurs PV). */
export function brechesDuMur(zone: ZoneFigee, conditions: readonly string[]): number[] {
  const hp = zone.wall?.panels?.hp;
  if (!hp) return [];
  return [...degatsDesPans(conditions)].filter(([, d]) => d >= hp).map(([r]) => r).sort((a, b) => a - b);
}

/** Les dégâts qu'un pan subit vraiment : immunité 0, résistance la moitié (arrondie en dessous), vulnérabilité le double. */
export function degatsSurLePan(pans: NonNullable<ZoneWall["panels"]>, type: string | undefined, montant: number): number {
  if (!type) return montant;
  if (pans.immune?.includes(type)) return 0;
  let m = montant;
  if (pans.resist?.includes(type)) m = Math.floor(m / 2);
  if (pans.vulnerable?.includes(type)) m *= 2;
  return m;
}

/**
 * Frapper un pan : ses dégâts s'ajoutent à sa marque. Rend les marques
 * nouvelles de l'objet du sort, les PV qui restent au pan et s'il cède.
 * `ouvrir` : le pan cède d'un coup (Désintégration).
 */
export function frapperUnPan(
  zone: ZoneFigee,
  conditions: readonly string[],
  rang: number,
  coup: { degats: { type?: string; montant: number }[] } | { ouvrir: true },
): { conditions: string[]; subis: number; restants: number; cede: boolean } {
  const pans = zone.wall?.panels;
  if (!pans) throw new Error("un mur sans pans ne se brise pas");
  const avant = degatsDesPans(conditions).get(rang) ?? 0;
  const subis = "ouvrir" in coup ? Math.max(0, pans.hp - avant) : coup.degats.reduce((s, d) => s + degatsSurLePan(pans, d.type, d.montant), 0);
  const apres = Math.min(pans.hp, avant + subis);
  const autres = conditions.filter((c) => !c.startsWith(`${MARQUE_DE_PAN}${rang}:`));
  return { conditions: apres > 0 ? [...autres, `${MARQUE_DE_PAN}${rang}:${apres}`] : autres, subis: apres - avant, restants: pans.hp - apres, cede: apres >= pans.hp };
}

/**
 * Le point est-il près du côté actif du mur (Mur de feu : à `side_reach`
 * mètres ou moins de ce côté), hors du mur lui-même ? Sans côté actif, non.
 */
export function presDuCoteActif(z: ZonePosee, p: Point): boolean {
  if (!estUnMur(z) || !z.zone.wall.active_side || dansLeMur(z, p)) return false;
  const portee = (z.zone.wall.side_reach ?? 0) + EPS_MUR;
  const cote0 = z.zone.wall.active_side;
  if (enAnneau(z)) {
    const d = Math.hypot(p.x - z.centre.x, p.y - z.centre.y) - tailleDuMur(z);
    return cote0 === "inside" ? d < 0 && -d <= portee : cote0 === "outside" ? d > 0 && d <= portee : false;
  }
  const [a, b] = tronconProche(z, p);
  if (distanceAuSegment(p, a, b) > portee) return false;
  const c = cote(p, a, b);
  return cote0 === "right" ? c > 0 : cote0 === "left" ? c < 0 : false;
}

/** Où frappe un coup : dans le mur (ou la zone), ou près du côté actif d'un mur. */
export function dansLaRegionDuCoup(z: ZonePosee, coup: CoupFige, p: Point): boolean {
  if (coup.where === "breach") return dansUneBrecheDuMur(z, p);
  if (coup.where === "burning") {
    const q = quadrillageDe(z);
    return q !== null && enFeuAuPoint(q, z.brulees ?? [], p);
  }
  if (coup.where === "near") return presDuMur(z, p, coup.reach ?? CASE_PRES);
  return coup.where === "active_side" ? presDuCoteActif(z, p) : dansLaZone(z, p);
}

/** Une case : la portée par défaut d'un coup `near`. */
const CASE_PRES = 1.5;

/**
 * V4-181 — le point est-il à `reach` mètres ou moins du mur, d'un côté ou de l'autre, sans être dedans
 * (l'aveuglement du Mur prismatique, « dans un rayon de 6 m de sa zone ») ?
 */
export function presDuMur(z: ZonePosee, p: Point, reach: number): boolean {
  if (!estUnMur(z) || dansLeMur(z, p)) return false;
  const d = enAnneau(z) ? Math.abs(Math.hypot(p.x - z.centre.x, p.y - z.centre.y) - tailleDuMur(z)) : distanceAuTrace(z, p);
  return d - demiBande(z) <= reach + EPS_MUR;
}

/** V4-181 : le point est-il dans l'épaisseur d'un pan brisé (la nappe d'air glacial qu'il laisse) ? */
export function dansUneBrecheDuMur(z: ZonePosee, p: Point): boolean {
  if (!estUnMur(z) || !z.breches || z.breches.length === 0) return false;
  const bande = demiBande(z) - EPS_MUR;
  const dedans = enAnneau(z) ? Math.abs(Math.hypot(p.x - z.centre.x, p.y - z.centre.y) - tailleDuMur(z)) < bande : distanceAuTrace(z, p) < bande;
  return dedans && dansUneBreche(z, p);
}

/** Le trajet ou la ligne [de, vers] traverse-t-il le tracé du mur ? */
export function traverseLeMur(z: ZonePosee, de: Point, vers: Point): boolean {
  if (!estUnMur(z)) return false;
  const croise = (p: Point, q: Point) => (enAnneau(z) ? croiseLeCercle(p, q, z.centre, tailleDuMur(z)) : tronconsDuMur(z)!.some(([a, b]) => seCoupent(p, q, a, b)));
  if (!croise(de, vers)) return false;
  if (!z.breches || z.breches.length === 0) return true;
  // V4-179 : par une brèche, on passe. Le trajet est découpé : chaque tronçon qui croise le tracé le croise-t-il sur un pan debout ?
  const pts = echantillons(de, vers, 0.1);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1]!;
    const q = pts[i]!;
    if (!croise(p, q)) continue;
    if (!dansUneBreche(z, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })) return true;
  }
  return false;
}

/** L'état que porte une créature sous Forme gazeuse : le Mur de vent l'arrête (V4-181). */
export const MARQUE_FORME_GAZEUSE = "forme_gazeuse";

/**
 * V4-181 — ce qu'on sait de qui fait le pas, pour un mur qui n'arrête que certains (Mur de vent) :
 * vole-t-il ce pas-ci, sa taille, ses états. Absent : seuls les murs qui arrêtent tout le monde comptent.
 */
export interface Passant {
  vole?: boolean;
  taille?: Taille;
  etats?: readonly string[];
  /** V4-193 (Cercle magique) : son type de créature (clé du SRD), pour les barrières par type ; inconnu : aucune ne l'arrête. */
  type?: string | null;
}

/**
 * V4-193 (Cercle magique) — la barrière par type arrête-t-elle ce pas ? `entering` : le trajet part de dehors et
 * entre dans la zone ; `leaving` (cercle inversé) : il part de dedans et en sort. Seulement les types retenus.
 */
export function barriereQuiArrete(z: ZonePosee, avant: Point, apres: Point, passant?: Passant): boolean {
  const b = z.zone.barrier;
  if (!b || !passant?.type || !b.creature_types.includes(passant.type)) return false;
  const dedans = dansLaZone(z, avant);
  if (b.blocks === "entering") return !dedans && echantillons(avant, apres).some((pt) => dansLaZone(z, pt));
  return dedans && echantillons(avant, apres).some((pt) => !dansLaZone(z, pt));
}

/** Ce mur arrête-t-il ce passant ? Tout le monde (`blocks_movement`), ou ceux que `bars` nomme. */
export function arreteLePassant(mur: ZoneWall, passant?: Passant): boolean {
  if (mur.blocks_movement) return true;
  const b = mur.bars;
  if (!b || !passant) return false;
  if (b.flying_up_to && passant.vole === true && passant.taille && TAILLES.indexOf(passant.taille) <= TAILLES.indexOf(b.flying_up_to)) return true;
  return (b.conditions ?? []).some((c) => passant.etats?.includes(c) === true);
}

/**
 * Le mur qui bloque un pas (Mur de force, Mur de pierre : rien ne le
 * traverse) : le trajet le croise, ou finit dans son épaisseur. Une créature
 * déjà prise dans le mur (posé sur elle) peut en sortir. Avec `passant`, aussi
 * le mur qui n'arrête que lui (Mur de vent : petit volant, forme gazeuse). `null` : le pas passe.
 */
/**
 * V4-193 (Cercle magique) — les barrières par type qu'une téléportation de `de` à `vers` franchit (seuls les deux
 * bouts comptent : on ne traverse rien) : chacune demande une sauvegarde de Charisme contre son DD figé.
 */
export function barrieresALaTeleportation(zones: readonly ZonePosee[], de: Point, vers: Point, type: string | null): { zone: ZonePosee; dc: number }[] {
  if (!type) return [];
  return zones.flatMap((z) => {
    const b = z.zone.barrier;
    if (!b || b.teleport_dc === undefined || !b.creature_types.includes(type)) return [];
    const avant = dansLaZone(z, de);
    const apres = dansLaZone(z, vers);
    const franchit = b.blocks === "entering" ? !avant && apres : avant && !apres;
    return franchit ? [{ zone: z, dc: b.teleport_dc }] : [];
  });
}

export function murQuiBloqueLePas(zones: readonly ZonePosee[], avant: Point, apres: Point, passant?: Passant): ZonePosee | null {
  for (const z of zones) {
    if (barriereQuiArrete(z, avant, apres, passant)) return z;
    if (!estUnMur(z) || !arreteLePassant(z.zone.wall, passant) || dansLeMur(z, avant)) continue;
    if (traverseLeMur(z, avant, apres) || dansLeMur(z, apres)) return z;
  }
  return null;
}

/**
 * V4-179 — l'abri que les murs donnent sur la ligne de l'attaquant à la cible :
 * total derrière un mur qui bloque le passage (`bonus` `null`), sinon le plus
 * fort de ceux qui en donnent (Barrière de lames : supérieur, +5). `null` : aucun.
 */
export function abriDesMurs(zones: readonly ZonePosee[], de: Point, vers: Point, opts: { sort?: boolean; attaque?: boolean } = {}): { label: string; bonus: number | null } | null {
  const total = murEntre(zones, de, vers) ?? (opts.sort ? murQuiArreteLesSorts(zones, de, vers, opts.attaque === true) : null);
  if (total) return { label: total.label, bonus: null };
  let meilleur: { label: string; bonus: number } | null = null;
  for (const z of zones) {
    if (!estUnMur(z) || !z.zone.wall.cover || !traverseLeMur(z, de, vers)) continue;
    const bonus = z.zone.wall.cover === "three_quarters" ? 5 : 2;
    if (!meilleur || bonus > meilleur.bonus) meilleur = { label: z.label, bonus };
  }
  return meilleur;
}

/**
 * V4-181 (Mur de vent) — un tir ordinaire, qu'un vent fort dévie : une arme à munitions,
 * ou une attaque dont le nom ou le texte parle d’arc, d’arbalète, de flèche ou de carreau
 * (pas « bolt » seul : Fire Bolt est un sort).
 * Un rocher lancé, un engin de siège, un sort ne sont pas concernés.
 */
export function estUnProjectile(p: { proprietes?: readonly string[]; texte?: string }): boolean {
  if (p.proprietes?.includes("ammunition")) return true;
  return p.texte !== undefined && /\b(arc|arbal[eè]te|fl[eè]ches?|carreaux?|(?:long|short|cross)?bows?|arrows?)\b/i.test(p.texte);
}

/**
 * V4-181 : le mur qui arrête un tir sur la ligne du tireur à la cible. Sans couches (Mur de vent) : un
 * projectile ordinaire (flèche, carreau non magiques). En couches (Mur prismatique) : une attaque à distance
 * non magique tant que la rouge tient, une magique tant que l'orange tient.
 */
export function murQuiDevie(zones: readonly ZonePosee[], de: Point, vers: Point, tir: { projectile: boolean; magique: boolean } = { projectile: true, magique: false }): ZonePosee | null {
  const arrete = (z: ZonePosee & { zone: ZoneFigee & { wall: MurFige } }): boolean => {
    if (z.zone.wall.layers) return tir.magique ? arreteEncore(z, "magic_ranged") : arreteEncore(z, "projectiles");
    return z.zone.wall.blocks_projectiles === true && tir.projectile && !tir.magique;
  };
  return zones.find((z) => estUnMur(z) && arrete(z) && traverseLeMur(z, de, vers)) ?? null;
}

/**
 * V4-181 — la lumière que les zones donnent en un point (Mur prismatique : 30 m de lumière vive depuis son
 * tracé, puis 30 m de faible) : la plus vive, ou `null` si aucune n'y éclaire.
 */
export function lumiereDesZones(zones: readonly ZonePosee[], p: Point): "bright" | "dim" | null {
  let out: "bright" | "dim" | null = null;
  for (const z of zones) {
    const l = z.zone.scene?.light;
    if (!l) continue;
    const d = estUnMur(z)
      ? enAnneau(z)
        ? Math.abs(Math.hypot(p.x - z.centre.x, p.y - z.centre.y) - tailleDuMur(z))
        : distanceAuTrace(z, p)
      : Math.hypot(p.x - z.centre.x, p.y - z.centre.y);
    if (d <= l.bright + EPS_MUR) return "bright";
    if (d <= l.bright + l.dim + EPS_MUR) out = "dim";
  }
  return out;
}

/** V4-181 : un mur que les sorts et les attaques magiques à distance ne traversent pas (Mur prismatique), sur la ligne du lanceur à la cible. */
export function murQuiArreteLesSorts(zones: readonly ZonePosee[], de: Point, vers: Point, attaque = false): ZonePosee | null {
  return (
    zones.find((z) => estUnMur(z) && z.zone.wall.blocks_spells === true && (arreteEncore(z, "spells") || (attaque && arreteEncore(z, "magic_ranged"))) && traverseLeMur(z, de, vers)) ?? null
  );
}

/**
 * V4-181 — ce que le mur arrête encore : sans couches, ce que dit sa fiche ; en couches, tant qu'une couche
 * debout porte cet arrêt (la rouge, les projectiles ; l'orange, les attaques magiques ; l'indigo, les sorts).
 */
function arreteEncore(z: ZonePosee, quoi: "projectiles" | "magic_ranged" | "spells"): boolean {
  const couches = z.zone.wall?.layers;
  if (!couches) return true;
  return couches.some((c) => c.blocks === quoi && !(z.couchesTombees ?? []).includes(c.id));
}

/** V4-181 — les coups du mur que ses couches debout portent encore (un coup sans couche frappe toujours). */
export function coupsActifs(z: ZonePosee): CoupFige[] {
  const tombees = z.couchesTombees ?? [];
  const coups = (z.zone.hits ?? []).filter((h) => !h.layer || !tombees.includes(h.layer));
  // V4-195 (Toile d'araignée) : tant qu'une case brûle, le feu frappe qui y commence son tour (sans sauvegarde).
  const f = z.zone.flammable;
  if (f && (z.brulees ?? []).some((b) => b.exposant !== null)) coups.push({ when: ["turn_start"], damage: { amount: f.damage.amount, damage_type: f.damage.damage_type }, where: "burning" });
  return coups;
}

export const MARQUE_DE_COUCHE = "couche:";

/** V4-181 — les dégâts subis par chaque couche (`couche:<id>:<dégâts>`), ou `x` pour une couche tombée d'un coup (un sort). */
export function degatsDesCouches(conditions: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of conditions) {
    if (!c.startsWith(MARQUE_DE_COUCHE)) continue;
    const [id, d] = c.slice(MARQUE_DE_COUCHE.length).split(":");
    if (!id) continue;
    out.set(id, d === "x" ? Number.POSITIVE_INFINITY : Number(d));
  }
  return out;
}

/** V4-181 — les couches tombées : assez de dégâts de leur type, ou défaites par leur sort. */
export function couchesTombees(wall: Pick<ZoneWall, "layers">, conditions: readonly string[]): string[] {
  const subis = degatsDesCouches(conditions);
  return (wall.layers ?? []).filter((c) => (subis.get(c.id) ?? 0) >= (c.damage?.amount ?? Number.POSITIVE_INFINITY)).map((c) => c.id);
}

/** V4-181 — le rang de la première couche debout (celle qu'on attaque), ou `null` : toutes sont tombées. */
export function coucheDuDessus(wall: Pick<ZoneWall, "layers">, tombees: readonly string[]): number | null {
  const i = (wall.layers ?? []).findIndex((c) => !tombees.includes(c.id));
  return i < 0 ? null : i;
}

/**
 * V4-181 — frapper la couche du dessus : seuls les dégâts de son type comptent (25 de froid pour la rouge) ;
 * `ouvrir`, elle tombe d'un coup (son sort). Rend les marques nouvelles, ce qu'il lui reste et si tout le mur tombe.
 */
export function frapperUneCouche(
  wall: Pick<ZoneWall, "layers">,
  conditions: readonly string[],
  rang: number,
  coup: { degats: { type?: string; montant: number }[] } | { ouvrir: true },
): { conditions: string[]; subis: number; restants: number; cede: boolean; murTombe: boolean } {
  const couche = wall.layers?.[rang];
  if (!couche) throw new Error("couche inconnue");
  const seuil = couche.damage?.amount ?? 0;
  const avant = degatsDesCouches(conditions).get(couche.id) ?? 0;
  const autres = conditions.filter((c) => !c.startsWith(`${MARQUE_DE_COUCHE}${couche.id}:`));
  if ("ouvrir" in coup) {
    const suite = [...autres, `${MARQUE_DE_COUCHE}${couche.id}:x`];
    return { conditions: suite, subis: 0, restants: 0, cede: true, murTombe: couchesTombees(wall, suite).length === (wall.layers ?? []).length };
  }
  const subis = couche.damage ? coup.degats.filter((d) => d.type === couche.damage!.type).reduce((s, d) => s + d.montant, 0) : 0;
  const apres = Math.min(seuil, avant + subis);
  const suite = apres > 0 ? [...autres, `${MARQUE_DE_COUCHE}${couche.id}:${apres}`] : autres;
  const cede = couche.damage !== undefined && apres >= seuil;
  return { conditions: suite, subis: apres - avant, restants: Math.max(0, seuil - apres), cede, murTombe: cede && couchesTombees(wall, suite).length === (wall.layers ?? []).length };
}

/** Un mur qui bloque le passage sur la ligne de l'attaquant à la cible : abri total (rien ne le traverse). */
export function murEntre(zones: readonly ZonePosee[], de: Point, vers: Point): ZonePosee | null {
  return zones.find((z) => estUnMur(z) && z.zone.wall.blocks_movement === true && traverseLeMur(z, de, vers)) ?? null;
}

export interface CreatureEnZone {
  id: string;
  team: string;
  /** V4-181 : ses états (un coup `needs_sight` ne prend pas une créature Aveuglée) ; absents : elle voit. */
  etats?: readonly string[];
}

/** V4-181 — le coup prend-il cette créature ? Un coup qui demande de voir (`needs_sight`) épargne une créature Aveuglée. */
export function prendLaCreature(coup: CoupFige, c: CreatureEnZone): boolean {
  return !coup.needs_sight || !(c.etats ?? []).some((e) => e.toLowerCase().split(":")[0] === "blinded");
}

/**
 * La zone touche-t-elle cette créature ? Le porteur d'une zone qui le suit
 * (le lanceur au centre des Esprits gardiens) et le lanceur d'une zone posée
 * ne sont pris que si `self`. Des créatures désignées au lancement
 * (`spared`) : tout le monde sauf elles. Sinon, `affects` se lit depuis le
 * camp du lanceur ; `campDe` rend `null` pour un inconnu : la zone ne le
 * touche pas.
 */
export function toucheParLaZone(z: ZonePosee, c: CreatureEnZone, campDe: (id: string) => string | null): boolean {
  if (c.id === z.source || c.id === z.bearer) return z.zone.self === true;
  if (z.zone.spared) return !z.zone.spared.includes(c.id);
  if (z.zone.affects === "all") return true;
  const campSource = campDe(z.source);
  if (campSource === null) return false;
  const allie = campSource === c.team;
  return z.zone.affects === "allies" ? allie : !allie;
}

/** V4-132 — le coup peut-il encore frapper ? Non, s'il referme la zone (`springs`) et qu'elle est déjà refermée. */
export function coupArme(z: Pick<ZonePosee, "zone">, coup: CoupFige): boolean {
  // V4-247 (Cordon de flèches) : plus de tir, plus de coup.
  if (z.zone.ammo !== undefined && z.zone.ammo <= 0) return false;
  return !(coup.springs && z.zone.sprung);
}

/** V4-132 — le coup a-t-il refermé la zone ? Un coup `springs` raté (ou sans sauvegarde) la referme. */
export function coupQuiReferme(coup: CoupFige, issue: Pick<IssueDuCoup, "reussie">): boolean {
  return coup.springs === true && !issue.reussie;
}

/** La clé « une fois par tour » d'une zone et d'une créature, pour le compte du tour en cours. */
export function cleDeZone(instanceId: string, creatureId: string): string {
  return `zone:${instanceId}:${creatureId}`;
}

export interface CoupDue {
  zone: ZonePosee;
  coup: CoupFige;
  cle: string;
}

/** Les points d'un trajet, tous les 0,5 m, bornes comprises. */
function echantillons(a: Point, b: Point, pas = 0.5): Point[] {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.ceil(d / pas));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
}

/**
 * Les coups d'entrée : le trajet `avant → apres` entre dans la zone (dehors
 * au départ, dedans en un point du trajet). Une même zone ne frappe une même
 * créature qu'une fois par tour : `dejaFrappe` dit ce qui a déjà servi ce tour.
 */
export function coupsALEntree(p: {
  zones: readonly ZonePosee[];
  creature: CreatureEnZone;
  avant: Point;
  apres: Point;
  campDe: (id: string) => string | null;
  dejaFrappe: (cle: string) => boolean;
}): CoupDue[] {
  const out: CoupDue[] = [];
  const points = echantillons(p.avant, p.apres);
  for (const z of p.zones) {
    // V4-193 : un coup par distance parcourue se compte à part (`coupsAuParcours`).
    const coups = coupsActifs(z).filter((h) => h.when.includes("enter") && h.per_metres === undefined && prendLaCreature(h, p.creature) && coupArme(z, h));
    if (coups.length === 0 || !toucheParLaZone(z, p.creature, p.campDe)) continue;
    // V4-143 : chaque coup a sa région (dans le mur, ou près de son côté actif).
    const entres = coups.filter((coup) => !dansLaRegionDuCoup(z, coup, p.avant) && points.some((pt) => dansLaRegionDuCoup(z, coup, pt)));
    if (entres.length === 0) continue;
    const cle = cleDeZone(z.instanceId, p.creature.id);
    if (p.dejaFrappe(cle)) continue;
    for (const coup of entres) out.push({ zone: z, coup, cle });
  }
  return out;
}

/**
 * V4-193 (Croissance d'épines) — les coups par distance parcourue : le trajet `avant → apres` compte les mètres
 * faits dans la zone (échantillonnés tous les 0,5 m), et chaque tranche entière de `per_metres` frappe une fois ;
 * les dégâts d'une tranche sont lancés à part (2d4 + 2d4 pour 3 m). Ni limite au tour, ni entrée requise.
 */
export function coupsAuParcours(p: {
  zones: readonly ZonePosee[];
  creature: CreatureEnZone;
  avant: Point;
  apres: Point;
  campDe: (id: string) => string | null;
}): CoupDue[] {
  const out: CoupDue[] = [];
  const points = echantillons(p.avant, p.apres);
  for (const z of p.zones) {
    const coups = coupsActifs(z).filter((h) => h.when.includes("enter") && h.per_metres !== undefined && prendLaCreature(h, p.creature));
    if (coups.length === 0 || !toucheParLaZone(z, p.creature, p.campDe)) continue;
    for (const coup of coups) {
      let dedans = 0;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1]!;
        const b = points[i]!;
        if (dansLaRegionDuCoup(z, coup, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })) dedans += Math.hypot(b.x - a.x, b.y - a.y);
      }
      const fois = Math.floor((dedans + 0.01) / coup.per_metres!);
      if (fois <= 0 || !coup.damage) continue;
      const de = coup.damage.amount;
      let amount: FormulaNode = de;
      for (let i = 1; i < fois; i++) amount = { op: "add", args: [amount, de] };
      out.push({ zone: z, coup: { ...coup, damage: { ...coup.damage, amount } }, cle: cleDeZone(z.instanceId, p.creature.id) });
    }
  }
  return out;
}

/**
 * V4-132 (règles 2014) — le coup est-il évité par une créature qui traverse
 * prudemment, à la moitié de sa Vitesse ? (« A creature moving through the area
 * at half speed doesn't need to make the saving throw. ») Seulement les coups
 * qui le disent (`half_speed_safe`) : en 2024, plus d'exception.
 */
export function evitePrudemment(coup: CoupFige, prudent: boolean): boolean {
  return prudent && coup.half_speed_safe === true;
}

/**
 * V4-132 — le premier point du trajet `avant → apres` où la créature entre
 * dans la région du coup : là où elle s'arrête quand le coup la retient
 * (chausse-trappes ratées, piège à mâchoires). `null` : le trajet n'y entre pas.
 */
export function pointDEntree(z: ZonePosee, coup: CoupFige, avant: Point, apres: Point): Point | null {
  if (dansLaRegionDuCoup(z, coup, avant)) return null;
  return echantillons(avant, apres).find((pt) => dansLaRegionDuCoup(z, coup, pt)) ?? null;
}

/**
 * Une zone qui se DÉPLACE sur une créature (les Esprits gardiens qui avancent
 * avec leur lanceur : « l'Émanation pénètre dans l'espace » de la créature) :
 * elle entre dans la zone sans bouger. Mêmes règles que `coupsALEntree`. La
 * pose d'une zone n'est pas une entrée (la Toile prend au début du tour) :
 * sans centre d'avant, rien.
 */
export function coupsDeLaZoneQuiArrive(p: {
  zone: ZonePosee;
  /** Le centre d'avant ; `null` : la zone vient d'être posée, ce qui ne frappe pas. */
  centreAvant: Point | null;
  creatures: readonly (CreatureEnZone & { pos: Point | null })[];
  campDe: (id: string) => string | null;
  dejaFrappe: (cle: string) => boolean;
}): CoupDue[] {
  const coups = coupsActifs(p.zone).filter((h) => h.when.includes("enter") && coupArme(p.zone, h));
  if (coups.length === 0 || !p.centreAvant) return [];
  const avant: ZonePosee = { ...p.zone, centre: p.centreAvant };
  const out: CoupDue[] = [];
  for (const c of p.creatures) {
    if (!c.pos || !toucheParLaZone(p.zone, c, p.campDe)) continue;
    const pos = c.pos;
    const entres = coups.filter((coup) => prendLaCreature(coup, c) && dansLaRegionDuCoup(p.zone, coup, pos) && !dansLaRegionDuCoup(avant, coup, pos));
    if (entres.length === 0) continue;
    const cle = cleDeZone(p.zone.instanceId, c.id);
    if (p.dejaFrappe(cle)) continue;
    for (const coup of entres) out.push({ zone: p.zone, coup, cle });
  }
  return out;
}

/** Les coups du début ou de la fin du tour d'une créature qui est dans la zone. */
export function coupsDuMoment(p: {
  zones: readonly ZonePosee[];
  creature: CreatureEnZone & { pos: Point | null };
  /** V4-258 : `vanish`, l'explosion d'une créature qui tombe ou s'en va. */
  moment: "turn_start" | "turn_end" | "vanish";
  campDe: (id: string) => string | null;
  dejaFrappe: (cle: string) => boolean;
}): CoupDue[] {
  const out: CoupDue[] = [];
  if (!p.creature.pos) return out;
  const pos = p.creature.pos;
  for (const z of p.zones) {
    // V4-143 : la région de chaque coup (dans le mur, ou près de son côté actif).
    const coups = coupsActifs(z).filter((h) => h.when.includes(p.moment) && prendLaCreature(h, p.creature) && coupArme(z, h) && dansLaRegionDuCoup(z, h, pos));
    if (coups.length === 0 || !toucheParLaZone(z, p.creature, p.campDe)) continue;
    // « une fois par tour » vaut aussi pour la fin du tour : celle qui est entrée ce tour n'est pas frappée deux fois.
    const cle = cleDeZone(z.instanceId, p.creature.id);
    if (p.dejaFrappe(cle)) continue;
    for (const coup of coups) out.push({ zone: z, coup, cle });
  }
  return out;
}

/**
 * V4-149 — sans plan (le solo qui se joue par zones : au contact, proche,
 * loin), les zones qui SUIVENT un porteur se lisent à la distance de la
 * créature à ce porteur : chacune est reposée au centre, la créature à cette
 * distance (l'Aura du Nimbe sacré, 3 m : au contact, oui ; proche, à 9 m,
 * seulement avec Aura étendue). Les zones posées sur un objet et les murs ne
 * se lisent pas ainsi. Rend des zones posées, à passer à `coupsDuMoment` ou
 * `enPleinSoleilDansLesZones` avec `pointADistance`.
 */
export function zonesDuPorteurADistance(effects: readonly EffetAZone[], porteur: string): ZonePosee[] {
  return zonesPosees(
    effects.filter((e) => e.bearer === porteur && e.zone?.anchor === "bearer" && e.zone.wall === undefined),
    () => ({ x: 0, y: 0 }),
  );
}
/**
 * V4-149 — sans plan, les zones d'aura (`aura`) des porteurs dans l'aura
 * desquels le MJ a dit une créature (« Dans l'aura de… », V4-146) : reposées
 * au centre, la créature s'y tient en `pointADistance(0)`.
 */
export function zonesDAuraDites(effects: readonly EffetAZone[], porteurs: readonly string[]): ZonePosee[] {
  return porteurs.flatMap((porteur) => zonesDuPorteurADistance(effects, porteur).filter((z) => z.zone.aura === true));
}

/**
 * V4-149 — les zones qui jouent : une zone d'aura (le Nimbe sacré) s'éteint
 * tant que son porteur est Neutralisé, ou porte un état qui l'inclut
 * (Étourdi, Paralysé, Inconscient…), comme l'Aura de protection. Les autres
 * zones ne dépendent pas de leur porteur. `etatsDe` : les états d'un porteur
 * (sa clé) ; inconnus, la zone joue.
 */
export function zonesAllumees<Z extends { bearer: string; zone: Pick<ZoneFigee, "aura"> }>(zones: readonly Z[], etatsDe: (porteur: string) => readonly string[], definitions?: DefinitionsDEtats): Z[] {
  return zones.filter((z) => {
    if (z.zone.aura !== true) return true;
    const etats = etatsDe(z.bearer);
    if (etats.length === 0) return true;
    return !profilDEtats({ conditions: etats.map((key) => ({ key, sourceId: null })), ...(definitions ? { definitions } : {}) }).etats.includes("incapacitated");
  });
}

/** Le point où se tient, pour `zonesDuPorteurADistance`, une créature à `metres` du porteur. */
export const pointADistance = (metres: number): Point => ({ x: metres, y: 0 });

/**
 * Les états qui tombent quand une créature sort d'une zone : ceux des coups
 * `while_inside` (Toile d'araignée : Entravé « tant qu'elle est dans la
 * toile »). Dedans au départ, dehors à l'arrivée. L'appelant ne retire que
 * ceux que la créature porte.
 */
export function etatsQuiTombentEnSortant(p: { zones: readonly ZonePosee[]; avant: Point; apres: Point }): string[] {
  const out = new Set<string>();
  for (const z of p.zones) {
    if (!dansLaZone(z, p.avant) || dansLaZone(z, p.apres)) continue;
    for (const h of z.zone.hits ?? []) if (h.while_inside) for (const c of h.conditions ?? []) out.add(c);
  }
  return [...out];
}

/**
 * Quand la zone prend fin : les états `while_inside` qu'elle tenait sur les
 * créatures qui sont dedans (la Toile disparaît, Entravé tombe). Rend, par
 * créature, les états à retirer ; l'appelant ne retire que ceux portés.
 */
export function etatsQuiTombentALaFin(zone: ZonePosee, creatures: readonly { id: string; pos: Point | null }[]): Map<string, string[]> {
  const etats = [...new Set((zone.zone.hits ?? []).filter((h) => h.while_inside).flatMap((h) => h.conditions ?? []))];
  const out = new Map<string, string[]>();
  if (etats.length === 0) return out;
  for (const c of creatures) if (c.pos && dansLaZone(zone, c.pos)) out.set(c.id, etats);
  return out;
}

/** Une façon de se libérer d'une zone : le test à faire et les états qu'il fait tomber. */
export interface Liberation {
  zoneId: string;
  label: string;
  ability: NonNullable<CoupFige["escape"]>["ability"];
  skill?: string;
  dc: number;
  conditions: string[];
  /** V4-193 : la libération d'un effet qui dure (Frappe piégeuse) ; `zoneId` est alors l'instance de l'effet. */
  effet?: true;
  /** V4-193 : la créature libérée, quand c'est une autre qui tente de la libérer (sa clé de porteur). */
  porteur?: string;
  /** V4-132 : les dégâts d'un test raté (Piège à mâchoires), lancés par le serveur. */
  failDamage?: { amount: FormulaNode; damage_type: string };
  /** V4-195 (Détection des pensées) : réussie, elle met aussi fin aux effets de la source qui portent ces étiquettes. */
  finALaSource?: { source: string; tags: string[] };
}

/**
 * V4-193 (Frappe piégeuse) — les libérations qu'offrent les effets qui durent que porte la créature : une action et
 * un test contre le DD figé ; réussi, l'effet tombe, et ses états avec lui.
 */
export function liberationsDesEffets(
  effets: readonly { instanceId: string; label: string; bearer: string; source?: string | null; conditions: readonly string[]; escape?: { ability: Liberation["ability"]; skill?: string; dc: number; others_within?: number; ends_source_tags?: readonly string[] } }[],
  porteur: string,
  /**
   * Libérer un autre (Frappe piégeuse : « une créature à portée de la cible ») : la distance du libérateur à chaque
   * porteur (`null` : inconnue, sans plan) et son nom. Sans cette option, seulement ses propres prises.
   */
  autres?: { distanceA: (bearer: string) => number | null; nomDe: (bearer: string) => string },
): Liberation[] {
  return effets.flatMap((e) => {
    if (!e.escape) return [];
    const fin = e.escape.ends_source_tags && e.escape.ends_source_tags.length > 0 && e.source ? { finALaSource: { source: e.source, tags: [...e.escape.ends_source_tags] } } : {};
    const base = { zoneId: e.instanceId, ability: e.escape.ability, ...(e.escape.skill ? { skill: e.escape.skill } : {}), dc: e.escape.dc, conditions: [...e.conditions], effet: true as const, ...fin };
    if (e.bearer === porteur) return [{ ...base, label: e.label }];
    if (!autres || e.escape.others_within === undefined) return [];
    const d = autres.distanceA(e.bearer);
    return d !== null && d <= e.escape.others_within + 1e-9 ? [{ ...base, label: `${e.label} (${autres.nomDe(e.bearer)})`, porteur: e.bearer }] : [];
  });
}

/**
 * Les libérations offertes à une créature : les zones où elle est, dont un
 * coup a posé un état qu'elle porte encore et qui laisse s'en libérer.
 */
export function liberationsPossibles(zones: readonly ZonePosee[], creature: { pos: Point | null; conditions: readonly string[] }): Liberation[] {
  const out: Liberation[] = [];
  if (!creature.pos) return out;
  for (const z of zones) {
    if (!dansLaZone(z, creature.pos)) continue;
    for (const h of z.zone.hits ?? []) {
      const portes = (h.conditions ?? []).filter((c) => creature.conditions.includes(c));
      if (!h.escape || portes.length === 0) continue;
      out.push({
        zoneId: z.instanceId,
        label: z.label,
        ability: h.escape.ability,
        ...(h.escape.skill ? { skill: h.escape.skill } : {}),
        dc: h.escape.dc,
        conditions: portes,
        ...(h.escape.fail_damage ? { failDamage: h.escape.fail_damage } : {}),
      });
    }
  }
  return out;
}

/** V4-132 — un piège refermé qu'une créature peut retendre (une action). */
export interface Retension {
  zoneId: string;
  label: string;
}

/** La portée d'une main : retendre se fait à côté du piège (1,5 m de son bord). */
const A_PORTEE_DE_MAIN = 1.5;

/**
 * Les pièges refermés qu'une créature peut retendre : une zone dont un coup
 * `springs` l'a refermée, à portée de main de la créature, qui ne retient
 * plus personne (une créature prise dedans, `prises`, l'en empêche), et que
 * la créature elle-même ne retient pas.
 */
export function retensionsPossibles(
  zones: readonly ZonePosee[],
  creature: { pos: Point | null; conditions: readonly string[] },
  prises: readonly { pos: Point | null; conditions: readonly string[] }[],
): Retension[] {
  const out: Retension[] = [];
  if (!creature.pos) return out;
  for (const z of zones) {
    const coups = (z.zone.hits ?? []).filter((h) => h.springs);
    if (!z.zone.sprung || coups.length === 0) continue;
    if (!aPorteeDeMain(z, creature.pos)) continue;
    const retient = (c: { pos: Point | null; conditions: readonly string[] }) => c.pos !== null && dansLaZone(z, c.pos) && coups.some((h) => (h.conditions ?? []).some((k) => c.conditions.includes(k)));
    if (retient(creature) || prises.some(retient)) continue;
    out.push({ zoneId: z.instanceId, label: z.label });
  }
  return out;
}

/** V4-132 — une créature à `pos` atteint-elle de la main l'objet qui porte la zone (1,5 m de son bord) ? */
export function aPorteeDeMain(z: Pick<ZonePosee, "centre" | "zone">, pos: Point): boolean {
  const portee = A_PORTEE_DE_MAIN + z.zone.area.size / 2;
  return Math.hypot(pos.x - z.centre.x, pos.y - z.centre.y) <= portee + 1e-9;
}

/**
 * V4-132 — la zone retient-elle une de ces créatures ? Elle y est, et porte un
 * état qu'un coup de la zone pose et dont on doit se libérer (`escape`) : le
 * loup pris dans le piège à mâchoires.
 */
export function zoneQuiRetient(z: ZonePosee, creatures: readonly { pos: Point | null; conditions: readonly string[] }[]): boolean {
  const coups = (z.zone.hits ?? []).filter((h) => h.escape);
  return creatures.some((c) => c.pos !== null && dansLaZone(z, c.pos) && coups.some((h) => (h.conditions ?? []).some((k) => c.conditions.includes(k))));
}

export interface IssueDuCoup {
  /** Le total de sauvegarde ; `null` : pas de sauvegarde. */
  sauvegarde: number | null;
  reussie: boolean;
  degats: { amount: number; damage_type: string } | null;
  /** V4-247 (Tempête radieuse) : les dégâts d'un autre type du même coup (`also_damage`), moitié sur la même réussite. */
  degatsEnPlus?: { amount: number; damage_type: string };
  /** Les états posés (sur un échec, ou sans sauvegarde). */
  conditions: string[];
  /** V4-195 (Tempête de neige) : la créature frappée perd sa Concentration ; absent : rien. */
  rompConcentration?: true;
}

/**
 * Résout un coup : `totalDeSauvegarde` est le jet déjà lancé par le serveur
 * (d20 + bonus de la créature, avec ses avantages) ; les dégâts se lancent
 * ici, avec le `Rng`. Réussite : rien, ou la moitié des dégâts (arrondie à
 * l'inférieur) si `half_on_success`, et aucun état.
 */
export function resoudreCoup(coup: CoupFige, totalDeSauvegarde: number | null, rng: Rng): IssueDuCoup {
  const sauvegarde = coup.save ? totalDeSauvegarde : null;
  const reussie = coup.save !== undefined && sauvegarde !== null && sauvegarde >= coup.save.dc;
  let degats: IssueDuCoup["degats"] = null;
  if (coup.damage && (!reussie || coup.save?.half_on_success)) {
    const brut = Math.max(0, evaluate(coup.damage.amount, {}, rng, "roll").value);
    degats = { amount: reussie ? Math.floor(brut / 2) : brut, damage_type: coup.damage.damage_type };
  }
  let degatsEnPlus: IssueDuCoup["degatsEnPlus"];
  if (coup.also_damage && (!reussie || coup.save?.half_on_success)) {
    const brut = Math.max(0, evaluate(coup.also_damage.amount, {}, rng, "roll").value);
    degatsEnPlus = { amount: reussie ? Math.floor(brut / 2) : brut, damage_type: coup.also_damage.damage_type };
  }
  return { sauvegarde, reussie, degats, ...(degatsEnPlus ? { degatsEnPlus } : {}), conditions: reussie ? [] : [...(coup.conditions ?? [])], ...(coup.breaks_concentration && !reussie ? { rompConcentration: true as const } : {}) };
}

// --- l'effet de chaque tour ---

export interface EffetPeriodique {
  instanceId: string;
  label: string;
  bearer: string;
  periodic?: PeriodiqueFige[];
}

export interface PeriodiqueDue {
  instanceId: string;
  label: string;
  effet: PeriodiqueFige;
}

/** Ce que les effets du porteur lui font au début ou à la fin de son tour. */
export function periodiquesDuMoment(effects: readonly EffetPeriodique[], bearer: string, moment: "turn_start" | "turn_end"): PeriodiqueDue[] {
  const out: PeriodiqueDue[] = [];
  for (const e of effects) {
    if (e.bearer !== bearer) continue;
    for (const p of e.periodic ?? []) if (p.when === moment) out.push({ instanceId: e.instanceId, label: e.label, effet: p });
  }
  return out;
}

/** Lance un effet de chaque tour : le nombre de dégâts ou de soins (jamais négatif). */
export function lancerPeriodique(p: PeriodiqueFige, rng: Rng): number {
  return Math.max(0, evaluate(p.amount, {}, rng, "roll").value);
}

/**
 * V4-192 — ce qu'un effet de chaque tour fait à son porteur `who` (sa clé : `participant:<id>` ou l'entité),
 * dés du serveur : l'effet résolu à appliquer, son montant et la phrase du journal (sans le nom du porteur).
 * Partagé par la bascule de la table et le round solo.
 */
export function effetDuPeriodique(du: PeriodiqueDue, who: string, rng: Rng): { effet: ResolvedEffect; montant: number; phrase: string } {
  const n = lancerPeriodique(du.effet, rng);
  if (du.effet.kind === "heal") return { effet: { action: "heal", who, amount: n }, montant: n, phrase: `regagne ${n} PV` };
  if (du.effet.kind === "temp_hp") return { effet: { action: "temp_hp", who, amount: n }, montant: n, phrase: `reçoit ${n} PV temporaires` };
  const type = du.effet.damage_type;
  return { effet: { action: "deal_damage", who, amount: n, ...(type ? { damage_type: type } : {}) }, montant: n, phrase: `${n} dégâts${type ? ` (${type})` : ""}` };
}

// --- la scène ---

export interface SceneEnUnPoint {
  obscured: "light" | "heavy" | null;
  darkness: "normal" | "magical" | null;
  difficultTerrain: boolean;
  silence: boolean;
  /** V4-149 : une zone de lumière du soleil couvre le point (Nimbe sacré). */
  sunlight: boolean;
}

const SCENE_NEUTRE: SceneEnUnPoint = { obscured: null, darkness: null, difficultTerrain: false, silence: false, sunlight: false };

/** La scène en un point : la plus forte de chaque zone qui le couvre (lourd l'emporte sur léger, magique sur normal). */
export function sceneEn(zones: readonly ZonePosee[], p: Point): SceneEnUnPoint {
  const s = { ...SCENE_NEUTRE };
  for (const z of zones) {
    const sc = z.zone.scene;
    if (!sc || !dansLaZone(z, p)) continue;
    if (sc.obscured === "heavy" || (sc.obscured === "light" && s.obscured === null)) s.obscured = sc.obscured;
    if (sc.darkness === "magical" || (sc.darkness === "normal" && s.darkness === null)) s.darkness = sc.darkness;
    if (sc.difficult_terrain) s.difficultTerrain = true;
    if (sc.silence) s.silence = true;
    if (sc.sunlight) s.sunlight = true;
  }
  return s;
}

/**
 * V4-149 — la créature est-elle en plein soleil par une zone (l'aura du Nimbe
 * sacré) ? La situation `in_sunlight` vaut alors pour elle, comme sous le
 * soleil du combat. Sans position : non (un fait qu'on ne sait pas établir est faux).
 */
export function enPleinSoleilDansLesZones(zones: readonly ZonePosee[], pos: Point | null): boolean {
  return pos !== null && zones.some((z) => z.zone.scene?.sunlight === true && dansLaZone(z, pos));
}

/**
 * Ce que coûte un pas : chaque mètre parcouru en terrain difficile en coûte
 * deux. Le trajet est découpé tous les 0,5 m ; un tronçon compte double si
 * son milieu est en terrain difficile.
 */
/** V4-187 — les lignes de vent (Bourrasque) contre lesquelles on avance en allant de `de` vers `vers` : vers leur porteur. */
export function ventsContraires(zones: readonly ZonePosee[], de: Point, vers: Point): ZonePosee[] {
  return zones.filter((z) => {
    const u = z.zone.wind?.headwind ? directionDeLaLigne(z) : null;
    return u !== null && (vers.x - de.x) * u.x + (vers.y - de.y) * u.y < -1e-9;
  });
}

/**
 * V4-186 — les zones qui comptent pour le coût du pas d'une créature : celles qui la touchent (terrain
 * difficile : le clerc ne se ralentit pas dans ses Esprits gardiens), et tout mur qu'on traverse lentement
 * (Mur d'épines) : c'est un obstacle de matière, il ralentit tout le monde, son lanceur compris.
 */
export function zonesDuPas(zones: readonly ZonePosee[], creature: CreatureEnZone, campDe: (id: string) => string | null): ZonePosee[] {
  return zones.filter((z) => (z.zone.wall?.movement_cost ?? 0) > 1 || toucheParLaZone(z, creature, campDe));
}

/**
 * V4-186 — le facteur de terrain des zones en un point : 2 en terrain difficile, le coût du mur qu'on
 * traverse (Mur d'épines : 4 mètres par mètre), le plus fort des deux ; 1 ailleurs. Les mêmes règles que `coutDuPas`.
 */
export function facteurDesZonesEn(zones: readonly ZonePosee[], pt: Point): number {
  let f = 1;
  for (const z of zones) {
    if (!z.zone.scene?.difficult_terrain && (z.zone.wall?.movement_cost ?? 0) <= 1) continue;
    if (!dansLaZone(z, pt)) continue;
    f = Math.max(f, z.zone.scene?.difficult_terrain ? 2 : 1, z.zone.wall?.movement_cost ?? 1);
  }
  // V4-195 : la Vitesse réduite de moitié (Esprits gardiens) double ce qui précède, une seule fois.
  return zones.some((z) => z.zone.scene?.half_speed && dansLaZone(z, pt)) ? f * 2 : f;
}

export function coutDuPas(
  zones: readonly ZonePosee[],
  avant: Point,
  apres: Point,
  /** V4-161 : un autre terrain difficile que les zones (les cases peintes par le MJ, `surTerrainDifficile`). */
  autreTerrain?: (p: Point) => boolean,
): number {
  const d = Math.hypot(apres.x - avant.x, apres.y - avant.y);
  if (d === 0) return 0;
  const difficiles = zones.filter((z) => z.zone.scene?.difficult_terrain);
  // V4-181 : un mur qu'on traverse lentement (Mur d'épines : quatre mètres par mètre).
  const lents = zones.filter((z) => (z.zone.wall?.movement_cost ?? 0) > 1);
  // V4-187 : dans une ligne de vent, avancer vers son porteur coûte le double (Bourrasque).
  const contraires = ventsContraires(zones, avant, apres);
  // V4-195 : la Vitesse réduite de moitié (Esprits gardiens) double le coût, en plus du terrain difficile.
  const ralentissantes = zones.filter((z) => z.zone.scene?.half_speed);
  if (difficiles.length === 0 && lents.length === 0 && contraires.length === 0 && ralentissantes.length === 0 && !autreTerrain) return d;
  const pts = echantillons(avant, apres);
  const troncon = d / (pts.length - 1);
  let cout = 0;
  for (let i = 1; i < pts.length; i++) {
    const milieu = { x: (pts[i - 1].x + pts[i].x) / 2, y: (pts[i - 1].y + pts[i].y) / 2 };
    const facteur = Math.max(
      difficiles.some((z) => dansLaZone(z, milieu)) || autreTerrain?.(milieu) || contraires.some((z) => dansLaZone(z, milieu)) ? 2 : 1,
      ...lents.filter((z) => dansLaZone(z, milieu)).map((z) => z.zone.wall!.movement_cost!),
    );
    cout += troncon * facteur * (ralentissantes.some((z) => dansLaZone(z, milieu)) ? 2 : 1);
  }
  return Math.round(cout * 100) / 100;
}

/**
 * Ce que les zones font à la vue entre deux points : la pire scène sur la
 * ligne de vue (bornes comprises). Une créature dans le brouillard, ou
 * derrière lui, est voilée de la même façon.
 */
export function sceneSurLaVue(zones: readonly ZonePosee[], de: Point, vers: Point): Pick<SceneEnUnPoint, "obscured" | "darkness"> & { mur: boolean } {
  // V4-143 : un mur opaque (Mur de feu, Mur de pierre) entre les deux coupe la vue.
  const mur = zones.some((z) => z.zone.wall?.blocks_sight === true && traverseLeMur(z, de, vers));
  const scenes = zones.filter((z) => z.zone.scene?.obscured || z.zone.scene?.darkness);
  if (scenes.length === 0) return { obscured: null, darkness: null, mur };
  let obscured: SceneEnUnPoint["obscured"] = null;
  let darkness: SceneEnUnPoint["darkness"] = null;
  for (const pt of echantillons(de, vers)) {
    const s = sceneEn(scenes, pt);
    if (s.obscured === "heavy" || (s.obscured === "light" && obscured === null)) obscured = s.obscured;
    if (s.darkness === "magical" || (s.darkness === "normal" && darkness === null)) darkness = s.darkness;
  }
  return { obscured, darkness, mur };
}

/**
 * V4-143 (Silence) — les états qu'une créature tient de la scène là où elle se
 * tient : dans une zone de silence, Assourdie, et la bouche « fermée » pour
 * les composantes verbales (`silenced`, que `refusComposantes` lit). Recalculé
 * à chaque fois, jamais stocké (règle 16). Sans position, rien.
 */
export const ETAT_SOUS_SILENCE = "silenced";
export function etatsDeLaScene(zones: readonly ZonePosee[], pos: Point | null): string[] {
  if (!pos) return [];
  return sceneEn(zones, pos).silence ? ["deafened", ETAT_SOUS_SILENCE] : [];
}

/**
 * V4-143 (esquisse A) — un mur posé par deux touches sur le plan : une ligne
 * du premier point au second (centre au milieu, longueur bornée à celle de la
 * fiche), ou un anneau centré sur le premier point et passant par le second
 * (rayon borné). Rend le centre où va l'objet du sort, et le mur figé à jour.
 */
export function murPoseParDeuxPoints(mur: MurFige, area: ZoneFigee["area"], a: Point, b: Point, cote?: ZoneWall["active_side"]): { centre: Point; wall: MurFige } {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const taille = Math.round(Math.min(Math.max(d, 0.5), area.size) * 100) / 100;
  const angle = d === 0 ? mur.angle : normaliserAngle((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
  const coteOk = cote && (area.shape === "line" ? cote === "left" || cote === "right" : cote === "inside" || cote === "outside") ? cote : mur.active_side;
  const wall: MurFige = { ...mur, angle, size: taille, ...(coteOk ? { active_side: coteOk } : {}) };
  // Deux touches font un mur droit : un tracé à coudes d'avant ne tient plus.
  delete wall.trace;
  if (area.shape !== "line") return { centre: a, wall };
  // La ligne part de `a` vers `b`, coupée à la longueur de la fiche : son centre est au milieu de ce qui reste.
  const ux = d === 0 ? 1 : (b.x - a.x) / d;
  const uy = d === 0 ? 0 : (b.y - a.y) / d;
  return { centre: { x: Math.round((a.x + (ux * taille) / 2) * 100) / 100, y: Math.round((a.y + (uy * taille) / 2) * 100) / 100 }, wall };
}

/**
 * V4-181 (esquisse A de l'auteur) — un mur à forme libre posé par coudes (Mur de vent) : le tracé suit les
 * touches dans l'ordre, coupé à la longueur de la fiche. L'objet du sort va au milieu du tracé (à mi-longueur),
 * le tracé est gardé relatif à lui. Moins de deux points distincts : `null`.
 */
export function murPoseParCoudes(mur: MurFige, area: ZoneFigee["area"], points: readonly Point[]): { centre: Point; wall: MurFige } | null {
  const arrondi = (n: number) => Math.round(n * 100) / 100;
  const pts: Point[] = [];
  let reste = area.size;
  for (const p of points.slice(0, MAX_COUDES + 1)) {
    const prec = pts.at(-1);
    if (!prec) {
      pts.push(p);
      continue;
    }
    const d = Math.hypot(p.x - prec.x, p.y - prec.y);
    if (d < 0.05 || reste <= 0.05) continue;
    const t = Math.min(1, reste / d);
    pts.push({ x: arrondi(prec.x + (p.x - prec.x) * t), y: arrondi(prec.y + (p.y - prec.y) * t) });
    reste -= d * t;
  }
  if (pts.length < 2) return null;
  const longueur = arrondi(area.size - reste);
  // Le milieu du tracé, à mi-longueur.
  let avant = longueur / 2;
  let centre = pts[0]!;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (avant <= d) {
      centre = { x: arrondi(a.x + ((b.x - a.x) * avant) / d), y: arrondi(a.y + ((b.y - a.y) * avant) / d) };
      break;
    }
    avant -= d;
  }
  const premier = pts[1]!;
  const angle = normaliserAngle((Math.atan2(premier.y - pts[0]!.y, premier.x - pts[0]!.x) * 180) / Math.PI);
  return { centre, wall: { ...mur, angle, size: Math.max(0.5, longueur), trace: pts.map((p) => ({ x: arrondi(p.x - centre.x), y: arrondi(p.y - centre.y) })) } };
}

/** La longueur d'un tracé à coudes (mètres). */
export function longueurDuTrace(points: readonly Point[]): number {
  return points.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - points[i]!.x, q.y - points[i]!.y), 0);
}

/** Le côté opposé (retourner la flèche du côté brûlant). */
export function coteOppose(c: NonNullable<ZoneWall["active_side"]>): NonNullable<ZoneWall["active_side"]> {
  return c === "left" ? "right" : c === "right" ? "left" : c === "inside" ? "outside" : "inside";
}

/**
 * V4-179 (esquisse C) — en solo, personne ne touche le plan : le moteur pose
 * le mur lui-même, entre le lanceur et ses cibles (leur centre). Une ligne se
 * dresse perpendiculaire, à 1,5 m devant elles (au milieu s'ils sont plus
 * près), le côté actif tourné vers elles ; un anneau les entoure, actif
 * dedans. Rend les deux touches de `murPoseParDeuxPoints`, ou `null` sans
 * cible distincte du lanceur.
 */
export function murEntreLanceurEtCibles(
  mur: MurFige,
  area: ZoneFigee["area"],
  lanceur: Point,
  cibles: readonly Point[],
): { a: Point; b: Point; cote?: NonNullable<ZoneWall["active_side"]> } | null {
  if (cibles.length === 0) return null;
  const c = { x: cibles.reduce((s, p) => s + p.x, 0) / cibles.length, y: cibles.reduce((s, p) => s + p.y, 0) / cibles.length };
  const vx = c.x - lanceur.x;
  const vy = c.y - lanceur.y;
  const d = Math.hypot(vx, vy);
  if (d === 0) return null;
  const cote = (actif: NonNullable<ZoneWall["active_side"]>) => (mur.active_side ? { cote: actif } : {});
  if (area.shape !== "line") return { a: c, b: { x: c.x + area.size, y: c.y }, ...cote("inside") };
  const recul = Math.min(d / 2, 1.5);
  const m = { x: c.x - (vx / d) * recul, y: c.y - (vy / d) * recul };
  const ux = -vy / d;
  const uy = vx / d;
  const demi = area.size / 2;
  const a = { x: m.x - ux * demi, y: m.y - uy * demi };
  const b = { x: m.x + ux * demi, y: m.y + uy * demi };
  // Vu sur le plan (y vers le bas), un point est à droite du tracé de a vers b quand le produit vectoriel est positif.
  const droite = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;
  return { a, b, ...cote(droite ? "right" : "left") };
}

/**
 * V4-179 — en solo, la forme d'un sort à variantes se lit dans la phrase
 * (« un anneau de feu », « un globe de force ») : la première variante dont
 * un mot du nom (quatre lettres ou plus) y paraît, sinon la première.
 */
export function varianteNommee(variantes: readonly { id: string; label: Partial<Record<string, string>> }[], texte: string): string | null {
  if (variantes.length === 0) return null;
  const phrase = plier(texte);
  const nommee = variantes.find((v) => Object.values(v.label).some((l) => plier(l ?? "").split(/[^a-z0-9]+/).some((mot) => mot.length >= 4 && phrase.includes(mot))));
  return (nommee ?? variantes[0]!).id;
}

function plier(t: string): string {
  return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/**
 * V4-179 — les défenses aux dégâts qu'une zone donne à qui s'y tient (le
 * Silence : Immunité au tonnerre), ajoutées à celles d'une créature sans
 * fiche de personnage (monstre, PNJ). Un PJ les reçoit par sa fiche relue.
 */
export function defensesAvecLesZones<T extends { resist: readonly string[]; vulnerable: readonly string[]; immune: readonly string[] }>(
  base: T | undefined,
  modificateurs: readonly { target: string }[],
): { resist: string[]; vulnerable: string[]; immune: string[] } | T | undefined {
  const de = (prefixe: string) => modificateurs.flatMap((m) => (m.target.startsWith(prefixe) && !m.target.startsWith("immune.spell.") ? [m.target.slice(prefixe.length)] : []));
  const ajout = { resist: de("resist."), vulnerable: de("vulnerable."), immune: de("immune.") };
  if (ajout.resist.length + ajout.vulnerable.length + ajout.immune.length === 0) return base;
  const union = (a: readonly string[] | undefined, b: string[]) => [...new Set([...(a ?? []), ...b])];
  // V4-195 : le reste des défenses (la réduction d'un dé de Résistance) passe tel quel.
  return { ...base, resist: union(base?.resist, ajout.resist), vulnerable: union(base?.vulnerable, ajout.vulnerable), immune: union(base?.immune, ajout.immune) };
}

/**
 * V4-179 — un pas qui traverserait un mur qui bloque le passage s'arrête
 * avant lui : le dernier point du trajet en ligne droite (par demi-mètre)
 * qui ne le franchit pas encore. `null` : aucun mur n'arrête ce pas.
 */
export function arretAvantLeMur(zones: readonly ZonePosee[], de: Point, vers: Point, passant?: Passant): { point: Point; metres: number } | null {
  if (!murQuiBloqueLePas(zones, de, vers, passant)) return null;
  const d = Math.hypot(vers.x - de.x, vers.y - de.y);
  let dernier = de;
  for (let t = 0.5; t < d; t += 0.5) {
    const p = { x: de.x + ((vers.x - de.x) * t) / d, y: de.y + ((vers.y - de.y) * t) / d };
    if (murQuiBloqueLePas(zones, de, p, passant)) break;
    dernier = p;
  }
  const arrondi = (n: number) => Math.round(n * 100) / 100;
  const point = { x: arrondi(dernier.x), y: arrondi(dernier.y) };
  return { point, metres: arrondi(Math.hypot(point.x - de.x, point.y - de.y)) };
}

/**
 * V4-179 — un mur apparaît (sa première pose sur le plan) : les coups
 * `appear` de chaque créature dans leur région (Mur de feu : sauvegarde de
 * Dextérité de qui se trouve dans le mur). Pas de « une fois par tour » :
 * l'apparition n'a lieu qu'une fois.
 */
export function coupsALApparition(p: { zone: ZonePosee; creatures: readonly (CreatureEnZone & { pos: Point | null })[]; campDe: (id: string) => string | null }): CoupDue[] {
  const coups = coupsActifs(p.zone).filter((h) => h.when.includes("appear"));
  if (coups.length === 0) return [];
  const out: CoupDue[] = [];
  for (const c of p.creatures) {
    if (!c.pos || !toucheParLaZone(p.zone, c, p.campDe)) continue;
    const pos = c.pos;
    for (const coup of coups.filter((h) => prendLaCreature(h, c) && dansLaRegionDuCoup(p.zone, h, pos))) out.push({ zone: p.zone, coup, cle: cleDeZone(p.zone.instanceId, c.id) });
  }
  return out;
}

/**
 * V4-181 (esquisse A de l'auteur) — l'aperçu de la poussée avant de valider
 * un mur posé par deux touches : qui est pris dedans, d'où il part et où il
 * sera poussé (son côté, ou l'autre s'il est dans `retournes`). Le plan de
 * l'écran n'a que la forme du mur (pas sa zone figée) : on en refait une.
 */
export function apercuDeLaPoussee(
  mur: { forme: "ligne" | "anneau"; tailleMax: number; epaisseur: number },
  a: Point,
  b: Point,
  creatures: readonly { id: string; pos: Point | null }[],
  retournes: readonly string[],
): { id: string; de: Point; vers: Point }[] {
  const area: ZoneFigee["area"] = { shape: mur.forme === "ligne" ? "line" : "sphere", size: mur.tailleMax, width: mur.epaisseur, origin: "point" };
  const pose = murPoseParDeuxPoints({ angle: 0, pushes_out: true }, area, a, b);
  const z: ZonePosee = { instanceId: "apercu", label: "", source: "", bearer: "", centre: pose.centre, zone: { area, anchor: "spell_object", affects: "all", wall: pose.wall } };
  const depart = new Map(creatures.map((c) => [c.id, c.pos]));
  return poussesHorsDuMur(z, creatures.map((c) => ({ ...c, retourne: retournes.includes(c.id) }))).map((x) => ({ id: x.id, de: depart.get(x.id)!, vers: x.point }));
}

/** V4-209 — les créatures prises dans un mur à coudes qu'on trace (Mur de vent), avant de le valider. */
export function prisDansLesCoudes(mur: { tailleMax: number; epaisseur: number }, points: readonly Point[], creatures: readonly { id: string; pos: Point | null }[]): string[] {
  const area: ZoneFigee["area"] = { shape: "line", size: mur.tailleMax, width: mur.epaisseur, origin: "point" };
  const pose = murPoseParCoudes({ angle: 0 }, area, points);
  if (!pose) return [];
  const z: ZonePosee = { instanceId: "apercu", label: "", source: "", bearer: "", centre: pose.centre, zone: { area, anchor: "spell_object", affects: "all", wall: pose.wall } };
  return creatures.flatMap((c) => (c.pos && dansLeMur(z, c.pos) ? [c.id] : []));
}

/**
 * V4-181 — le côté que choisit un lanceur sans geste (le solo) : ses adversaires
 * pris dans le mur sont poussés du côté opposé au sien, ses alliés de son côté.
 * Rend les créatures à retourner (celles qui se tiennent du mauvais côté).
 */
export function retournesParLeLanceur(z: ZonePosee, lanceur: Point, creatures: readonly { id: string; pos: Point | null; allie: boolean }[]): string[] {
  if (!estUnMur(z) || !z.zone.wall.pushes_out) return [];
  const sonCote = (p: Point): number => {
    if (enAnneau(z)) return Math.hypot(p.x - z.centre.x, p.y - z.centre.y) < tailleDuMur(z) ? 1 : -1;
    const [a, b] = tronconProche(z, p);
    return cote(p, a, b) >= 0 ? 1 : -1;
  };
  const duLanceur = sonCote(lanceur);
  return creatures.filter((c) => c.pos && dansLeMur(z, c.pos) && (sonCote(c.pos) === duLanceur) !== c.allie).map((c) => c.id);
}

/**
 * V4-179 — un mur qui repousse (`pushes_out` : Mur de force, Mur de pierre)
 * apparaît sur des créatures : chacune sort de son épaisseur, du côté où
 * se trouve son centre (le moteur choisit pour le lanceur : le plus court),
 * juste hors du mur. Rend leurs nouvelles places.
 */
export function poussesHorsDuMur(z: ZonePosee, creatures: readonly { id: string; pos: Point | null; /** V4-181 : le lanceur la pousse de l'autre côté que le sien. */ retourne?: boolean }[]): { id: string; point: Point }[] {
  if (!estUnMur(z) || !z.zone.wall.pushes_out) return [];
  const dehors = demiBande(z) + 0.05;
  const arrondi = (n: number) => Math.round(n * 100) / 100;
  const out: { id: string; point: Point }[] = [];
  for (const c of creatures) {
    if (!c.pos || !dansLeMur(z, c.pos)) continue;
    const p = c.pos;
    if (enAnneau(z)) {
      const d = Math.hypot(p.x - z.centre.x, p.y - z.centre.y);
      const ux = d === 0 ? 1 : (p.x - z.centre.x) / d;
      const uy = d === 0 ? 0 : (p.y - z.centre.y) / d;
      const dedans = (d < tailleDuMur(z)) !== (c.retourne === true);
      const r = dedans ? tailleDuMur(z) - dehors : tailleDuMur(z) + dehors;
      out.push({ id: c.id, point: { x: arrondi(z.centre.x + ux * r), y: arrondi(z.centre.y + uy * r) } });
      continue;
    }
    const [a, b] = tronconProche(z, p);
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    // La normale « à droite » du tracé (vue du plan, y vers le bas), et le pied de la perpendiculaire.
    const nx = -(b.y - a.y) / l;
    const ny = (b.x - a.x) / l;
    const t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (l * l);
    const pied = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
    const signe = (cote(p, a, b) >= 0 ? 1 : -1) * (c.retourne === true ? -1 : 1);
    out.push({ id: c.id, point: { x: arrondi(pied.x + nx * dehors * signe), y: arrondi(pied.y + ny * dehors * signe) } });
  }
  return out;
}
