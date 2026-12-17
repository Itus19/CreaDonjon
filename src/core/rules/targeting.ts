import { abilityModifier, advanceTurn, retreatTurn, type CombatTurnState } from "./combat";

/**
 * V3.1-105 (ADR 0042) — les décisions du cœur de résolution, sans base ni dé.
 * Le service `targetedRoll.ts` lance (règle 8), ce module tranche.
 */

export type AttackVerdict = "hit" | "miss";

/**
 * Règles 2024 : le total contre la CA, mais un 20 naturel touche toujours et
 * un 1 naturel rate toujours. Sans CA connue, aucun verdict n'est inventé :
 * la table tranche.
 */
export function attackVerdict(
  roll: { total: number; isCritical: boolean; isCriticalFail: boolean },
  ac: number | null
): AttackVerdict | null {
  if (ac === null) return null;
  if (roll.isCritical) return "hit";
  if (roll.isCriticalFail) return "miss";
  return roll.total >= ac ? "hit" : "miss";
}

/** Ce que le bloc `effects` d'un sort dit d'une sauvegarde réussie (« half », « Moitié des dégâts »…). */
function halvesOnSuccess(effectOnSuccess: string | undefined): boolean {
  return effectOnSuccess !== undefined && /half|moiti/i.test(effectOnSuccess);
}

/** Dégâts d'un sort à sauvegarde : tous sur un échec ; la moitié (arrondie à l'inférieur) ou rien sur une réussite. */
export function damageAfterSave(total: number, passed: boolean, effectOnSuccess: string | undefined): number {
  if (!passed) return total;
  return halvesOnSuccess(effectOnSuccess) ? Math.floor(total / 2) : 0;
}

/** Bonus de sauvegarde d'une créature : la sauvegarde maîtrisée de son bloc, sinon le modificateur de la caractéristique. */
export function monsterSaveBonus(
  block: { abilities: Record<string, number>; saving_throws?: { ability: string; bonus: number }[] },
  ability: string
): number {
  const key = ability.toLowerCase();
  const proficient = block.saving_throws?.find((s) => s.ability.toLowerCase() === key);
  if (proficient) return proficient.bonus;
  const score = block.abilities[key];
  return typeof score === "number" ? abilityModifier(score) : 0;
}

/**
 * Hors de l'initiative : une créature (pas un PJ) tombée à 0 PV. Rien n'est
 * stocké (règle 16) : elle reste dans la liste, le MJ peut la soigner, et le
 * passage de tour la saute. Un PJ à 0 PV garde son tour (jets contre la mort).
 */
export function isOutOfFight(participant: { isPc: boolean; hpCurrent: number | null; hpMax: number | null }): boolean {
  if (participant.isPc || participant.hpCurrent === null || participant.hpMax === null) return false;
  return participant.hpCurrent <= 0;
}

/** Applique `step` jusqu'à tomber sur un participant encore en combat ; tout le monde hors de combat : un seul pas, comme avant. */
function stepSkipping(
  state: CombatTurnState,
  out: readonly boolean[],
  step: (s: CombatTurnState, count: number) => CombatTurnState
): CombatTurnState {
  const count = out.length;
  const first = step(state, count);
  if (out.every(Boolean)) return first;
  let next = first;
  for (let guard = 0; guard < count && out[next.turnIndex]; guard++) {
    const moved = step(next, count);
    if (moved.round === next.round && moved.turnIndex === next.turnIndex) break; // début du combat : on ne recule plus
    next = moved;
  }
  return next;
}

/** Tour suivant dans l'ordre trié, en sautant les créatures hors de combat (`out[i]` pour le i-ème de l'ordre). */
export function advanceTurnSkipping(state: CombatTurnState, out: readonly boolean[]): CombatTurnState {
  return stepSkipping(state, out, advanceTurn);
}

/** Tour précédent, même saut. */
export function retreatTurnSkipping(state: CombatTurnState, out: readonly boolean[]): CombatTurnState {
  return stepSkipping(state, out, retreatTurn);
}

/**
 * V4-107 — un objet de sort sur le plan (l'Arme spirituelle) : la ligne qu'un
 * sort pose en se convoquant lui-même (`rule_key` = `source_rule_key`), pas
 * une créature. Rien de plus n'est stocké : la règle se lit sur la ligne.
 * Fidèle au texte : on ne peut pas la cibler, elle n'a ni tour ni PV, elle ne
 * provoque ni ne fait d'attaque d'opportunité ; elle tombe avec l'effet du sort.
 */
export function estObjetDeSort(ligne: { summoned_by: string | null; rule_key: string | null; source_rule_key: string | null }): boolean {
  return Boolean(ligne.summoned_by) && Boolean(ligne.rule_key) && ligne.rule_key === ligne.source_rule_key;
}

/**
 * V4-107 — l'objet de sort qu'un lanceur a posé par cette règle (la frappe de
 * l'Arme spirituelle se mesure depuis lui) ; le plus récent s'il y en a deux.
 */
export function objetDeSortDe<T extends { id: string; summoned_by: string | null; rule_key: string | null; source_rule_key: string | null }>(
  lignes: readonly T[],
  lanceurId: string,
  ruleKey: string,
): T | null {
  const siens = lignes.filter((l) => estObjetDeSort(l) && l.summoned_by === lanceurId && l.rule_key === ruleKey);
  return siens.length > 0 ? siens[siens.length - 1] : null;
}

/**
 * V4-107 — ce qu'un objet de sort peut parcourir (Arme spirituelle : posée à
 * 18 m au plus du lanceur au tour où il la lance, puis 6 m par tour du
 * lanceur). Un objet absent de la liste n'est pas compté (le MJ tranche).
 */
export const DEPLACEMENT_DES_OBJETS_DE_SORT: Readonly<Record<string, { placement: number; parTour: number }>> = {
  "spiritual-weapon": { placement: 18, parTour: 6 },
  // V4-167 : le Cube du Sanctuaire de dame Nature, posé à 36 m, déplacé de 18 m par une action Bonus.
  "land-natures-sanctuary": { placement: 36, parTour: 18 },
  // V4-193 : la meute d'Invocation d'animaux, posée à 18 m, déplacée de 9 m quand le lanceur se déplace ; elle frappe qui elle approche.
  "conjure-animals": { placement: 18, parTour: 9 },
  // V4-132 : les objets posés (chausse-trappes, billes, piège à mâchoires) : à portée de main, puis immobiles.
  caltrops: { placement: 1.5, parTour: 0 },
  "ball-bearings": { placement: 3, parTour: 0 },
  "hunting-trap": { placement: 1.5, parTour: 0 },
  // SRD 5.1 : le sac de billes a sa propre clé.
  "ball-bearings-bag-of-1000": { placement: 3, parTour: 0 },
};

/** La clé de `turn_usage.once` posée sur l'objet au lancer : la date du tour du lanceur où il apparaît. */
export const CLE_PLACEMENT_OBJET = "spell_object:placement";

/** Les mètres permis ce tour-ci à l'objet : la pose au tour du lancer, le pas ensuite ; `null` : non compté. */
export function vitesseDeLObjetDeSort(ruleKey: string | null, once: Readonly<Record<string, string>>, tourDuLanceur: string): number | null {
  const d = ruleKey ? DEPLACEMENT_DES_OBJETS_DE_SORT[ruleKey] : undefined;
  if (!d) return null;
  return once[CLE_PLACEMENT_OBJET] === tourDuLanceur ? d.placement : d.parTour;
}
