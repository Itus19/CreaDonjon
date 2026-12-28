import type { Ability } from "./abilities";
import { EFFECT_TAGS, type EffectTag } from "./dissiper";
import { libelleDuRetour, malusApresReposLong, modificateursDuRetour } from "./relever";
import { zConductBrick, zTirageDeConduite, type ConductBrick, type TirageDeConduite } from "./conduite";
import { z } from "zod";
import { ACTION_RESTRICTIONS, zEndsOn, zImmuniteSelonLaSource, zRollsBrick, zSourceLinkBrick, type ActionRestriction, type ImmuniteSelonLaSource, type DurableEffect, type DurableEffectEnd, type RollsBrick, type SourceLinkBrick } from "../schemas/rule-blocks/effectVocabulary";
import { zModifier } from "../schemas/rule-blocks/primitives";
import { materialiserModificateurs, resolveDeclaredModifiers, rollBonus, type ActiveEffect, type BonusDie } from "./sheet";
import type { FaitsDuJet } from "./situation";
import type { FormulaNode } from "../formula/ast";
import type { TriggerEvent } from "./triggers";
import type { GameTime } from "./scene";
import { afflictionEnBase, zEtatDAffliction, type EtatDAffliction } from "./afflictions";
import { zPeriodiqueFige, zZoneFigee, type PeriodiqueFige, type ZoneFigee } from "./zones";
import { lancerUnDeDeBonus } from "../dice/roll";

/**
 * V3.1-129 (ADR 0060 §3) — les effets qui DURENT, en fonctions pures.
 *
 * Une instance garde ce que sa règle déclare (états, modificateurs déclarés,
 * fins, jeton) plus son ancrage : porteur, source, temps restant. Le temps
 * se compte en ROUNDS (1 minute = 10 rounds ; une heure, 600) : un seul
 * compteur sert en combat (décompté au début du tour de la source) et hors
 * combat (l'avance du temps de scène, les repos). Rien ici n'écrit en base :
 * le service applique ce qui est rendu (V3.1-130).
 */

const ROUNDS_PAR_MINUTE = 10;
const ROUNDS: Record<"round" | "minute" | "hour" | "day", number> = { round: 1, minute: 10, hour: 600, day: 14400 };
/** Un repos fait aussi passer le temps : court, une heure ; long, huit. */
const MINUTES_DE_REPOS = { short: 60, long: 480 } as const;

export interface ActiveDurableEffect {
  /** Identifiant de l'instance (`activation:effet:porteur`) ; le service peut le remplacer par celui de la ligne. */
  instanceId: string;
  effectId: string;
  activationId: string;
  label: string;
  bearer: string;
  source: string;
  conditions: string[];
  modifiers: DurableEffect["modifiers"];
  concentration: boolean;
  endsOn: DurableEffectEnd[];
  /** Rounds restants ; `null` : pas de durée chiffrée (fin de tour, repos, permanent). */
  remainingRounds: number | null;
  /** Fin de tour : de qui, et combien de fins de tour avant de partir. */
  untilTurnEnd: { actor: string; left: number } | null;
  /** Jusqu'au prochain repos ; `"long"` (V4-167, Compagnon sauvage) : seulement un repos long. */
  untilRest: boolean | "long";
  /** Jeton : l'activation accordée et les usages restants. */
  tokenGrants: string | null;
  tokenUsesLeft: number;
  /** V4-107 (D7) : un jeton sans limite d'usages tant que l'effet dure ; jouer ne le décompte pas. */
  tokenUnlimited?: boolean;
  /** V4-197 (Inspiration martiale) : d'autres activations que le jeton accorde, d'une autre règle (`token.grants_also`). */
  tokenGrantsAlso?: { ruleKey: string; activationId: string }[];
  /** Round de pose (journal) ; `null` hors combat. */
  startedRound: number | null;
  /** V3.1-195 : le JS que le porteur refait à la fin de chacun de ses tours (DD figé à la pose). */
  repeatSave?: RepeatSave;
  /** V3.1-163 (ADR 0101) : les valeurs du jeton, figées à la pose avec les nombres de la source. */
  tokenValues?: Record<string, number>;
  /** V3.1-158 : la clé de la règle qui l'a posé (`source_key`) — ses formules lisent la table de la classe qui accorde cette règle. */
  ruleKey?: string;
  /** V4-105 (D8, D9, D10) : les briques des états que l'effet déclare lui-même (Rage, Témérité, Lenteur). */
  restrictions?: ActionRestriction[];
  rolls?: RollsBrick;
  sourceLink?: SourceLinkBrick;
  /** V4-193 (Protection contre le mal et le bien) : l'immunité d'état contre une source des types retenus. */
  immuniteContre?: ImmuniteSelonLaSource;
  /** V4-193 (Frappe piégeuse) : s'en libérer par une action et un test, DD figé à la pose. */
  escape?: { ability: Ability; skill?: string; dc: number; others_within?: number; /** V4-195 */ ends_source_tags?: string[] };
  /** V4-108 (D5, D6) : la zone qui dure, figée à la pose avec les nombres de la source. */
  zone?: ZoneFigee;
  /** V4-108 (D11) : l'effet de chaque tour, figé à la pose. */
  periodic?: PeriodiqueFige[];
  /**
   * V4-146 : l'objet auquel l'effet est lié (`item:<id>`, Arme sacrée). Ses modificateurs `when.this_item` ne valent que
   * pour les jets faits avec cet objet, et l'effet tombe quand l'objet quitte la main (`effetsLiesA`).
   */
  item?: string;
  /**
   * V4-167 (ADR 0164) : la fiche de bête que l'effet donne à son porteur (Forme sauvage). Le serveur la lit
   * et en pose le profil sur la fiche (`modificateursDeForme`) tant que l'effet dure.
   */
  form?: string;
  /** V4-112 (C20) : le niveau du sort qui l'a posé (Dissipation de la magie) ; absent : pas un sort, ou une ligne antérieure (le service relit la fiche). */
  spellLevel?: number;
  /** V4-112 (C20) : ses étiquettes (`curse` : Délivrance des malédictions). */
  tags?: EffectTag[];
  /**
   * V4-175 : le malus du retour d'entre les morts (Rappel à la vie, Résurrection), sa valeur du moment. Ses
   * modificateurs s'en déduisent à la lecture (`modificateursDuRetour`) ; chaque repos long le baisse d'un point.
   */
  malusDuRetour?: number;
  /** V4-175 : l'heure de jeu du retour (celle de la scène), pour compter les jours d'un PNJ (`malusDuRetourDUnPnj`). */
  revenuA?: GameTime;
  /**
   * V4-187 : une lumière en cône (la lanterne sourde) : vive puis faible au-delà, en mètres, vers `vers`
   * (degrés, 0 = +x, comme la visée de la Bourrasque). Sans `vers`, pas encore tournée : elle éclaire en rond.
   */
  faisceau?: { bright: number; dim: number; vers?: number };
  /** V4-118 (H6) : le plafond d'exemplaires de la règle que garde le porteur (`max_active`). */
  maxActive?: number;
  /** V4-118 (H6) : l'objet que l'effet fabrique (`crafted_item`), sa CA et ses PV, tant qu'il n'est pas dans le sac. */
  objetAFabriquer?: { ac: number; hp: number; enMain?: true };
  /** V4-118 (H6) : la ligne du sac du porteur que l'effet a fabriquée ; elle part avec lui. */
  fabrique?: string;
  /**
   * V4-197 (Voleur de sorts) : un sort volé. Sur celui qui l'a volé (`vers: "voleur"`), il est préparé tant que
   * l'effet dure ; sur celui qui l'a perdu (`vers: "vole"`), il ne peut plus le lancer.
   */
  sortVole?: SortVole;
  /** V4-114 (C18) : la conduite que suit le porteur à son tour (Injonction, Confusion). */
  conduct?: ConductBrick;
  /** V4-195 (Image miroir) : les doubles qui restent ; à zéro, l'effet est retiré (`imageMiroir.ts`). */
  doubles?: number;
  /** V4-195 (Lien de protection) : il tombe quand porteur et source sont à plus de ces mètres. */
  finAuDelaDe?: number;
  /** V4-247 (Duel forcé) : le porteur ne s'éloigne pas volontairement à plus de ces mètres de la source. */
  laisse?: number;
  /** V4-247 (Portail arcanique) : les deux objets du sort de sa source sont des portails liés. */
  objetsLies?: true;
  /** V4-197 (Rage du prédateur) : il tombe quand l'effet de cet id que porte le même porteur prend fin (`ends_with`). */
  finitAvec?: string;
  /** V4-247 (Couronne du dément) : il tombe quand sa source ne porte plus aucun effet de cet id (`ends_with_source`). */
  finitAvecLaSource?: string;
  /** V4-195 (Crosse des druides) : les armes auxquelles l'effet se lie à la pose (`held_weapon`) ; lu à la pose seulement, jamais stocké. */
  armesTenues?: string[];
  /** V4-195 (Clignotement) : le d6 de fin de tour du porteur (`clignotement.ts`). */
  clignote?: true;
  /** V4-195 (Sanctuaire) : le JS de qui vise le porteur, DD figé à la pose. */
  garde?: { ability: Ability; dc: number };
  /** V4-195 (Hâte) : ce que subit le porteur à la fin de l'effet, jusqu'à la fin de son prochain tour (`effetApresLaFin`). */
  ensuite?: { label: string; conditions: string[]; restrictions?: ActionRestriction[] };
  /** V4-195 (Lien de protection) : les dégâts du porteur, reportés sur la source (`lienDeDegats` du tour). */
  lieALaSource?: true;
  /** V4-114 : le tirage de la table pour le tour en cours du porteur, rangé à la bascule (le d10 de Confusion). */
  tirage?: TirageDeConduite;
  /** V4-94 : l'état propre d'un poison, d'une contagion, d'une peur ou d'un grand stress (`afflictions.ts`). */
  affliction?: EtatDAffliction;
  /**
   * V4-95 : une malédiction (`maledictions.ts`) — l'objet maudit qui l'a déclenchée (id de la ligne du sac, PAS
   * `item` : ôter l'objet ne la lève pas), et la sauvegarde qui la finit après un Repos long.
   */
  malediction?: Malediction;
}

