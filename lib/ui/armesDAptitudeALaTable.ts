/**
 * V4-197 — les armes que donnent les aptitudes de sous-classe (Lames psychiques), pour l'écran de combat
 * du MJ, qui lit les fiches de règle et non la fiche dérivée. Deux vagues : la sous-classe (ses aptitudes
 * atteintes au niveau de la classe), puis le bloc de modificateurs de chacune (`weapons`). Pur.
 */
import { armesDAptitude, type ArmeDAptitudeJouable } from "@/src/core/rules/armesDAptitude";
import { budgetForTurn, ownTurnStamp, type TurnBudget } from "@/src/core/rules/turnBudget";
import { zModifiersBlockData, zSubclassFeaturesBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { BOTTES_EN_PLUS, cibleDeBotteEnPlus, type BotteEnPlus } from "@/src/core/rules/botteEnPlus";

export interface ClasseLue {
  class: { kind: string; key?: string };
  level: number;
  subclass?: { kind: string; key?: string } | null;
}
export type BlocsParCle = Record<string, readonly { blockType: string; data: unknown }[]>;

/** Les clés des sous-classes de règle du personnage, avec le niveau de leur classe. */
export function sousClassesDuPersonnage(classes: readonly ClasseLue[]): { cle: string; niveau: number }[] {
  return classes.flatMap((c) => (c.subclass?.kind === "rule" && c.subclass.key ? [{ cle: c.subclass.key, niveau: c.level }] : []));
}

/** Les aptitudes que ses sous-classes accordent à son niveau de classe. */
export function aptitudesAtteintes(sousClasses: readonly { cle: string; niveau: number }[], blocs: BlocsParCle): string[] {
  return [
    ...new Set(
      sousClasses.flatMap((s) => {
        const lu = zSubclassFeaturesBlockData.safeParse((blocs[s.cle] ?? []).find((b) => b.blockType === "subclass_features")?.data);
        return lu.success ? lu.data.features.filter((f) => f.level <= s.niveau).map((f) => f.feature) : [];
      })
    ),
  ];
}

/** Les armes que donnent ces aptitudes, telles que la fiche les joue (`aptitude:<id>`, et la seconde lame). */
export function armesDesAptitudes(cles: readonly string[], blocs: BlocsParCle): ArmeDAptitudeJouable[] {
  return armesDAptitude(
    cles.flatMap((cle) => {
      const lu = zModifiersBlockData.safeParse((blocs[cle] ?? []).find((b) => b.blockType === "modifiers")?.data);
      return lu.success && lu.data.weapons ? [{ weapons: lu.data.weapons }] : [];
    })
  );
}

/**
 * La seconde lame se joue-t-elle maintenant ? Pendant son propre tour (`tour` : la date du tour en cours, qui est
 * alors la sienne), après une attaque de l'action Attaque qui l'ouvre ce tour (`lightAttack`), comme le serveur le
 * vérifie. Hors de son tour, ou sans date : non.
 */
export function secondeLameOuverte(p: { budget: TurnBudget | undefined; sonTour: boolean; tour: string | undefined }): boolean {
  return p.sonTour && p.tour !== undefined && budgetForTurn(p.budget, p.tour).lightAttack === true;
}

/**
 * V4-197 : la même lecture pour le volet de combat d'un PJ (écran de la joueuse), qui connaît son rang et le tour
 * du combat plutôt qu'une date toute faite. Hors combat (`null`) : non.
 */
export function secondeLameOuverteAuVolet(tour: { budget: TurnBudget | null; combat: { round: number; turnIndex: number }; rang: number } | null): boolean {
  if (!tour) return false;
  return secondeLameOuverte({ budget: tour.budget ?? undefined, sonTour: tour.combat.turnIndex === tour.rang - 1, tour: ownTurnStamp(tour.combat, tour.rang - 1) });
}

/** V4-197 (Rossée de racines) : les bottes en plus que permettent ces aptitudes (cibles `weapon_mastery.extra.*` de leurs modificateurs). */
export function bottesEnPlusDesAptitudes(cles: readonly string[], blocs: BlocsParCle): BotteEnPlus[] {
  const cibles = new Set(
    cles.flatMap((cle) => {
      const lu = zModifiersBlockData.safeParse((blocs[cle] ?? []).find((b) => b.blockType === "modifiers")?.data);
      return lu.success ? lu.data.modifiers.filter((m) => typeof m.value !== "number" || m.value > 0).map((m) => m.target) : [];
    })
  );
  return BOTTES_EN_PLUS.filter((b) => cibles.has(cibleDeBotteEnPlus(b)));
}
