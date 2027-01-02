import type { SpellCastingTime } from "../schemas/rule-blocks/spellBlocks";
import type { BlockReference } from "../schemas/blocks/reference";

/**
 * Le personnage peut-il lancer ce sort ? Un sort connu (bloc `spellcasting`),
 * ou un sort qu'une aptitude lui accorde (`sheet.grantedSpells`, V3.1-118 :
 * sorts toujours préparés d'une sous-classe), qui n'a pas à figurer parmi les
 * connus. Pur.
 */
export function canCastSpell(
  known: readonly { ref: BlockReference }[] | undefined,
  granted: readonly { key: string }[],
  spellKey: string
): boolean {
  return (known ?? []).some((k) => k.ref.kind === "rule" && k.ref.key === spellKey) || granted.some((g) => g.key === spellKey);
}

/** V5-34, V5-35 : l'origine d'un sort que prête un dieu ou une puissance : il se lance, mais personne ne l'a appris. */
export const ORIGINE_PRIERE = "prayer";
/** Les sorts de règles que cette personne sait vraiment, sorts prêtés exclus. */
export const sortsAppris = (known: readonly { ref: BlockReference; origin?: string | undefined }[] | undefined): string[] =>
  [...new Set((known ?? []).flatMap((k) => (k.ref.kind === "rule" && k.origin !== ORIGINE_PRIERE ? [k.ref.key] : [])))];

/**
 * V3.2-219 — la phrase demande-t-elle un rituel ? « en rituel »,
 * « rituellement », « comme un rituel ». Le choix vient du joueur, jamais du
 * moteur : un rituel coûte dix minutes, un emplacement coûte un emplacement.
 */
export function ritualRequested(texte: string): boolean {
  return /\b(en|comme un|sous forme de) rituel\b|\brituellement\b|\bas a ritual\b/i.test(texte.normalize("NFD").replace(/[̀-ͯ]/g, ""));
}

export type SlotCastRefusal = "not_prepared" | "not_a_ritual";

/**
 * V3.2-219 — un sort de niveau 1+ part-il, et comment ?
 * - **Préparé** : avec un emplacement. Seul un sort du grimoire (`origin:
 *   "spellbook"`) doit être préparé ; un sort de classe, de don, une fiche
 *   sans liste de préparés (écrite avant ce ticket) partent comme avant.
 * - **En rituel** (demandé par la phrase) : le sort porte l'étiquette Rituel,
 *   et il est préparé — ou, avec Savoir rituel, simplement au grimoire.
 *   Aucun emplacement, dix minutes de plus (`castingMinutes`).
 * Un sort mineur part toujours ; il n'est jamais un rituel.
 */
export function slotCastMode(p: {
  spellcasting: { known: readonly { ref: BlockReference; origin: string }[]; prepared: readonly string[] } | undefined;
  key: string;
  spellLevel: number;
  ritualTag: boolean;
  ritualAdept: boolean;
  wantsRitual: boolean;
}): { ok: true; ritual: boolean } | { ok: false; reason: SlotCastRefusal } {
  if (p.wantsRitual && (p.spellLevel <= 0 || !p.ritualTag)) return { ok: false, reason: "not_a_ritual" };
  if (p.spellLevel <= 0) return { ok: true, ritual: false };
  const auGrimoire = p.spellcasting?.known.find((k) => k.ref.kind === "rule" && k.ref.key === p.key)?.origin === "spellbook";
  const prepare = lancableParEmplacement(p.spellcasting, p.key);
  if (p.wantsRitual) return prepare || (p.ritualAdept && auGrimoire) ? { ok: true, ritual: true } : { ok: false, reason: "not_prepared" };
  return prepare ? { ok: true, ritual: false } : { ok: false, reason: "not_prepared" };
}

/**
 * V3.2-219 — le sort part-il par emplacement sans autre condition ? Oui,
 * sauf un sort du grimoire qui n'est pas préparé (une fiche sans liste de
 * préparés, écrite avant ce ticket, part comme avant). Sert aussi aux sorts
 * de réaction (Bouclier, `rollWindows.ts`).
 */
export function lancableParEmplacement(spellcasting: { known: readonly { ref: BlockReference; origin: string }[]; prepared: readonly string[] } | undefined, key: string): boolean {
  const auGrimoire = spellcasting?.known.find((k) => k.ref.kind === "rule" && k.ref.key === key)?.origin === "spellbook";
  return !auGrimoire || (spellcasting?.prepared.length ?? 0) === 0 || (spellcasting?.prepared.includes(key) ?? false);
}

/** V3.2-219 — le temps d'incantation en minutes de jeu (une action : 0), dix de plus pour un rituel. */
export function castingMinutes(castingTime: SpellCastingTime, ritual: boolean): number {
  const base = castingTime.unit === "minute" ? castingTime.amount : castingTime.unit === "hour" ? castingTime.amount * 60 : 0;
  return base + (ritual ? 10 : 0);
}