export interface Malediction {
  cle?: string;
  objet?: string;
  apresReposLong?: { ability: "str" | "dex" | "con" | "int" | "wis" | "cha"; dc: number };
}

export interface RepeatSave {
  ability: "str" | "dex" | "con" | "int" | "wis" | "cha";
  dc: number;
  /**
   * V4-184 : ratée, l'effet s'aggrave au lieu de durer (« Second Failure » des souffles de Sommeil et de Paralysie) :
   * ses états deviennent `conditions` ; `repeat` : il se secoue encore à la fin de chaque tour, sinon il dure `rounds`
   * rounds ; `endsOnDamage` : il tombe quand le porteur subit des dégâts.
   */
  escalate?: AggravationDEtat;
  /** V4-114 : refait quand le porteur subit des dégâts (Domination), plutôt qu'à la fin de son tour ; absent : fin de tour. */
  /** V4-181 : `source_turn_start`, au début du tour de la source (la couche violette du Mur prismatique). */
  on?: "damage_taken" | "source_turn_start" | "turn_start";
  /** V4-195 (Fou rire) : refait aussi aux dégâts, en plus de `on` ; `advantage` : avec l'Avantage à ce jet-là. */
  alsoOnDamage?: { advantage?: true };
  /** V4-195 (Malédiction) : le JS ne finit pas l'effet ; raté, ces interdits tiennent jusqu'à la fin du tour en cours. */
  holdOnFail?: { restrictions: ActionRestriction[] };
  /** V4-195 (Terreur) : refait seulement quand le porteur ne voit pas la source. */
  siLaSourceNeSeVoitPas?: true;
  /**
   * V4-181 — un compte (couche indigo : trois réussites libèrent, trois échecs pétrifient) : `needed` d'un côté
   * ou de l'autre finit l'effet ; les échecs posent `on_fail_limit` et, avec `leaves_plan`, la créature quitte le plan.
   * Absent : une réussite suffit, un échec ne fait rien (comme avant).
   */
  tally?: { needed: number; passed: number; failed: number; on_fail_limit?: string[]; leaves_plan?: boolean };
}

/** V4-184 — ce que devient un effet quand sa sauvegarde refaite est ratée une seconde fois. */
export interface AggravationDEtat {
  conditions: string[];
  repeat: boolean;
  rounds: number | null;
  endsOnDamage: boolean;
}

/** V4-184 — l'effet aggravé (ses nouveaux états, sa nouvelle durée) ; `null` : il ne s'aggrave pas. */
export function aggraverLEffet(e: ActiveDurableEffect): ActiveDurableEffect | null {
  const a = e.repeatSave?.escalate;
  if (!a) return null;
  const { escalate: _fait, ...sauvegarde } = e.repeatSave!;
  void _fait;
  return {
    ...e,
    conditions: [...a.conditions],
    remainingRounds: a.rounds,
    untilTurnEnd: null,
    endsOn: a.endsOnDamage && !e.endsOn.some((f) => f.event === "damage_taken") ? [...e.endsOn, { event: "damage_taken", subject: "bearer" }] : e.endsOn,
    ...(a.repeat ? { repeatSave: sauvegarde } : { repeatSave: undefined }),
  };
}

/**
 * V4-184 — un sommeil qu'une créature secoue par une action (Souffle de sommeil : « wakes … if … uses an action to
 * shake it awake ») : Inconscient tenu par un effet que des dégâts subis font tomber ; V4-195 : tout effet qui porte
 * la fin `shaken` (Motif hypnotique).
 */
export function reveilleParUneAction(e: Pick<ActiveDurableEffect, "conditions" | "endsOn">): boolean {
  // V4-195 : ou une fin `shaken` écrite dans la donnée (Motif hypnotique, qui n'endort pas).
  if (e.endsOn.some((f) => f.event === "shaken")) return true;
  return e.conditions.includes("unconscious") && e.endsOn.some((f) => f.event === "damage_taken" && "subject" in f && f.subject === "bearer");
}

/** V4-181 — ce qu'un JS répété fait de son effet : fini (réussi ou raté au compte), ou continué avec le compte à jour. */
export function apresLeJetRepete(rs: RepeatSave, passed: boolean): { fin: "passed" | "failed" | null; repeatSave: RepeatSave; poser: string[]; quitteLePlan: boolean } {
  // V4-195 (Malédiction) : un JS qui ne fait que retenir le tour ne finit jamais l'effet.
  if (rs.holdOnFail) return { fin: null, repeatSave: rs, poser: [], quitteLePlan: false };
  if (!rs.tally) return { fin: passed ? "passed" : null, repeatSave: rs, poser: [], quitteLePlan: false };
  const t = { ...rs.tally, passed: rs.tally.passed + (passed ? 1 : 0), failed: rs.tally.failed + (passed ? 0 : 1) };
  const suite = { ...rs, tally: t };
  if (t.passed >= t.needed) return { fin: "passed", repeatSave: suite, poser: [], quitteLePlan: false };
  if (t.failed >= t.needed) return { fin: "failed", repeatSave: suite, poser: [...(t.on_fail_limit ?? [])], quitteLePlan: t.leaves_plan === true };
  return { fin: null, repeatSave: suite, poser: [], quitteLePlan: false };
}

/**
 * V4-195 (Malédiction) — le JS du début de tour raté : un effet qui pose les interdits de `holdOnFail` jusqu'à la fin
 * du tour en cours du porteur (puis tombe à sa bascule de fin de tour, datée par `acteurDuTour`). `null` : l'effet ne retient rien.
 */
export function retenueDuJetRate(e: ActiveDurableEffect, acteurDuTour: string = e.bearer): ActiveDurableEffect | null {
  const tenue = e.repeatSave?.holdOnFail;
  if (!tenue) return null;
  return {
    instanceId: `${e.instanceId}:retenue`,
    effectId: `${e.effectId}:retenue`,
    activationId: e.activationId,
    label: `${e.label} (ce tour)`,
    bearer: e.bearer,
    source: e.source,
    conditions: [],
    modifiers: [],
    concentration: false,
    endsOn: [],
    remainingRounds: null,
    // La table date la fin d'un tour par la ligne (`participant:<id>`, même pour un PJ) ; le solo, par la clé du porteur.
    untilTurnEnd: { actor: acteurDuTour, left: 1 },
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: e.startedRound,
    restrictions: [...tenue.restrictions],
  };
}

