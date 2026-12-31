import type { ActionsBlockData, LegendaryActionsBlockData, StatBlockBlockData } from "../schemas/rule-blocks";
import type { DangerDUneCreature } from "../schemas/rule-blocks/blocks";
import { actionDeFiche } from "./actionDeCreature";
import { moyenneSauvegarde, npcSaveActionFromAction } from "./actionsDeSauvegarde";
import { attaquesDeLaFiche, sequenceDeMultiattaque, type Multiattack } from "./multiattaque";
import { moyenneDegats, type NpcAttack } from "./npcRolls";
import { monsterSaveBonus } from "./targeting";

/**
 * V5-43 (`specs/regles-sans-classes.md` §6 et §9) — un bloc du SRD face à un
 * personnage sans classe. Le bloc sert tel quel (règle 18) : à la lecture, ses
 * sauvegardes se rabattent sur les quatre compétences de fond, et son danger
 * se dit par ses nombres, comparés au personnage, jamais par un niveau.
 */

const DE_VOLONTE = ["int", "wis", "cha"] as const;

/** Volonté vaut la meilleure des trois ; Puissance, Réflexes et Vigueur sont déjà Force, Dextérité et Constitution. */
export function sauvegardesDeFond(bloc: StatBlockBlockData): StatBlockBlockData {
  const volonte = Math.max(...DE_VOLONTE.map((a) => monsterSaveBonus(bloc, a)));
  const autres = (bloc.saving_throws ?? []).filter((s) => !(DE_VOLONTE as readonly string[]).includes(s.ability.toLowerCase()));
  return { ...bloc, saving_throws: [...autres, ...DE_VOLONTE.map((ability) => ({ ability, bonus: volonte }))] };
}

/** Ce qu'un camp vaut au combat : le bonus de son attaque et ses dégâts par round si tout touche. */
export interface NombresDeCombat {
  pv: number;
  ca: number;
  attaque: number;
  degatsParRound: number;
}

/** Un combat type de trois rounds, l'étalon du Guide du maître : une capacité à sauvegarde y sert une fois. */
const ROUNDS_TYPES = 3;
/** Une zone ou un souffle rend la moitié sur une réussite : trois quarts de ses dégâts en moyenne. */
const PART_D_UNE_SAUVEGARDE = 0.75;

/** Le round d'attaques le plus fort que ces attaques permettent. */
export function roundDAttaques(attaques: readonly NpcAttack[], multiattaque: Multiattack | null): NpcAttack[] {
  const suite = multiattaque ? sequenceDeMultiattaque(multiattaque, attaques, () => true) : [];
  if (suite.length > 0) return suite;
  const meilleure = [...attaques].sort((a, b) => moyenneDegats(b) - moyenneDegats(a))[0];
  return meilleure ? [meilleure] : [];
}

/** Le danger d'une créature, calculé des nombres de son bloc. */
export function nombresDeLaCreature(bloc: Pick<StatBlockBlockData, "hit_points" | "armor_class">, actions: ActionsBlockData | undefined, legendaires?: LegendaryActionsBlockData): NombresDeCombat {
  const lues = (actions?.actions ?? []).map(actionDeFiche);
  const { attaques, multiattaque } = attaquesDeLaFiche(lues);
  const round = roundDAttaques(attaques, multiattaque);
  const parRound = round.reduce((s, a) => s + moyenneDegats(a), 0);
  const zone = Math.max(0, ...lues.map((a) => npcSaveActionFromAction(a)).map((s) => (s ? moyenneSauvegarde(s) * PART_D_UNE_SAUVEGARDE : 0)));
  // Ses actions légendaires : sa meilleure frappe parmi elles, autant de fois qu'elle en a.
  const frappes = attaquesDeLaFiche((legendaires?.actions ?? []).map(actionDeFiche)).attaques.map(moyenneDegats);
  const enPlus = frappes.length > 0 ? Math.max(...frappes) * (legendaires?.uses?.count ?? 1) : 0;
  const moyen = zone > parRound ? (zone + parRound * (ROUNDS_TYPES - 1)) / ROUNDS_TYPES : parRound;
  return { pv: bloc.hit_points, ca: bloc.armor_class, attaque: Math.max(0, ...round.map((a) => a.attackBonus)), degatsParRound: Math.round(moyen + enPlus) };
}

/** La part des jets d'attaque qui touchent : un 1 rate toujours, un 20 touche toujours. */
export const chanceDeToucher = (attaque: number, ca: number): number => Math.min(0.95, Math.max(0.05, (21 + attaque - ca) / 20));

/** Le nombre de rounds qu'il faut à `attaquant` pour coucher ce total de points de vie ; `Infinity` s'il ne blesse pas. */
const roundsPourCoucher = (attaquants: readonly NombresDeCombat[], cible: { pv: number; ca: number }): number => {
  const parRound = attaquants.reduce((s, a) => s + a.degatsParRound * chanceDeToucher(a.attaque, cible.ca), 0);
  return parRound > 0 ? cible.pv / parRound : Infinity;
};

export type Danger = NonNullable<DangerDUneCreature["face"]>["danger"];

/** Combien de fois plus longtemps que la créature le groupe tiendrait : les cinq crans, symétriques autour de l'égalité *(à régler)*. */
const CRANS: readonly { auMoins: number; danger: Danger }[] = [
  { auMoins: 4, danger: "harmless" },
  { auMoins: 1.5, danger: "easy" },
  { auMoins: 1 / 1.5, danger: "even" },
  { auMoins: 1 / 4, danger: "dangerous" },
];

/** La créature en face de ces personnages ; `null` sans personnage. */
export function dangerFace(creature: NombresDeCombat, personnages: readonly NombresDeCombat[]): { danger: Danger; tombeEn: number | null; faitTomberEn: number | null } | null {
  if (personnages.length === 0) return null;
  const tombeEn = roundsPourCoucher(personnages, creature);
  const ca = personnages.reduce((s, p) => s + p.ca, 0) / personnages.length;
  const faitTomberEn = roundsPourCoucher([creature], { pv: personnages.reduce((s, p) => s + p.pv, 0), ca });
  // Aucun des deux ne blesse l'autre : personne ne risque rien.
  const danger = faitTomberEn === Infinity ? "harmless" : (CRANS.find((c) => faitTomberEn / tombeEn >= c.auMoins)?.danger ?? "deadly");
  const rounds = (n: number) => (n === Infinity ? null : Math.max(1, Math.ceil(n)));
  return { danger, tombeEn: rounds(tombeEn), faitTomberEn: rounds(faitTomberEn) };
}

/** Le bloc tel que les règles sans classes le lisent : sauvegardes rabattues, danger en nombres. Une copie : la fiche n'est pas touchée. */
export function blocSansClasse(bloc: StatBlockBlockData, actions: ActionsBlockData | undefined, legendaires?: LegendaryActionsBlockData): StatBlockBlockData {
  const n = nombresDeLaCreature(bloc, actions, legendaires);
  return { ...sauvegardesDeFond(bloc), danger: { attack: n.attaque, damage_per_round: n.degatsParRound } };
}
