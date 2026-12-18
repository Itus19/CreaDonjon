import { z } from "zod";

/**
 * V4-196 — « Particularités du lieu » : ce que le moteur doit savoir d'une
 * page de lieu et que rien d'autre ne dit. Posé par les deux pastilles de
 * l'en-tête des pages de lieu (esquisse 4 A, choisie par l'auteur le
 * 18 décembre 2026), jamais depuis « + Bloc », et affiché par l'en-tête,
 * pas dans la liste des blocs. Public : un plan ou un cercle n'est pas un
 * secret (la table le voit).
 *
 * `other_plane` : la page est un autre plan d'existence (choix de l'auteur,
 * même jour) ; Changement de plan y mène quand la phrase la nomme.
 * `teleport_circle` : le lieu porte un cercle de téléportation permanent ;
 * l'étudier en apprend la séquence, et la Téléportation y arrive sans d100.
 */
export const zPlaceTraitsBlockData = z
  .object({
    __v: z.literal(1),
    other_plane: z.boolean(),
    teleport_circle: z.boolean(),
  })
  .strict();
export type PlaceTraitsBlockData = z.infer<typeof zPlaceTraitsBlockData>;

export const DEFAULT_PLACE_TRAITS_BLOCK_DATA: PlaceTraitsBlockData = { __v: 1, other_plane: false, teleport_circle: false };

/** Les particularités lues d'une liste de blocs déjà chargés (la page), ou les valeurs par défaut. */
export function particularitesDesBlocs(blocs: readonly { blockType: string; data: unknown }[]): PlaceTraitsBlockData {
  const b = blocs.find((x) => x.blockType === "place_traits");
  const lu = b ? zPlaceTraitsBlockData.safeParse(b.data) : null;
  return lu?.success ? lu.data : DEFAULT_PLACE_TRAITS_BLOCK_DATA;
}