/** Le libellé dans la langue demandée, sinon le français, sinon le premier venu. */
export function localized(label: Readonly<Record<string, string>>, locale = "fr"): string {
  return label[locale] ?? label.fr ?? Object.values(label)[0] ?? "";
}

/**
 * Pose une instance. `currentTurn` dit à qui est le tour au moment de la pose :
 * « jusqu'à la fin de votre PROCHAIN tour », posé pendant votre tour, doit
 * survivre à la fin du tour en cours.
 */
/**
 * V4-192 — un modificateur qui suit l'emplacement du lancer (Aide : 5 PV de plus par niveau au-delà du 2e,
 * Arme magique : +1, +2 ou +3) se lit sur la fiche du PORTEUR, qui ne connaît pas l'emplacement : il est
 * figé à la pose. Seule la référence `slot.level` est remplacée ; les autres restent lues par la fiche.
 */
function figerLEmplacement(n: FormulaNode, niveau: number): FormulaNode {
  const cote = (c: number | FormulaNode): number | FormulaNode => (typeof c === "number" ? c : figerLEmplacement(c, niveau));
  switch (n.op) {
    case "num":
      return n;
    case "ref":
      return n.name === "slot.level" ? { op: "num", value: niveau } : n;
    case "dice":
      return { ...n, count: cote(n.count), faces: cote(n.faces) };
    default:
      return { ...n, args: n.args.map((a) => figerLEmplacement(a, niveau)) } as FormulaNode;
  }
}

export function instantiateDurableEffect(
  def: DurableEffect,
  at: {
    bearer: string;
    source: string;
    activationId: string;
    round: number | null;
    currentTurn: string | null;
    locale?: string;
    /** V3.1-195 : le DD du JS répété, déjà calculé avec les nombres de la source (`repeat_save.dc`). */
    repeatSaveDc?: number;
    /** V4-193 : le DD de la libération, déjà calculé avec les nombres de la source (`escape.dc`). */
    escapeDc?: number;
    /** V4-195 : le DD de la garde (Sanctuaire), déjà calculé avec les nombres de la source (`ward.dc`). */
    wardDc?: number;
    /** V3.1-163 : les valeurs du jeton, déjà calculées avec les nombres de la source (`token.values`). */
    tokenValues?: Record<string, number>;
    /** V4-197 (Bastion de loi) : les usages du jeton, figés à la pose (`token.uses_formula`). */
    tokenUses?: number;
    /** V4-107 : le niveau de l'emplacement du lancer, pour `amount_by_slot`. */
    slotLevel?: number;
    /** V4-108 : la zone et l'effet de chaque tour, déjà figés avec les nombres de la source (`figerZone`, `figerPeriodiques`). */
    zone?: ZoneFigee;
    periodic?: PeriodiqueFige[];
    /** V4-167 : la durée déjà calculée avec les nombres de la source (`amount_formula`), dans l'unité de la durée. */
    durationAmount?: number;
    /** V4-167 : la forme que l'activation donne au porteur (Forme sauvage). */
    form?: string;
    /** V4-112 (C20) : le niveau du sort lancé (l'emplacement), pour Dissipation de la magie. */
    spellLevel?: number;
    /** V4-197 : les ajouts `frozen_modifiers`, déjà lancés avec les nombres de la source, dans l'ordre de la définition. */
    frozen?: number[];
  },
): ActiveDurableEffect {
  const d = def.duration;
  let remainingRounds: number | null = null;
  let untilTurnEnd: ActiveDurableEffect["untilTurnEnd"] = null;
  if (d.unit === "round" || d.unit === "minute" || d.unit === "hour" || d.unit === "day") {
    // V4-107 : le palier d'emplacement le plus haut atteint remplace la durée de base.
    const palier = d.amount_by_slot && at.slotLevel !== undefined ? [...d.amount_by_slot].filter((p) => p.from_level <= at.slotLevel!).sort((a, b) => b.from_level - a.from_level)[0] : undefined;
    remainingRounds = Math.round((palier?.amount ?? (at.durationAmount !== undefined && at.durationAmount > 0 ? at.durationAmount : d.amount)) * ROUNDS[d.unit]);
    // V4-195 (Malédiction) : assez haut, jusqu'à dissipation, sans compte à rebours.
    if (d.permanent_from_slot !== undefined && at.slotLevel !== undefined && at.slotLevel >= d.permanent_from_slot) remainingRounds = null;
  } else if (d.unit === "until_turn_end") {
    const actor = d.whose === "bearer" ? at.bearer : d.whose === "current" ? (at.currentTurn ?? at.bearer) : at.source;
    untilTurnEnd = { actor, left: d.which === "next" && at.currentTurn === actor ? 2 : 1 };
  }
  return {
    instanceId: `${at.activationId}:${def.id}:${at.bearer}`,
    effectId: def.id,
    activationId: at.activationId,
    label: localized(def.label, at.locale),
    bearer: at.bearer,
    source: at.source,
    conditions: [...def.conditions],
    modifiers: [
      ...(at.slotLevel !== undefined ? def.modifiers.map((m) => (m.value !== undefined && typeof m.value !== "number" ? { ...m, value: figerLEmplacement(m.value, at.slotLevel!) } : m)) : def.modifiers),
      // V4-197 : un dé lancé à la pose reste ce nombre tant que l'effet dure.
      ...(def.frozen_modifiers ?? []).flatMap((m, i) => (at.frozen?.[i] !== undefined ? [{ target: m.target, op: m.op, value: at.frozen[i]! }] : [])),
    ],
    // V4-195 (Malédiction) : lancé assez haut, l'effet ne demande plus de Concentration.
    concentration: def.concentration && !(def.no_concentration_from_slot !== undefined && at.slotLevel !== undefined && at.slotLevel >= def.no_concentration_from_slot),
    endsOn: [...def.ends_on],
    remainingRounds,
    untilTurnEnd,
    untilRest: d.unit === "until_rest" ? (d.rest === "long" ? "long" : true) : false,
    tokenGrants: def.token?.grants ?? null,
    tokenUsesLeft: at.tokenUses ?? def.token?.uses ?? 0,
    ...(def.token?.unlimited ? { tokenUnlimited: true } : {}),
    ...(def.token?.grants_also?.length ? { tokenGrantsAlso: def.token.grants_also.map((g) => ({ ruleKey: g.rule, activationId: g.activation })) } : {}),
    startedRound: at.round,
    ...(def.repeat_save && at.repeatSaveDc !== undefined ? { repeatSave: { ability: def.repeat_save.ability, dc: at.repeatSaveDc, ...(def.repeat_save.on ? { on: def.repeat_save.on } : {}), ...(def.repeat_save.also_on_damage ? { alsoOnDamage: def.repeat_save.also_on_damage } : {}), ...(def.repeat_save.hold_on_fail ? { holdOnFail: { restrictions: [...def.repeat_save.hold_on_fail.restrictions] } } : {}), ...(def.repeat_save.only_if_source_unseen ? { siLaSourceNeSeVoitPas: true as const } : {}) } } : {}),
    ...(def.token && at.tokenValues && Object.keys(at.tokenValues).length > 0 ? { tokenValues: { ...at.tokenValues } } : {}),
    ...(def.restrictions && def.restrictions.length > 0 ? { restrictions: [...def.restrictions] } : {}),
    ...(def.rolls ? { rolls: def.rolls } : {}),
    ...(def.source_link ? { sourceLink: def.source_link } : {}),
    ...(def.condition_immunity_vs ? { immuniteContre: def.condition_immunity_vs } : {}),
    ...(def.escape && at.escapeDc !== undefined ? { escape: { ability: def.escape.ability, ...(def.escape.skill ? { skill: def.escape.skill } : {}), dc: at.escapeDc, ...(def.escape.others_within ? { others_within: def.escape.others_within } : {}), ...(def.escape.ends_source_tags ? { ends_source_tags: [...def.escape.ends_source_tags] } : {}) } } : {}),
    ...(def.zone && at.zone ? { zone: at.zone } : {}),
    ...(def.periodic && at.periodic && at.periodic.length > 0 ? { periodic: at.periodic } : {}),
    ...(at.form ? { form: at.form } : {}),
    ...(def.duplicates ? { doubles: def.duplicates } : {}),
    ...(def.ends_beyond_m ? { finAuDelaDe: def.ends_beyond_m } : {}),
    ...(def.leash_m ? { laisse: def.leash_m } : {}),
    ...(def.linked_objects ? { objetsLies: true as const } : {}),
    ...(def.ends_with ? { finitAvec: def.ends_with } : {}),
    ...(def.ends_with_source ? { finitAvecLaSource: def.ends_with_source } : {}),
    ...(def.held_weapon ? { armesTenues: [...def.held_weapon] } : {}),
    ...(def.blink ? { clignote: true as const } : {}),
    ...(def.ward && at.wardDc !== undefined ? { garde: { ability: def.ward.ability, dc: at.wardDc } } : {}),
    ...(def.damage_link ? { lieALaSource: true as const } : {}),
    ...(def.after_end ? { ensuite: { label: localized(def.after_end.label, at.locale), conditions: [...def.after_end.conditions], ...(def.after_end.restrictions?.length ? { restrictions: [...def.after_end.restrictions] } : {}) } } : {}),
    ...(at.spellLevel !== undefined ? { spellLevel: at.spellLevel } : {}),
    ...(def.tags && def.tags.length > 0 ? { tags: [...def.tags] } : {}),
    ...(def.beam ? { faisceau: { bright: def.beam.bright, dim: def.beam.dim } } : {}),
    ...(def.max_active !== undefined ? { maxActive: def.max_active } : {}),
    ...(def.crafted_item ? { objetAFabriquer: { ac: def.crafted_item.ac, hp: def.crafted_item.hp, ...(def.crafted_item.in_hand ? { enMain: true as const } : {}) } } : {}),
    ...(def.conduct ? { conduct: def.conduct as ConductBrick } : {}),
  };
}

