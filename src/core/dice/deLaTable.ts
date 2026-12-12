import { z } from "zod";
import type { Rng } from "./rng";

/**
 * V4-159 — le dé de la table : une joueuse lance un vrai dé et annonce sa
 * valeur, le MJ (ou elle) la saisit. On saisit le dé seul, jamais le total :
 * le moteur ajoute les bonus, garde le plus haut à l'avantage et lance
 * lui-même les dés en plus (Bénédiction, Marque du chasseur).
 *
 * Règle 8 : un dé saisi vient d'une personne, jamais d'un modèle ; le code
 * arbitre toujours. Le dé saisi entre par la même porte que le hasard du
 * serveur (`Rng`), pour que la résolution soit exactement la même.
 */

/** Les formes de dés d'une table (d4 à d20, et le d100). */
export const FACES_DE_LA_TABLE = [4, 6, 8, 10, 12, 20, 100] as const;

export interface DeSaisi {
  faces: number;
  value: number;
}

/** Un dé saisi : une forme connue, une valeur de 1 au nombre de faces. */
export const zDeSaisi = z
  .object({
    faces: z.number().int().refine((f) => (FACES_DE_LA_TABLE as readonly number[]).includes(f), { message: "Forme de dé inconnue." }),
    value: z.number().int().min(1),
  })
  .strict()
  .refine((d) => d.value <= d.faces, { message: "La valeur dépasse le nombre de faces du dé." });

/** Les dés d'un jet : 40 au plus (un critique de Boule de feu montée au 9e niveau en lance 28). */
export const zDesDeLaTable = z.array(zDeSaisi).min(1).max(40);

export interface RngDeLaTable extends Rng {
  /** Les dés saisis effectivement pris par le jet, dans l'ordre. */
  servis(): DeSaisi[];
  /** Les dés saisis que le jet n'a pas demandés (en trop, ou d'une autre forme). */
  restants(): DeSaisi[];
}

/**
 * Un `Rng` qui sert d'abord les dés saisis, dans l'ordre, quand la forme du dé
 * demandé correspond à celle du prochain dé saisi ; sinon, et une fois les dés
 * saisis épuisés, il laisse `repli` (le hasard du serveur) lancer. Le même
 * motif que `rngRejoue` (Sort renforcé).
 */
export function rngDeLaTable(des: readonly DeSaisi[], repli: Rng): RngDeLaTable {
  const file = [...des];
  const servis: DeSaisi[] = [];
  return {
    nextInt(maxExclusive: number) {
      const prochain = file[0];
      if (prochain && prochain.faces === maxExclusive) {
        file.shift();
        servis.push(prochain);
        return prochain.value - 1;
      }
      return repli.nextInt(maxExclusive);
    },
    servis: () => [...servis],
    restants: () => [...file],
  };
}

/** « d20 : 14 » ou « d8 : 3, 6 » : les dés saisis, groupés par forme, pour le journal. */
export function decrireDesSaisis(des: readonly DeSaisi[]): string {
  const parForme = new Map<number, number[]>();
  for (const d of des) parForme.set(d.faces, [...(parForme.get(d.faces) ?? []), d.value]);
  return [...parForme].map(([faces, valeurs]) => `d${faces} : ${valeurs.join(", ")}`).join(" ; ");
}
