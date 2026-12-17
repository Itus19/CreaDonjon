import type { Modifier } from "../schemas/rule-blocks/primitives";
import { tenuEnMain } from "./composantes";

/**
 * V4-192 — un effet qui ne vaut qu'« avec cette arme » (Arme magique : +1 à l'attaque et aux dégâts) se lie à
 * une arme du sac (`item:<id>`) ; il tombe quand elle quitte la main (V4-146). L'Arme sacrée la reçoit de
 * l'attaque qui la prend ; un sort lancé sans arme désignée prend l'arme que le lanceur tient en main.
 */
export function lieAUneArme(modifiers: readonly { when?: Modifier["when"] }[]): boolean {
  return modifiers.some((m) => m.when?.this_item === true);
}

/**
 * La première arme équipée et tenue en main (`tenuEnMain`), corps à corps ou à distance, par son identifiant
 * dans le sac ; `null` sans arme en main. `armes` : les clés de règle qui sont des armes.
 */
export function armeAImpregner<T extends { id: string; qty: number; equipped?: boolean; slot?: string; ref?: { kind: string; key?: string } }>(items: readonly T[], armes: ReadonlySet<string>): string | null {
  const arme = items.find((i) => i.qty > 0 && tenuEnMain(i) && i.ref?.kind === "rule" && i.ref.key !== undefined && armes.has(i.ref.key));
  return arme?.id ?? null;
}