/** V4-105 — les briques d'états d'un effet actif, pour `profilDEtats` (`etats.ts`) : ses états et ses briques, avec sa source. */
export function briquesDeLEffet(e: ActiveDurableEffect) {
  return {
    sourceId: e.source,
    conditions: e.conditions,
    ...(e.restrictions ? { restrictions: e.restrictions } : {}),
    ...(e.rolls ? { rolls: e.rolls } : {}),
    ...(e.sourceLink ? { source_link: e.sourceLink } : {}),
    ...(e.immuniteContre ? { immuniteContre: e.immuniteContre } : {}),
  };
}

/**
 * V4-175 — l'effet du retour d'entre les morts (Rappel à la vie, Résurrection) : aucun état, aucune durée chiffrée,
 * aucune fin que les repos longs, qui baissent son malus d'un point jusqu'à 0. Pas un sort qu'on dissipe : il ne
 * porte ni niveau ni étiquette (Dissipation de la magie, Restauration supérieure ne le lèvent pas).
 */
export function effetDuRetour(p: { bearer: string; source: string; ruleKey: string; malus: number; round: number | null; revenuA?: GameTime | null }): ActiveDurableEffect {
  return {
    instanceId: `${p.ruleKey}:retour:${p.bearer}`,
    effectId: "retour",
    activationId: p.ruleKey,
    label: libelleDuRetour(p.malus),
    bearer: p.bearer,
    source: p.source,
    conditions: [],
    modifiers: [],
    concentration: false,
    endsOn: [],
    remainingRounds: null,
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: p.round,
    ruleKey: p.ruleKey,
    malusDuRetour: p.malus,
    ...(p.revenuA ? { revenuA: p.revenuA } : {}),
  };
}

/** Ce qui peut faire tomber un effet. `game_event` : un événement du vocabulaire fermé (dégâts subis, mort…). */
export type ExpiryEvent =
  | { kind: "turn_start"; actor: string }
  | { kind: "turn_end"; actor: string }
  | { kind: "round_end" }
  | { kind: "rest"; rest: "short" | "long" }
  | { kind: "time"; minutes: number }
  /** V4-114 : `by`, l'auteur de l'événement et son camp (ses alliés), sous les clés des effets ; absent : inconnu. */
  | {
      kind: "game_event";
      event: TriggerEvent;
      subject: string;
      by?: readonly string[];
      /** V4-197 : l'attaque était au corps à corps. */
      melee?: boolean;
      /** V4-247 (Duel forcé) : l'autre créature de l'événement, sous toutes ses clés (`participant:<id>`, l'entité) : la cible d'un geste, l'auteur d'un coup. */
      autre?: readonly string[];
    }
  | { kind: "dismissed"; by: string; effectInstanceId: string }
  | { kind: "concentration_broken"; source: string }
  /** V4-197 : la source vient d'être Neutralisée (fin `source_incapacitated`). */
  | { kind: "source_incapacitated"; source: string }
  /** V3.1-195 : le porteur a réussi son JS répété contre CETTE instance. */
  | { kind: "save_passed"; effectInstanceId: string }
  /** V4-112 (C20) : ces instances prennent fin (dissipées, levées), d'après `dissiper`. */
  | { kind: "ended"; effectInstanceIds: readonly string[] };

export type ExpiryReason = "duration" | "rest" | "concentration" | "dismissed" | "token_used" | "save" | "ended" | `ends_on:${TriggerEvent}`;

export interface ExpiryResult {
  kept: ActiveDurableEffect[];
  /** Jamais en silence : chaque effet retiré dit pourquoi, pour le journal. */
  expired: { effect: ActiveDurableEffect; reason: ExpiryReason }[];
}

function decompte(e: ActiveDurableEffect, rounds: number): ActiveDurableEffect {
  return e.remainingRounds === null ? e : { ...e, remainingRounds: Math.max(0, Math.round((e.remainingRounds - rounds) * 1000) / 1000) };
}

/** Un effet face à un événement : `null` s'il reste (éventuellement décompté), sinon la raison de son départ. */
function step(e: ActiveDurableEffect, ev: ExpiryEvent): { next: ActiveDurableEffect } | { reason: ExpiryReason } {
  switch (ev.kind) {
    case "turn_start": {
      if (ev.actor !== e.source || e.remainingRounds === null) return { next: e };
      const n = decompte(e, 1);
      return n.remainingRounds !== null && n.remainingRounds <= 0 ? { reason: "duration" } : { next: n };
    }
    case "turn_end": {
      if (!e.untilTurnEnd || e.untilTurnEnd.actor !== ev.actor) return { next: e };
      const left = e.untilTurnEnd.left - 1;
      return left <= 0 ? { reason: "duration" } : { next: { ...e, untilTurnEnd: { ...e.untilTurnEnd, left } } };
    }
    case "round_end":
      return { next: e };
    case "time":
    case "rest": {
      if (ev.kind === "rest" && e.untilRest && (e.untilRest !== "long" || ev.rest === "long")) return { reason: "rest" };
      // V4-175 : « chaque fois qu'elle termine un Repos long, ce malus diminue de 1 », puis l'effet part à 0.
      if (ev.kind === "rest" && ev.rest === "long" && e.malusDuRetour !== undefined) {
        const reste = malusApresReposLong(e.malusDuRetour);
        return reste === 0 ? { reason: "rest" } : { next: { ...e, malusDuRetour: reste, label: libelleDuRetour(reste) } };
      }
      const minutes = ev.kind === "time" ? ev.minutes : MINUTES_DE_REPOS[ev.rest];
      if (e.remainingRounds === null) return { next: e };
      const n = decompte(e, minutes * ROUNDS_PAR_MINUTE);
      return n.remainingRounds !== null && n.remainingRounds <= 0 ? { reason: "duration" } : { next: n };
    }
    case "game_event": {
      const fin = e.endsOn.find(
        (f) =>
          f.event !== "dismissed" &&
          f.event === ev.event &&
          (f.subject === "bearer" ? e.bearer : e.source) === ev.subject &&
          // V4-197 (Foulée d'ombre) : une fin réservée au corps à corps ne tombe pas sur un tir.
          (!("melee" in f) || !f.melee || ev.melee === true) &&
          // V4-114 : d'un autre camp que la source, l'événement ne compte pas ; d'un auteur inconnu, si (comme avant).
          (f.by !== "source_side" || !ev.by || ev.by.includes(e.source)) &&
          // V4-247 (Duel forcé) : l'autre créature de l'événement, connue, n'est pas celle que la fin exclut.
          (!("other" in f) || !f.other || (ev.autre !== undefined && !ev.autre.includes(f.other === "not_bearer" ? e.bearer : e.source))),
      );
      return fin ? { reason: `ends_on:${ev.event}` } : { next: e };
    }
    case "dismissed": {
      const permis = e.endsOn.some((f) => f.event === "dismissed") && (ev.by === e.bearer || ev.by === e.source);
      return permis && ev.effectInstanceId === e.instanceId ? { reason: "dismissed" } : { next: e };
    }
    case "concentration_broken":
      return e.concentration && e.source === ev.source ? { reason: "concentration" } : { next: e };
    case "source_incapacitated":
      return e.source === ev.source && e.endsOn.some((f) => f.event === "source_incapacitated") ? { reason: "ended" } : { next: e };
    case "save_passed":
      return e.instanceId === ev.effectInstanceId && e.repeatSave ? { reason: "save" } : { next: e };
    case "ended":
      return ev.effectInstanceIds.includes(e.instanceId) ? { reason: "ended" } : { next: e };
  }
}

