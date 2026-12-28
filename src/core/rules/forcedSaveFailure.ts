import type { ForcedSaveFailuresBlockData } from "../schemas/rule-blocks/blocks";
import { zStoredEffectPayload } from "./durableEffects";
import { perceptionConditions } from "./perception";
import { distance, type Point } from "./geometry";

/**
 * V3.1-207 — une sauvegarde qui échoue d'office : « une créature Charmée par
 * vous rate automatiquement son jet de sauvegarde contre toute injonction que
 * vous lancez » (Mante de majesté). Pur. Les états de la cible viennent avec
 * leur source (l'effet actif qui les pose, ADR 0073) ; une source inconnue ne
 * suffit pas quand la règle exige qu'elle soit la lanceuse.
 */
export interface SaveAgainstSpell {
  spellKey: string;
  casterId: string;
  targetConditions: readonly { key: string; sourceId: string | null }[];
  /** V4-197 : les effets qui durent sur la lanceuse (leurs `id`). */
  casterEffects?: readonly string[];
  /** V4-197 : les règles de la lanceuse dont l'aura couvre la cible, une adversaire (établi par le serveur, sur le plan ou à la main). */
  withinAurasOf?: readonly string[];
  /** V4-197 : la sauvegarde vient d'une option de Conduit divin, pas d'un sort (`spellKey` est alors l'activation). */
  channelDivinity?: boolean;
  /** V4-197 (Fragilisation occulte) : les effets qui durent sur la cible, avec leur source (`effetsAvecSource`). */
  targetEffects?: readonly { effectId: string; source: string }[];
  /** V4-197 (Auréole) : les types de dégâts du sort (`typesDeDegatsDuSort`) ; inconnus, une règle qui en demande ne joue pas. */
  spellDamageTypes?: readonly string[];
}

/** V4-197 — les types de dégâts qu'un bloc d'effets peut infliger (effets, branches et variantes), sans doublon. */
export function typesDeDegatsDuSort(bloc: unknown): string[] {
  const vus = new Set<string>();
  const parcourir = (x: unknown): void => {
    if (Array.isArray(x)) x.forEach(parcourir);
    else if (x && typeof x === "object") {
      const o = x as Record<string, unknown>;
      if ((o.action === "deal_damage" || o.op === "add_damage") && typeof o.damage_type === "string") vus.add(o.damage_type);
      Object.values(o).forEach(parcourir);
    }
  };
  parcourir(bloc);
  return [...vus];
}

/** Une règle s'applique-t-elle à cette sauvegarde ? Toutes ses conditions doivent tenir. */
function sApplique(r: ForcedSaveFailuresBlockData["failures"][number], save: SaveAgainstSpell & { casterConditions?: readonly string[] }): boolean {
  // V4-197 : une option de Conduit divin n'est touchée que par une règle qui le dit ; elle n'a pas de liste de sorts.
  if (save.channelDivinity) {
    if (!r.channel_divinity) return false;
    // V4-197 (Auréole) : une règle qui nomme ses activations ne vaut que pour elles.
    if (r.spells && !r.spells.includes(save.spellKey)) return false;
  } else {
    // Avec `channel_divinity`, `spells` nomme des activations : la règle ne vaut alors pas pour les sorts.
    if (r.spells && (r.channel_divinity || !r.spells.includes(save.spellKey))) return false;
    if (r.spell_damage_types && !r.spell_damage_types.some((t) => (save.spellDamageTypes ?? []).includes(t))) return false;
  }
  if (r.caster_effect !== undefined && !(save.casterEffects ?? []).includes(r.caster_effect)) return false;
  if (r.within_own_aura !== undefined && !(save.withinAurasOf ?? []).includes(r.within_own_aura)) return false;
  if (r.target_condition !== undefined && !save.targetConditions.some((c) => c.key === r.target_condition && (!r.imposed_by_caster || c.sourceId === save.casterId))) return false;
  if (r.caster_condition !== undefined && !(save.casterConditions ?? []).includes(r.caster_condition)) return false;
  if (r.target_effect !== undefined && !(save.targetEffects ?? []).some((e) => e.effectId === r.target_effect && e.source === save.casterId)) return false;
  return true;
}

export function saveAutomaticallyFails(rules: ForcedSaveFailuresBlockData["failures"], save: SaveAgainstSpell): boolean {
  return saveRuleOutcome(rules, { ...save, casterConditions: [] }) === "fail";
}

/**
 * V3.1-191 — ce que les règles de la lanceuse font à une sauvegarde contre son
 * sort : échec d'office (Mante de majesté), désavantage (Embuscade magique :
 * la lanceuse est Invisible), ou rien. L'échec l'emporte sur le désavantage.
 */
export function saveRuleOutcome(
  rules: ForcedSaveFailuresBlockData["failures"],
  save: SaveAgainstSpell & { casterConditions: readonly string[] }
): "fail" | "disadvantage" | null {
  const appliquees = rules.filter((r) => sApplique(r, save));
  if (appliquees.some((r) => (r.outcome ?? "fail") === "fail")) return "fail";
  return appliquees.length > 0 ? "disadvantage" : null;
}

/**
 * Les états d'une cible, chacun avec la source de l'effet qui le pose
 * (`payload.source` d'un effet de règle, ADR 0073). Un état sans effet qui le
 * porte (posé à la main) a une source inconnue. Un effet mal formé ne donne
 * aucune source, sans faire tomber la lecture.
 */
