import type { ActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import type { ChoicesBlockData } from "@/src/core/schemas/rule-blocks/choices";
import { ACTIVATION_ROLLS, GESTURES_ON_ANOTHER_CREATURE, ROLL_GESTURES, zRollOption, type RollGesture, type RollOption, type RollOptionRoll } from "@/src/core/schemas/rule-blocks/rollOptions";
import type { BlocDeFiche } from "@/src/core/rules/editeurDeFiche";

/**
 * V4-211 (ADR 0188) — ce que l'éditeur du bloc `roll_options` calcule : changer ce qu'une option demande
 * enlève ce qui n'y a plus de sens, pour que la saisie reste valide sans que personne ait à y penser.
 */

/** La distance proposée quand un geste désigne une autre créature (Briseur de hordes). */
const DISTANCE_PAR_DEFAUT_M = 1.5;

export const jetsPermis = (asks: RollOption["asks"]): readonly RollOptionRoll[] => (asks.kind === "gesture" ? ROLL_GESTURES[asks.gesture] : ACTIVATION_ROLLS);

const DEGATS: readonly RollOptionRoll[] = ["weapon_damage", "unarmed_damage"];
const SORTS: readonly RollOptionRoll[] = ["spell_attack", "spell_save", "spell_effect", "heal", "spell_attack_missed"];

/** « Après un geste » ne vaut qu'aux dégâts, un filtre de sort que pour un sort : ce qui ne vaut plus s'enlève. */
export const seulementAuxDegats = (o: Pick<RollOption, "rolls">): boolean => o.rolls.length > 0 && o.rolls.every((r) => DEGATS.includes(r));
export const seulementAuxSorts = (o: Pick<RollOption, "rolls">): boolean => o.rolls.length > 0 && o.rolls.every((r) => SORTS.includes(r));

function coherente(o: RollOption): RollOption {
  const s: RollOption = { ...o };
  if (!seulementAuxDegats(s)) delete s.after;
  if (!seulementAuxSorts(s)) delete s.spell;
  const autre = s.asks.kind === "gesture" && GESTURES_ON_ANOTHER_CREATURE.includes(s.asks.gesture);
  if (!autre) delete s.other_creature_m;
  else s.other_creature_m ??= DISTANCE_PAR_DEFAUT_M;
  return s;
}

/** L'option demande autre chose : ses jets se réduisent à ceux où cela se joue, ou prennent le premier. */
export function avecDemande(o: RollOption, asks: RollOption["asks"]): RollOption {
  const permis = jetsPermis(asks);
  const gardes = o.rolls.filter((r) => permis.includes(r));
  return coherente({ ...o, asks, rolls: gardes.length > 0 ? gardes : [permis[0]!] });
}

export function avecJet(o: RollOption, roll: RollOptionRoll): RollOption {
  return coherente({ ...o, rolls: o.rolls.includes(roll) ? o.rolls.filter((r) => r !== roll) : [...o.rolls, roll] });
}

/** Les bornes de niveau d'un sort ; les autres filtres (école, sorts nommés) se gardent. */
export function avecNiveaux(o: RollOption, bornes: { min_level?: number | undefined; max_level?: number | undefined }): RollOption {
  const { min_level, max_level, ...reste } = { ...o.spell, ...bornes };
  const spell = { ...reste, ...(min_level !== undefined ? { min_level } : {}), ...(max_level !== undefined ? { max_level } : {}) };
  const s: RollOption = { ...o };
  if (Object.keys(spell).length === 0) delete s.spell;
  else s.spell = spell;
  return s;
}

/** Une option neuve : elle joue la première utilisation de la fiche s'il y en a une, sinon le premier geste du moteur. */
export function optionNeuve(options: readonly RollOption[], activations: readonly { id: string }[]): RollOption {
  let n = options.length + 1;
  while (options.some((o) => o.id === `option-${n}`)) n++;
  const premiere = activations[0];
  return {
    id: `option-${n}`,
    label: { fr: "" },
    rolls: ["weapon_attack"],
    asks: premiere ? { kind: "activation", activation: premiere.id } : { kind: "gesture", gesture: "reckless" },
  };
}

/** Les utilisations déclarées par la fiche en cours de saisie. */
export function utilisationsDeLaFiche(blocs: readonly BlocDeFiche[]): { id: string; label: string }[] {
  const d = blocs.find((b) => b.block_type === "activation")?.data as ActivationBlockData | null | undefined;
  return (d?.activations ?? []).map((a) => ({ id: a.id, label: a.label.fr ?? a.id }));
}

/** Les réponses des choix à options de la fiche (« Proie du chasseur » : Briseur de hordes, Tueur de colosses). */
export function reponsesDeLaFiche(blocs: readonly BlocDeFiche[]): { id: string; label: string }[] {
  const d = blocs.find((b) => b.block_type === "choices")?.data as ChoicesBlockData | null | undefined;
  return (d?.grants ?? []).flatMap((g) => (g.from.kind === "option" ? g.from.options.map((o) => ({ id: o.id, label: o.label.fr ?? o.id })) : []));
}

export type ErreurDOption = "sansNom" | "sansJet" | "utilisationInconnue" | "invalide";

/** Ce qui empêche ces options d'être enregistrées ou jouées. */
export function erreursDesOptions(options: readonly RollOption[], activations: readonly { id: string }[]): ErreurDOption[] {
  const erreurs = new Set<ErreurDOption>();
  for (const o of options) {
    const asks = o.asks;
    if (!o.label.fr?.trim()) erreurs.add("sansNom");
    else if (o.rolls.length === 0) erreurs.add("sansJet");
    else if (asks.kind === "activation" && !activations.some((a) => a.id === asks.activation)) erreurs.add("utilisationInconnue");
    else if (!zRollOption.safeParse(o).success) erreurs.add("invalide");
  }
  return [...erreurs];
}

export const GESTES: readonly RollGesture[] = Object.keys(ROLL_GESTURES) as RollGesture[];