/**
 * V3.1-197 — une activation qu'un effet durable accorde par son jeton
 * (`token.grants`) n'existe que tant qu'un effet actif DE LA MÊME RÈGLE en
 * porte le jeton (Majesté souveraine : la réaction, pendant la présence ; Mante
 * de majesté : Injonction à chaque tour, pendant 1 minute). Les autres sont
 * toujours là. Lu par la fiche, les réactions et le serveur des activations.
 */
export function activationUnlocked(
  bloc: { durable_effects: readonly { token: { grants: string } | null }[]; activations?: readonly { id: string; token_only?: true; token_uses?: number }[] },
  activationId: string,
  effects: readonly ActiveDurableEffect[],
  ruleKey: string,
): boolean {
  // V4-197 (Bastion de loi) : une activation qui dépense plusieurs usages n'est offerte que s'il en reste assez.
  const usages = bloc.activations?.find((a) => a.id === activationId)?.token_uses ?? 1;
  const assez = (e: ActiveDurableEffect) => e.tokenUsesLeft >= usages || (e.tokenUnlimited === true && e.tokenUsesLeft > 0);
  // V4-197 (Inspiration martiale) : une activation qui ne se joue que par le jeton d'une autre règle (`token_only`).
  if (bloc.activations?.some((a) => a.id === activationId && a.token_only === true))
    return effects.some((e) => assez(e) && (e.tokenGrantsAlso ?? []).some((g) => g.ruleKey === ruleKey && g.activationId === activationId));
  if (!bloc.durable_effects.some((d) => d.token?.grants === activationId)) return true;
  return effects.some((e) => e.tokenGrants === activationId && assez(e) && (e.ruleKey === undefined || e.ruleKey === ruleKey));
}

/** V3.1-195 — les effets dont le porteur `actor` finit son tour et qui demandent un JS répété. */
export function effectsDueForRepeatSave(effects: readonly ActiveDurableEffect[], actor: string, quand: "turn_end" | "damage_taken" | "source_turn_start" | "turn_start" = "turn_end"): ActiveDurableEffect[] {
  // V4-181 : au début du tour de la source, ce sont les effets qu'elle a posés sur d'autres.
  if (quand === "source_turn_start") return effects.filter((e) => e.source === actor && e.repeatSave?.on === "source_turn_start");
  // V4-195 (Fou rire) : un effet refait aussi aux dégâts est dû à ce moment-là, en plus du sien.
  return effects.filter((e) => e.bearer === actor && e.repeatSave !== undefined && ((e.repeatSave.on ?? "turn_end") === quand || (quand === "damage_taken" && e.repeatSave.alsoOnDamage !== undefined)));
}

/**
 * V3.1-195 — le JS répété, lancé par le `Rng` du serveur (règle 8) :
 * d20 + bonus de sauvegarde + dés de bonus (Bénédiction), contre le DD figé
 * à la pose. Égal au DD : réussi.
 */
export function rollRepeatSave(
  e: ActiveDurableEffect,
  save: { bonus: number; dice: readonly { count: number; faces: number }[] },
  rng: { nextInt(max: number): number },
  /** V4-195 (Fou rire) : l'Avantage à ce jet (deux d20, le meilleur). */
  options: { avantage?: boolean } = {},
): { roll: number; total: number; dc: number; passed: boolean } {
  const dc = e.repeatSave?.dc ?? 0;
  const premier = rng.nextInt(20) + 1;
  const roll = options.avantage ? Math.max(premier, rng.nextInt(20) + 1) : premier;
  let des = 0;
  for (const d of save.dice) des += lancerUnDeDeBonus(d, rng).total;
  const total = roll + save.bonus + des;
  return { roll, total, dc, passed: total >= dc };
}

/** Applique un événement à tous les effets actifs : ce qui reste (décompté), ce qui part et pourquoi. */
/**
 * V4-133 — le porteur porte-t-il un effet qui finit sur l'un de ces gestes
 * (« jusqu'à ce qu'il attaque ou lance un sort ») ? Le service ne fait tomber
 * les effets (lectures, écritures) que dans ce cas : le cas courant ne coûte rien.
 */
/**
 * V4-197 (Linceul d'ombre : Intangibilité partielle) — le modificateur `move.through_creatures` d'un effet qui dure :
 * son porteur traverse les espaces occupés comme un terrain difficile (la table le compte déjà ainsi), et finit son
 * tour hors de l'espace d'une autre créature (`placeHorsDesEspaces`).
 */
export const CIBLE_TRAVERSE_LES_CREATURES = "move.through_creatures";
export function traverseLesCreatures(effects: readonly { modifiers: readonly { target: string }[] }[]): boolean {
  return effects.some((e) => e.modifiers.some((m) => m.target === CIBLE_TRAVERSE_LES_CREATURES));
}

/** V4-197 (Linceul d'ombre) : les effets du porteur qui tombent parce qu'il finit son tour dans cette lumière (la Lumière vive). */
export function finissentEnPleineLumiere(effects: readonly ActiveDurableEffect[], porteur: string, lumiere: "bright" | "dim" | "dark"): ActiveDurableEffect[] {
  if (lumiere !== "bright") return [];
  return effects.filter((e) => e.bearer === porteur && e.endsOn.some((f) => f.event === "turn_end_in_bright_light"));
}

export function effetsQuiFinissentAuGeste(effects: readonly ActiveDurableEffect[], porteur: string, gestes: readonly TriggerEvent[], melee = false): boolean {
  return effects.some((e) => e.bearer === porteur && e.endsOn.some((f) => f.event !== "dismissed" && f.event !== "shaken" && f.event !== "source_incapacitated" && f.event !== "turn_end_in_bright_light" && f.subject === "bearer" && gestes.includes(f.event) && (!f.melee || melee)));
}