export function conditionsWithSource(
  conditions: readonly string[],
  effects: readonly { payload: unknown }[]
): { key: string; sourceId: string | null }[] {
  const sources = new Map<string, string>();
  for (const e of effects) {
    const p = zStoredEffectPayload.safeParse(e.payload);
    if (!p.success) continue;
    for (const c of p.data.conditions) if (!sources.has(c)) sources.set(c, p.data.source);
  }
  return conditions.map((key) => ({ key, sourceId: sources.get(key) ?? null }));
}

/**
 * V4-197 (Fragilisation occulte) — les effets qui durent d'une créature, chacun avec sa source (`payload.source`).
 * Un effet mal formé est ignoré, sans faire tomber la lecture.
 */
export function effetsAvecSource(effects: readonly { payload: unknown }[]): { effectId: string; source: string }[] {
  return effects.flatMap((e) => {
    const p = zStoredEffectPayload.safeParse(e.payload);
    return p.success ? [{ effectId: p.data.effectId, source: p.data.source }] : [];
  });
}

/**
 * V3.1-199 — la créature est-elle charmée PAR l'une de ces clés (la cible
 * qu'elle vise : son entité ou son instance de combat) ? En règle, un charmé
 * ne peut pas attaquer celle qui le charme ; le moteur le signale, le MJ
 * tranche. Un Charmé posé à la main (source inconnue) ne dit rien.
 */
export function isCharmedBy(conditions: readonly string[], effects: readonly { payload: unknown }[], cibleIds: readonly string[]): boolean {
  return conditionsWithSource(conditions, effects).some((c) => c.key === "charmed" && c.sourceId !== null && cibleIds.includes(c.sourceId));
}

/**
 * V4-197 — les états de la lanceuse tels que les lisent les règles : Cachée
 * (Se cacher, règles 2024) donne l'état Invisible, comme à l'attaque. Lus au
 * lancer, avant que lancer le sort ne fasse tomber l'Invisibilité : c'est ce
 * qui tient l'Embuscade magique « pendant ce tour ».
 */
/** V4-197 (Embuscade magique) : la clé « une fois » qui garde, pour le tour, l'état de la lanceuse au lancer de ce sort. */
const cleDEtatAuLancer = (spellKey: string, etat: string) => `etat-au-lancer:${spellKey}:${etat}`;
const gardeePourLeTour = (r: ForcedSaveFailuresBlockData["failures"][number], spellKey: string): r is typeof r & { caster_condition: string } =>
  r.for_the_turn === true && r.caster_condition !== undefined && !r.channel_divinity && (!r.spells || r.spells.includes(spellKey));

/**
 * V4-197 (Embuscade magique) — « désavantagée contre ce sort pendant ce tour » : au lancer, les états de la lanceuse
 * qu'une règle `for_the_turn` demande, en clés à dater du tour (le sort fait ensuite tomber l'Invisibilité, la
 * sauvegarde suivante du même tour les relit par `etatsTenusDuLancer`).
 */
export function clesDesEtatsAuLancer(rules: ForcedSaveFailuresBlockData["failures"], spellKey: string, casterConditions: readonly string[]): string[] {
  const etats = new Set(rules.filter((r) => gardeePourLeTour(r, spellKey)).map((r) => r.caster_condition!));
  return [...etats].filter((e) => casterConditions.includes(e)).map((e) => cleDEtatAuLancer(spellKey, e));
}

/** V4-197 (Embuscade magique) — les états gardés au lancer de ce sort, s'ils datent de ce tour (`stamp`, celui de la lanceuse). */
export function etatsTenusDuLancer(rules: ForcedSaveFailuresBlockData["failures"], spellKey: string, once: Readonly<Record<string, string>>, stamp: string): string[] {
  const etats = new Set(rules.filter((r) => gardeePourLeTour(r, spellKey)).map((r) => r.caster_condition!));
  return [...etats].filter((e) => once[cleDEtatAuLancer(spellKey, e)] === stamp);
}

export function etatsDeLaLanceuse(conditions: readonly string[]): string[] {
  return [...new Set(perceptionConditions(conditions).map((c) => (c === "hidden" ? "invisible" : c)))];
}

/**
 * V4-197 (Adversité diminuée) — les règles de la lanceuse que nomment ses règles de sauvegarde
 * (`within_own_aura`) et dont l'aura couvre cette cible : une adversaire, posée à son rayon ou moins
 * (retouches comprises, l'Expansion d'aura), ou dite dans l'aura par le MJ quand l'une des deux n'est pas posée.
 */
export function aurasDeLaLanceuseSur(p: {
  regles: ForcedSaveFailuresBlockData["failures"];
  aptitudes: readonly { key: string; auras?: readonly { radius: number }[] }[];
  lanceuse: { id: string; pos: Point | null; team: string };
  cible: { pos: Point | null; team: string; declared?: readonly string[] };
}): string[] {
  if (p.cible.team === p.lanceuse.team) return [];
  const voulues = new Set(p.regles.flatMap((r) => (r.within_own_aura ? [r.within_own_aura] : [])));
  return [...voulues].filter((cle) => {
    const rayon = p.aptitudes.find((f) => f.key === cle)?.auras?.[0]?.radius;
    if (rayon === undefined) return false;
    if (p.lanceuse.pos === null || p.cible.pos === null) return (p.cible.declared ?? []).includes(p.lanceuse.id);
    return distance(p.lanceuse.pos, p.cible.pos) <= rayon + 1e-9;
  });
}
