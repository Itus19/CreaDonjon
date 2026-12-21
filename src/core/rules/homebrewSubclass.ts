import type { ReferencePrimitive } from "../schemas/rule-blocks/primitives";
import type { OverrideAction } from "./resolve";

/**
 * V2-N1 — inscrire une sous-classe dans sa classe. Le piège du ticket :
 * le tableau `subclass_slot.options` de la classe, qu'un patch JSON Merge
 * Patch REMPLACE en entier au lieu d'y ajouter. Les fiches elles-mêmes
 * s'écrivent par l'éditeur de fiche unique (V4-63, PR 3), qui a remplacé le
 * formulaire et son constructeur.
 */

export interface ExistingSlotOverride {
  action: OverrideAction;
  payload: unknown;
  patch: unknown;
}

export interface SubclassSlotWrite {
  action: OverrideAction;
  payload: unknown;
  patch: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * La surcharge a ecrire sur le bloc `subclass_slot` de la classe parente,
 * dans la variante, pour que la nouvelle sous-classe figure dans ses
 * options.
 *
 * `resolvedOptions` : les options telles que la chaine les resout
 * AUJOURD'HUI (base + toutes les surcharges, celle de ce niveau comprise).
 * Le tableau ecrit les reprend toutes : un Merge Patch remplace un tableau,
 * il n'y ajoute jamais.
 *
 * `existing` : la surcharge deja posee sur ce bloc A CE NIVEAU, s'il y en a
 * une. L'upsert de la variante la remplace (une seule ligne par
 * `(entry_key, block_type)`) : on reprend donc ce qu'elle portait —
 * un bloc ajoute reste un bloc ajoute, un patch garde ses autres champs.
 */
export function subclassSlotWrite(
  existing: ExistingSlotOverride | null,
  resolvedOptions: readonly ReferencePrimitive[] | undefined,
  subclassKey: string
): SubclassSlotWrite {
  const current = resolvedOptions ?? [];
  const options: ReferencePrimitive[] = current.some((o) => o.kind === "rule" && o.key === subclassKey)
    ? [...current]
    : [...current, { kind: "rule", key: subclassKey }];

  if (existing && (existing.action === "add_block" || existing.action === "replace_block") && isRecord(existing.payload)) {
    const data = isRecord(existing.payload.data) ? existing.payload.data : {};
    return { action: existing.action, payload: { ...existing.payload, data: { ...data, options } }, patch: null };
  }

  const previousPatch = existing?.action === "patch_block" && isRecord(existing.patch) ? existing.patch : {};
  return { action: "patch_block", payload: null, patch: { ...previousPatch, options } };
}