export function expireEffects(effects: readonly ActiveDurableEffect[], ev: ExpiryEvent): ExpiryResult {
  const kept: ActiveDurableEffect[] = [];
  const expired: ExpiryResult["expired"] = [];
  for (const e of effects) {
    const r = step(e, ev);
    if ("next" in r) kept.push(r.next);
    else expired.push({ effect: e, reason: r.reason });
  }
  // V4-197 (Rage du prédateur) : ce qui tombe avec un effet fini du même porteur (`ends_with`), sans cascade plus loin.
  const finis = new Set(expired.map((x) => `${x.effect.bearer}|${x.effect.effectId}`));
  // V4-247 (Couronne du dément) : ce qui tombe quand sa source ne porte plus l'effet qui le tient (posé deux fois : le second tient).
  const encorePorte = (bearer: string, effectId: string) => kept.some((k) => k.bearer === bearer && k.effectId === effectId);
  const avec = kept.filter(
    (e) =>
      (e.finitAvec !== undefined && finis.has(`${e.bearer}|${e.finitAvec}`)) ||
      (e.finitAvecLaSource !== undefined && finis.has(`${e.source}|${e.finitAvecLaSource}`) && !encorePorte(e.source, e.finitAvecLaSource)),
  );
  if (avec.length === 0) return { kept, expired };
  return { kept: kept.filter((e) => !avec.includes(e)), expired: [...expired, ...avec.map((effect) => ({ effect, reason: "ended" as const }))] };
}

export type TokenResult =
  | { ok: true; grants: string; kept: ActiveDurableEffect[]; expired: ExpiryResult["expired"] }
  | { ok: false; reason: "no_token" | "not_bearer" };

/** V3.1-163 (ADR 0101) — une activation qu'un jeton accorde à un porteur, avec la règle qui la porte et les valeurs figées. */
export interface GrantedActivation {
  ruleKey: string;
  activationId: string;
  instanceId: string;
  values: Record<string, number>;
  /** V4-197 (Bastion de loi) : les usages qui restent au jeton (sans limite : le nombre écrit, jamais décompté). */
  usesLeft: number;
}

/** Les activations que les jetons encore utilisables accordent à `bearer` (règle connue par `source_key`). */
export function grantedActivations(effects: readonly ActiveDurableEffect[], bearer: string): GrantedActivation[] {
  return effects.flatMap((e) =>
    e.bearer === bearer && e.tokenGrants !== null && e.tokenUsesLeft > 0 && e.ruleKey !== undefined
      ? [
          { ruleKey: e.ruleKey, activationId: e.tokenGrants, instanceId: e.instanceId, values: { ...(e.tokenValues ?? {}) }, usesLeft: e.tokenUnlimited ? Number.MAX_SAFE_INTEGER : e.tokenUsesLeft },
          // V4-197 (Inspiration martiale) : les autres activations du même jeton, d'une autre règle, avec ses valeurs.
          ...(e.tokenGrantsAlso ?? []).map((g) => ({ ruleKey: g.ruleKey, activationId: g.activationId, instanceId: e.instanceId, values: { ...(e.tokenValues ?? {}) }, usesLeft: e.tokenUnlimited ? Number.MAX_SAFE_INTEGER : e.tokenUsesLeft })),
        ]
      : [],
  );
}

/** Les nombres d'une formule d'activation accordée : ceux du porteur, plus les valeurs du jeton sous `token.<nom>`. */
export function withTokenValues(numbers: Readonly<Record<string, number>>, values: Readonly<Record<string, number>>): Record<string, number> {
  return { ...numbers, ...Object.fromEntries(Object.entries(values).map(([k, v]) => [`token.${k}`, v])) };
}

/**
 * Engage un usage du jeton d'un effet ; le dernier usage retire l'effet. Seul le porteur engage son jeton.
 * V4-197 (Bastion de loi) : `uses`, plusieurs usages d'un coup (jamais plus qu'il n'en reste).
 */
export function consumeToken(effects: readonly ActiveDurableEffect[], p: { instanceId: string; by: string; uses?: number }): TokenResult {
  const cible = effects.find((e) => e.instanceId === p.instanceId && e.tokenGrants !== null && e.tokenUsesLeft > 0);
  if (!cible || cible.tokenGrants === null) return { ok: false, reason: "no_token" };
  if (cible.bearer !== p.by) return { ok: false, reason: "not_bearer" };
  const autres = effects.filter((e) => e !== cible);
  // V4-107 (D7) : un jeton sans limite se rejoue tant que l'effet dure ; rien ne change.
  if (cible.tokenUnlimited) return { ok: true, grants: cible.tokenGrants, kept: [...effects], expired: [] };
  const usages = Math.max(1, p.uses ?? 1);
  if (cible.tokenUsesLeft > usages) {
    return { ok: true, grants: cible.tokenGrants, kept: effects.map((e) => (e === cible ? { ...e, tokenUsesLeft: e.tokenUsesLeft - usages } : e)), expired: [] };
  }
  return { ok: true, grants: cible.tokenGrants, kept: autres, expired: [{ effect: cible, reason: "token_used" }] };
}

export type TransferResult =
  | { ok: true; moved: ActiveDurableEffect; from: string; fromInstanceId: string; kept: ActiveDurableEffect[] }
  | { ok: false; reason: "no_effect" | "bearer_standing" | "same_bearer" };

/**
 * V4-107 (D7) — déplace l'effet `effectId` que `source` a posé vers `to` (la
 * Marque du chasseur, le Maléfice) : la même instance, son temps restant et sa
 * concentration compris, change de porteur. `whenBearer: "down"` : seulement si
 * son porteur actuel est tombé (`bearerDown`, que l'appelant lit sur ses PV).
 * Plusieurs instances (relancé deux fois) : la plus récente, la dernière de la liste.
 */
export function transfererEffet(
  effects: readonly ActiveDurableEffect[],
  p: { effectId: string; source: string; to: string; whenBearer: "any" | "down"; bearerDown: (bearer: string) => boolean },
): TransferResult {
  const cible = [...effects].reverse().find((e) => e.effectId === p.effectId && e.source === p.source);
  if (!cible) return { ok: false, reason: "no_effect" };
  if (cible.bearer === p.to) return { ok: false, reason: "same_bearer" };
  if (p.whenBearer === "down" && !p.bearerDown(cible.bearer)) return { ok: false, reason: "bearer_standing" };
  const moved: ActiveDurableEffect = { ...cible, bearer: p.to, instanceId: `${cible.activationId}:${cible.effectId}:${p.to}` };
  return { ok: true, moved, from: cible.bearer, fromInstanceId: cible.instanceId, kept: effects.map((e) => (e === cible ? moved : e)) };
}

/** Les effets portés par `bearer`, en effets actifs de la fiche : leurs modificateurs déclarés passent en couche 7. */
export function activeEffectsForSheet(effects: readonly ActiveDurableEffect[], bearer: string): ActiveEffect[] {
  return effects
    .filter((e) => e.bearer === bearer)
    .map((e) => ({
      key: e.instanceId,
      label: e.label,
      // V4-146 : un modificateur « avec cet objet » d'un effet lié à un objet (Arme sacrée) a pour source l'objet.
      modifiers: resolveDeclaredModifiers(e.malusDuRetour !== undefined ? [...e.modifiers, ...modificateursDuRetour(e.malusDuRetour)] : e.modifiers, `effect:${e.instanceId}`, e.label, 7).map((m) => (e.item && m.when?.this_item ? { ...m, source: e.item } : m))
        // V4-95 : « avec une autre arme que celle-ci » (Hache du berserker) a pour source l'objet maudit.
        .map((m) => (e.malediction?.objet && m.when?.other_item ? { ...m, source: `item:${e.malediction.objet}` } : m)),
      ...(e.ruleKey ? { ruleKey: e.ruleKey } : {}),
    }));
}

/**
 * V4-107 (B5) — les dés en plus d'une créature sans fiche de personnage (un
 * PNJ qui porte la Marque du chasseur) : les modificateurs en situation des
 * effets qu'elle porte, contre les faits du jet (les marques qu'elle a posées
 * sur la cible). Même calcul que la fiche d'un PJ (`rollBonus`).
 */
export function desEnSituationDuPorteur(
  effects: readonly ActiveDurableEffect[],
  bearer: string,
  faits: FaitsDuJet,
  kind: "weapon" | "spell",
  nombres: Readonly<Record<string, number>> = {},
): BonusDie[] {
  const enSituation = materialiserModificateurs(activeEffectsForSheet(effects, bearer).flatMap((e) => e.modifiers.filter((m) => m.if !== undefined)), nombres);
  if (enSituation.length === 0) return [];
  return rollBonus({ rollModifiers: [], situationalModifiers: enSituation }, { roll: "damage", kind, faits }).dice;
}

