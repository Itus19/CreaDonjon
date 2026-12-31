import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { direLeGroupeDIci, nomPropreDuGroupe } from "@/src/core/fonctions/paroleDePouvoir";
import { direLaLoi, NOM_DU_DEGRE } from "@/src/core/worldgen/direLaContestation";
import type { ColereAttendue } from "@/src/core/fonctions/tableau";
import type { Loi } from "@/src/core/worldgen/lois";

/** V4-300 (`specs/societes.md` §12.10) — les mots du tableau d'un pouvoir : des noms courts, pour des colonnes étroites. */

const maj = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** « Gens qui travaillent », « Conseil de ville » : le nom propre s'il y en a un, sinon le groupe sans article. */
export function colonneDuGroupe(page: SettlementBlockData, cle: string): string {
  const dit = direLeGroupeDIci(page, cle);
  return maj(nomPropreDuGroupe(page, cle) ?? /« (.*?) »/.exec(dit)?.[1] ?? dit.replace(/^les /, ""));
}
export const nomDeLigne = (loi: Loi, posee: boolean): string => (posee ? maj(direLaLoi(loi).replace(/^(?:l'édit|la loi) « (.*) »$/, "$1")) : `Lever ${direLaLoi(loi)}`);
/** « grève (Gens qui travaillent) ». */
export const colereDite = (page: SettlementBlockData, c: ColereAttendue | null): string | null => c && `${NOM_DU_DEGRE[c.degre].toLowerCase()} (${colonneDuGroupe(page, c.qui)})`;

/** Ce qui accable la ville, en plus de ce qu'on y conteste. */
export function crisesDIci(page: SettlementBlockData): string[] {
  const h = page.history_present;
  return [
    ...(h?.war ? ["La ville est en guerre."] : []),
    ...(h?.finances?.garrison ? ["Une garnison étrangère la tient."] : []),
    ...(h?.famine && h.famine.end === null ? ["On y a faim."] : []),
    ...(h?.epidemic && h.epidemic.end === null ? ["Une maladie y court."] : []),
  ];
}
