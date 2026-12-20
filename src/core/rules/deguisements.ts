import type { Illusion } from "./illusion";

/**
 * V4-184 (choix de l'auteur, 20 décembre 2026) — le déguisement hors combat : ce que le personnage voit d'une
 * créature déguisée, et comment il la perce. Les Présents et le wiki montrent le déguisement ; la valeur passive
 * du personnage contre le DD du déguisement le perce sans chercher, sinon un test actif.
 *
 * - **La mimique** (Changement d'aspect en objet, V4-196) : une illusion d'objet de la pièce ; la Perception passive
 *   contre son DD (15, choix du moteur de V4-196) la perce, comme une Étude réussie.
 * - **Les métamorphes en forme humanoïde** (doppelganger, guenaude nocturne, oni, succube, incube) : hors combat, le
 *   moteur les tient sous leur forme d'emprunt (choix du moteur). Le SRD ne donne aucun DD : le moteur prend
 *   10 + sa Tromperie (sa compétence de fiche, sinon son modificateur de Charisme), contre l'Intuition passive.
 *   Les lycanthropes ne sont pas concernés : leur vraie forme est humanoïde.
 *
 * Fonctions PURES.
 */

/** La facette découverte d'une créature dont le personnage a percé la vraie nature. */
export const FACETTE_NATURE = "nature";

export interface Deguisement {
  dd: number;
}

type Texte = { name: string; text: string };
interface FicheDeMetamorphe {
  creature_type?: string | null;
  abilities?: Partial<Record<"cha", number>>;
  /** La fiche du wiki (`{ Deception: 9 }`) ou celle de la règle (`[{ name: "Skill: Deception", bonus: 9 }]`). */
  skills?: Record<string, number> | readonly { name: string; bonus: number }[] | null;
  traits?: readonly Texte[];
  actions?: readonly Texte[];
}

const FORME_HUMANOIDE = /shape-shifts into (?:a |an )?(?:Small or Medium|Medium or Small|Small|Medium)[^.]*\bHumanoid\b/i;

/** Le déguisement d'une fiche de métamorphe qui prend une forme humanoïde ; `null` : pas un tel métamorphe. */
export function deguisementDe(fiche: FicheDeMetamorphe): Deguisement | null {
  const textes = [...(fiche.traits ?? []), ...(fiche.actions ?? [])];
  const change = textes.find((t) => /shape-?shift/i.test(t.name) && FORME_HUMANOIDE.test(t.text) && !/returns to its true humanoid form/i.test(t.text));
  if (!change) return null;
  const paires: [string, number][] = Array.isArray(fiche.skills) ? fiche.skills.map((x) => [x.name, x.bonus]) : Object.entries(fiche.skills ?? {});
  const tromperie = paires.find(([k]) => /^(?:skill:\s*)?(deception|tromperie)$/i.test(k.trim()))?.[1];
  const cha = Math.floor(((fiche.abilities?.cha ?? 10) - 10) / 2);
  return { dd: 10 + (tromperie ?? cha) };
}

/** Le déguisement est-il percé par cette valeur passive ? */
export function percePassivement(passive: number, deguisement: Deguisement): boolean {
  return passive >= deguisement.dd;
}

/** Ce que dit le moteur quand l'Intuition passive perce un métamorphe. */
const TYPES_FR: Record<string, string> = { fiend: "un fiélon", monstrosity: "une monstruosité", giant: "un géant", fey: "une fée", aberration: "une aberration", undead: "un mort-vivant", dragon: "un dragon" };
/** Sa vraie nature, en mots (« un fiélon sous une forme d'emprunt »). */
export function natureEnMots(type: string | null): string {
  return `${(type && TYPES_FR[type.trim().toLowerCase()]) ?? "une créature"} sous une forme d'emprunt`;
}
export function phraseDeNaturePercee(vu: string, type: string | null): string {
  return `Sans chercher, le personnage sent que ${vu} n'est pas ce qu'il paraît : ${natureEnMots(type)}.`;
}

/** Les mimiques de la pièce que la Perception passive du personnage perce (il ne les a pas encore percées). */
export function mimiquesPerceesSansChercher(ici: readonly Illusion[], pcId: string, perception: number): Illusion[] {
  return ici.filter((i) => i.engluage !== undefined && i.lanceurId !== pcId && !i.percee.includes(pcId) && perception >= i.dd);
}

/** Ce que dit le moteur d'une mimique percée sans chercher. */
export function phraseDeMimiquePercee(apparence: string): string {
  return `Sans chercher, le personnage remarque que ${apparence} n'est pas ce qu'il paraît : c'est une mimique, qui attend qu'on la touche.`;
}
