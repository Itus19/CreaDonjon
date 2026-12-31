import { zDungeonBlockData } from "../../../schemas/blocks/dungeon";
import type { LieuDAventure } from "../lieuxAventure";

/** V4-359 : ce que le MJ a fixé sur la page du lieu (bloc « Donjon ») l'emporte sur l'histoire. Module PUR. */
export function avecLaMainDuMj(lieu: LieuDAventure, blocs: readonly { block_type: string; data: unknown }[]): LieuDAventure {
  const ecrit = blocs.find((b) => b.block_type === "dungeon");
  if (!ecrit) return lieu;
  const lu = zDungeonBlockData.safeParse(ecrit.data);
  if (!lu.success) console.warn("Bloc « Donjon » illisible, ignoré");
  return lu.success ? { ...lieu, main: lu.data } : lieu;
}
