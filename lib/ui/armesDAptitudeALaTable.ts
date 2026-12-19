/**
 * V4-197 — les armes que donnent les aptitudes de sous-classe (Lames psychiques), pour l'écran de combat
 * du MJ, qui lit les fiches de règle et non la fiche dérivée. Deux vagues : la sous-classe (ses aptitudes
 * atteintes au niveau de la classe), puis le bloc de modificateurs de chacune (`weapons`). Pur.
 */
import { armesDAptitude, type ArmeDAptitudeJouable } from "@/src/core/rules/armesDAptitude";
import { zModifiersBlockData, zSubclassFeaturesBlockData } from "@/src/core/schemas/rule-blocks/blocks";

export interface ClasseLue {
  class: { kind: string; key?: string };
  level: number;
  subclass?: { kind: string; key?: string } | null;
}
type BlocsParCle = Record<string, readonly { blockType: string; data: unknown }[]>;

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
