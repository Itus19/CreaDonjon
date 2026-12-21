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

/**
 * V4-195 (Crosse des druides) — l'arme à laquelle un effet se lie à sa pose : `undefined` s'il ne se lie à rien ;
 * l'arme tenue parmi `armesTenues` (`held_weapon`) s'il les nomme ; sinon, pour un effet « avec cette arme », la
 * première arme tenue. `null` : il faut une arme et le porteur n'en tient aucune qui convienne (rien n'est dépensé).
 */
export function armeALier<T extends { id: string; qty: number; equipped?: boolean; slot?: string; ref?: { kind: string; key?: string } }>(
  effet: { modifiers: readonly { when?: Modifier["when"] }[]; armesTenues?: readonly string[]; held_weapon?: readonly string[] },
  items: readonly T[],
  armes: ReadonlySet<string>,
): string | null | undefined {
  const nommees = effet.armesTenues ?? effet.held_weapon;
  if (nommees && nommees.length > 0) return armeAImpregner(items, new Set(nommees.filter((k) => armes.has(k))));
  return lieAUneArme(effet.modifiers) ? armeAImpregner(items, armes) : undefined;
}
