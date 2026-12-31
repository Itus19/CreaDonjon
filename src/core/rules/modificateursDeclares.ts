import type { DeclaredModifier, Layer, Modifier } from "./sheet";

/** Attache source/etiquette/couche a des modificateurs declares (bloc `modifiers` d'une fiche de regle) pour produire de vrais `Modifier[]` consommables par `characterSheet()`. */
export function resolveDeclaredModifiers(
  declared: readonly DeclaredModifier[],
  source: string,
  label: string,
  layer: Layer
): Modifier[] {
  return declared.map((d) => ({
    target: d.target,
    op: d.op,
    ...(typeof d.value === "number" ? { value: d.value } : d.value !== undefined ? { formula: d.value } : {}),
    source,
    label,
    layer,
    ...(d.per_level ? { perLevel: true } : {}),
    ...(d.when ? { when: d.when } : {}),
    ...(d.cap !== undefined ? { cap: d.cap } : {}),
    ...(d.if ? { if: d.if } : {}),
    ...(d.damage_type ? { damageType: d.damage_type } : {}),
  }));
}