// ---------------------------------------------------------------------------
// V3.1-130 (ADR 0073) — la forme STOCKÉE d'un effet (`entity_active_effects`).
// Le porteur est la ligne elle-même (entité ou instance de combat) ; le reste
// se range en trois colonnes : `modifiers` (déclarés), `duration` (le temps
// restant) et `payload` (états, fins, jeton, ancrage). Relu par Zod : une
// ligne mal formée est écartée et signalée, jamais devinée.
// ---------------------------------------------------------------------------

export const zStoredEffectDuration = z.object({
  remainingRounds: z.number().nonnegative().nullable(),
  untilTurnEnd: z.object({ actor: z.string().min(1), left: z.number().int().positive() }).nullable(),
  untilRest: z.union([z.boolean(), z.literal("long")]),
});

export const zStoredEffectPayload = z.object({
  effectId: z.string().min(1),
  activationId: z.string().min(1),
  /** Identifiant de la source : son entité si elle en a une (un PJ), sinon son instance de combat. */
  source: z.string().min(1),
  conditions: z.array(z.string().min(1)),
  endsOn: z.array(zEndsOn),
  concentration: z.boolean(),
  tokenGrants: z.string().min(1).nullable(),
  tokenUsesLeft: z.number().int().nonnegative(),
  /** V4-107 : absent des lignes antérieures. */
  tokenUnlimited: z.boolean().optional(),
  /** V4-197 : absent des lignes antérieures. */
  tokenGrantsAlso: z.array(z.object({ ruleKey: z.string().min(1), activationId: z.string().min(1) })).max(4).optional(),
  startedRound: z.number().int().nullable(),
  /** V3.1-195 : absent des lignes antérieures. */
  repeatSave: z
    .object({
      ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
      dc: z.number().int(),
      on: z.enum(["damage_taken", "source_turn_start", "turn_start"]).optional(),
      /** V4-195 : absent des lignes antérieures. */
      alsoOnDamage: z.object({ advantage: z.literal(true).optional() }).optional(),
      /** V4-195 : absent des lignes antérieures. */
      holdOnFail: z.object({ restrictions: z.array(z.enum(ACTION_RESTRICTIONS)).min(1).max(8) }).optional(),
      siLaSourceNeSeVoitPas: z.literal(true).optional(),
      /** V4-184 : absent des lignes antérieures. */
      escalate: z.object({ conditions: z.array(z.string().min(1)).min(1), repeat: z.boolean(), rounds: z.number().int().positive().nullable(), endsOnDamage: z.boolean() }).optional(),
      /** V4-181 : absent des lignes antérieures. */
      tally: z.object({ needed: z.number().int().min(1), passed: z.number().int().min(0), failed: z.number().int().min(0), on_fail_limit: z.array(z.string().min(1)).optional(), leaves_plan: z.boolean().optional() }).optional(),
    })
    .optional(),
  /** V3.1-163 : absent des lignes antérieures. */
  tokenValues: z.record(z.string(), z.number()).optional(),
  /** V4-105 : absents des lignes antérieures. */
  restrictions: z.array(z.enum(ACTION_RESTRICTIONS)).optional(),
  rolls: zRollsBrick.optional(),
  sourceLink: zSourceLinkBrick.optional(),
  /** V4-193 : absent des lignes antérieures. */
  immuniteContre: zImmuniteSelonLaSource.optional(),
  escape: z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), skill: z.string().min(1).optional(), dc: z.number().int(), others_within: z.number().positive().optional(), ends_source_tags: z.array(z.string().min(1)).optional() }).optional(),
  /** V4-108 : absents des lignes antérieures. */
  zone: zZoneFigee.optional(),
  periodic: z.array(zPeriodiqueFige).optional(),
  /** V4-146 : absent des lignes antérieures. */
  item: z.string().regex(/^item:/).optional(),
  /** V4-167 : absent des lignes antérieures. */
  form: z.string().min(1).optional(),
  /** V4-112 : absents des lignes antérieures. */
  spellLevel: z.number().int().min(0).max(9).optional(),
  tags: z.array(z.enum(EFFECT_TAGS)).optional(),
  /** V4-187 : absent des lignes antérieures. */
  faisceau: z.object({ bright: z.number().nonnegative(), dim: z.number().nonnegative(), vers: z.number().optional() }).optional(),
  /** V4-118 (H6) : absents des lignes antérieures. */
  maxActive: z.number().int().min(1).max(10).optional(),
  fabrique: z.string().min(1).optional(),
  /** V4-114 : absent des lignes antérieures. */
  conduct: zConductBrick.optional(),
  tirage: zTirageDeConduite.optional(),
  /** V4-94 : absent des lignes antérieures. */
  affliction: zEtatDAffliction.optional(),
  /** V4-175 : absent des lignes antérieures. */
  malusDuRetour: z.number().int().min(1).max(20).optional(),
  /** V4-95 : absent des lignes antérieures. */
  malediction: z
    .object({
      cle: z.string().min(1).optional(),
      objet: z.string().min(1).optional(),
      apresReposLong: z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: z.number().int().min(1).max(30) }).optional(),
    })
    .optional(),
  revenuA: z.object({ day: z.number().int().nonnegative(), hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59) }).optional(),
  /** V4-195 : absent des lignes antérieures. */
  doubles: z.number().int().min(0).max(5).optional(),
  finAuDelaDe: z.number().positive().max(1000).optional(),
  /** V4-247 : absent des lignes antérieures. */
  laisse: z.number().positive().max(1000).optional(),
  objetsLies: z.literal(true).optional(),
  /** V4-197 : absent des lignes antérieures. */
  finitAvec: z.string().min(1).max(60).optional(),
  /** V4-247 : absent des lignes antérieures. */
  finitAvecLaSource: z.string().min(1).max(60).optional(),
  clignote: z.literal(true).optional(),
  garde: z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: z.number().int() }).optional(),
  ensuite: z.object({ label: z.string(), conditions: z.array(z.string().min(1)), restrictions: z.array(z.enum(ACTION_RESTRICTIONS)).optional() }).optional(),
  lieALaSource: z.literal(true).optional(),
  /** V4-197 : absent des lignes antérieures. */
  sortVole: z.object({ cle: z.string().min(1), vers: z.enum(["voleur", "vole"]) }).optional(),
});

export interface SortVole {
  cle: string;
  vers: "voleur" | "vole";
}

/** V4-197 — les sorts qu'un porteur a volés (préparés) ou perdus (interdits), d'après ses effets. */
export function sortsVoles(effets: readonly Pick<ActiveDurableEffect, "sortVole">[], vers: SortVole["vers"]): string[] {
  return [...new Set(effets.flatMap((e) => (e.sortVole?.vers === vers ? [e.sortVole.cle] : [])))];
}

export interface StoredEffectRow {
  id: string;
  label: string;
  source_key?: string | null;
  modifiers: unknown;
  duration: unknown;
  payload: unknown;
}

/** Les colonnes d'une ligne pour un effet ; `sourceKey` : la clé de la fiche de règle qui l'a posé. */
export function effectToRow(e: ActiveDurableEffect, sourceKey: string) {
  return {
    label: e.label,
    source_key: sourceKey,
    modifiers: e.modifiers,
    duration: { remainingRounds: e.remainingRounds, untilTurnEnd: e.untilTurnEnd, untilRest: e.untilRest },
    payload: {
      effectId: e.effectId,
      activationId: e.activationId,
      source: e.source,
      conditions: e.conditions,
      endsOn: e.endsOn,
      concentration: e.concentration,
      tokenGrants: e.tokenGrants,
      tokenUsesLeft: e.tokenUsesLeft,
      ...(e.tokenUnlimited ? { tokenUnlimited: true } : {}),
      ...(e.tokenGrantsAlso ? { tokenGrantsAlso: e.tokenGrantsAlso } : {}),
      startedRound: e.startedRound,
      ...(e.repeatSave ? { repeatSave: e.repeatSave } : {}),
      ...(e.tokenValues ? { tokenValues: e.tokenValues } : {}),
      ...(e.restrictions ? { restrictions: e.restrictions } : {}),
      ...(e.rolls ? { rolls: e.rolls } : {}),
      ...(e.sourceLink ? { sourceLink: e.sourceLink } : {}),
      ...(e.immuniteContre ? { immuniteContre: e.immuniteContre } : {}),
      ...(e.escape ? { escape: e.escape } : {}),
      ...(e.zone ? { zone: e.zone } : {}),
      ...(e.periodic ? { periodic: e.periodic } : {}),
      ...(e.item ? { item: e.item } : {}),
      ...(e.form ? { form: e.form } : {}),
      ...(e.spellLevel !== undefined ? { spellLevel: e.spellLevel } : {}),
      ...(e.tags ? { tags: e.tags } : {}),
      ...(e.faisceau ? { faisceau: e.faisceau } : {}),
      ...(e.maxActive !== undefined ? { maxActive: e.maxActive } : {}),
      ...(e.fabrique ? { fabrique: e.fabrique } : {}),
      ...(e.conduct ? { conduct: e.conduct } : {}),
      ...(e.tirage ? { tirage: e.tirage } : {}),
      // V4-94 (choix A) : un mal pris à son insu n'entre en base que déguisé ; son vrai état va au secret du MJ.
      ...(e.affliction ? { affliction: afflictionEnBase(e.affliction) } : {}),
      ...(e.malusDuRetour !== undefined ? { malusDuRetour: e.malusDuRetour } : {}),
      ...(e.revenuA ? { revenuA: e.revenuA } : {}),
      ...(e.malediction ? { malediction: e.malediction } : {}),
      ...(e.doubles !== undefined ? { doubles: e.doubles } : {}),
      ...(e.finAuDelaDe !== undefined ? { finAuDelaDe: e.finAuDelaDe } : {}),
      ...(e.laisse !== undefined ? { laisse: e.laisse } : {}),
      ...(e.objetsLies ? { objetsLies: true as const } : {}),
      ...(e.finitAvec ? { finitAvec: e.finitAvec } : {}),
      ...(e.finitAvecLaSource ? { finitAvecLaSource: e.finitAvecLaSource } : {}),
      ...(e.clignote ? { clignote: true as const } : {}),
      ...(e.garde ? { garde: e.garde } : {}),
      ...(e.ensuite ? { ensuite: e.ensuite } : {}),
      ...(e.lieALaSource ? { lieALaSource: true as const } : {}),
      ...(e.sortVole ? { sortVole: e.sortVole } : {}),
    },
  };
}

/** Relit une ligne pour le porteur `bearer` (l'identifiant que l'appelant emploie dans ses événements). `null` : ligne mal formée. */
export function effectFromRow(row: StoredEffectRow, bearer: string): ActiveDurableEffect | null {
  const modifiers = z.array(zModifier).safeParse(row.modifiers);
  const duration = zStoredEffectDuration.safeParse(row.duration);
  const payload = zStoredEffectPayload.safeParse(row.payload);
  if (!modifiers.success || !duration.success || !payload.success) return null;
  return {
    instanceId: row.id,
    label: row.label,
    bearer,
    ...(row.source_key ? { ruleKey: row.source_key } : {}),
    modifiers: modifiers.data,
    ...duration.data,
    ...payload.data,
  };
}

/** V4-146 : les effets liés à un objet (`item:<id>`), qui tombent quand il quitte la main (déséquipé, lâché, donné). */
export function effetsLiesA(effects: readonly ActiveDurableEffect[], itemId: string): ActiveDurableEffect[] {
  return effects.filter((e) => e.item === `item:${itemId}`);
}

/**
 * V4-146 : les objets qui quittent la main entre deux états du sac — équipés avant, puis déséquipés ou absents
 * (lâchés, donnés, vendus). Rendus en références `item:<id>`, celles des effets liés.
 */
export function objetsQuiQuittentLaMain(
  avant: readonly { id: string; equipped?: boolean }[],
  apres: readonly { id: string; equipped?: boolean }[]
): string[] {
  return avant.filter((a) => a.equipped === true && apres.find((b) => b.id === a.id)?.equipped !== true).map((a) => `item:${a.id}`);
}

/**
 * V4-195 (Hâte) — l'effet qui suit la fin de `e` (la léthargie), sur le même porteur, jusqu'à la fin de son prochain
 * tour ; `null` sans suite. Hors du tour du porteur (`tourEnCours` : qui agit), son prochain tour est le suivant ;
 * pendant son tour, c'est encore le suivant (celui-ci ne compte pas).
 */
export function effetApresLaFin(e: ActiveDurableEffect, tourEnCours: string | null, locale?: string): ActiveDurableEffect | null {
  if (!e.ensuite) return null;
  return instantiateDurableEffect(
    {
      id: `${e.effectId}-apres`,
      label: { fr: e.ensuite.label },
      conditions: [...e.ensuite.conditions],
      modifiers: [],
      duration: { unit: "until_turn_end", whose: "bearer", which: "next" },
      concentration: false,
      ends_on: [],
      token: null,
      ...(e.ensuite.restrictions ? { restrictions: [...e.ensuite.restrictions] } : {}),
    },
    { bearer: e.bearer, source: e.source, activationId: e.activationId, round: null, currentTurn: tourEnCours, ...(locale ? { locale } : {}) },
  );
}

/**
 * V4-197 (Voile psychique) — ce que font les auteurs d'une liste d'effets appliqués : infliger des dégâts à une
 * autre créature (`damage_dealt`, sujet : l'auteur du coup) et imposer une sauvegarde à une autre créature
 * (`forced_save`, sujet : celui qui agit). Pur ; l'appelant les passe à l'expiration des effets.
 */
export function evenementsDesAuteurs(
  coups: readonly { who: string; by?: string | undefined }[],
  sauvegardes: readonly { who: string }[],
  auteur: string | undefined,
): { kind: "game_event"; event: "damage_dealt" | "forced_save"; subject: string }[] {
  const soi = (who: string) => auteur !== undefined && (who === auteur || who === `entity:${auteur}`);
  const blesseurs = [...new Set(coups.flatMap(({ who, by }) => (by && by !== who ? [by] : [])))];
  return [
    ...blesseurs.map((subject) => ({ kind: "game_event" as const, event: "damage_dealt" as const, subject })),
    ...(auteur !== undefined && sauvegardes.some((x) => !soi(x.who)) ? [{ kind: "game_event" as const, event: "forced_save" as const, subject: auteur }] : []),
  ];
}

/**
 * V4-118 (H6) — sous un plafond d'exemplaires (`max_active`) : les lignes déjà posées à retirer pour que `nouveaux`
 * exemplaires de plus tiennent, les plus anciennes d'abord. `existants` : les lignes du même porteur et de la même
 * règle qui portent un plafond. Sans plafond, l'appelant rafraîchit (il retire le même effet) au lieu d'empiler.
 */
export function aRetirerSousLePlafond(existants: readonly { id: string; createdAt: string }[], nouveaux: number, plafond: number): string[] {
  const enTrop = existants.length + nouveaux - plafond;
  if (enTrop <= 0) return [];
  return [...existants].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, enTrop).map((r) => r.id);
}

/**
 * V4-118 (H6) — la ligne du sac qu'un effet fabrique (`crafted_item`) : un objet en ligne, nommé comme l'effet, non
 * porté. `id` : tiré par le serveur. `null` : l'effet ne fabrique rien.
 */
export function ligneFabriquee(e: ActiveDurableEffect, p: { id: string; ruleKey: string }) {
  if (!e.objetAFabriquer) return null;
  return { id: p.id, label: e.label, qty: 1, crafted: { rule: p.ruleKey, effect: e.effectId, ac: e.objetAFabriquer.ac, hp: e.objetAFabriquer.hp }, ...(e.objetAFabriquer.enMain ? { equipped: true, slot: "off_hand" } : {}) };
}

/** V4-118 (H6) — le sac sans les lignes fabriquées par des effets qui ont pris fin (`ids` : leurs lignes). */
export function sansLesLignesFabriquees<T extends { items: readonly { id: string }[] }>(sac: T, ids: readonly string[]): T {
  if (ids.length === 0) return sac;
  return { ...sac, items: sac.items.filter((i) => !ids.includes(i.id)) };
}
