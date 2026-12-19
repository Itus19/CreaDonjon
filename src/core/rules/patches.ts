import { z } from "zod";
import type { ResolvedFeature } from "./sheet";
import { zEffect } from "./triggers";
import { zEffectVariant } from "../schemas/rule-blocks/effectVocabulary";
import { zModifier } from "../schemas/rule-blocks/primitives";
import { rollOperationProblems, zRemovableConditions, zRollOperation } from "../schemas/rule-blocks/playable";

/**
 * V3.1-168 (ADR 0077) — une règle qui en modifie une autre, par des
 * RETOUCHES fermées déclarées par la fiche qui modifie : le rayon d'une aura
 * (Aura étendue), la recharge d'une ressource (Source d'inspiration), la
 * durée d'un effet qui dure, la portée d'une activation. Appliquées aux
 * aptitudes du personnage avant le calcul de la fiche ; une retouche vers une
 * règle absente, ou un champ inconnu, ne fait rien. V4-70 : des effets
 * ajoutés à une activation (`activation.<id>.effects`, `{ append: [...] }`) ;
 * V4-125 : des variantes (`activation.<id>.variants`, `{ append: [...] }`).
 * V4-130 : des modificateurs ajoutés à un effet qui dure (`durable_effect.<id>.modifiers`,
 * `{ append: [...] }` : Savoir primal et Rage aveugle ajoutent à la Rage).
 * V4-197 : des variantes remplacées par identifiant (`activation.<id>.variants`, `{ replace: [...] }`) ;
 * des opérations ajoutées au jet d'une activation (`activation.<id>.roll_operations`, `{ append: [...] }` :
 * Assassinat et Coup meurtrier ajoutent à l'Attaque sournoise), seulement celles que son déclencheur admet.
 * V4-149 : la taille de la zone d'un effet qui dure (`durable_effect.<id>.zone_size`,
 * un nombre de mètres : Aura étendue porte le Nimbe sacré à 9 m).
 */
const zAppendModifiers = z.object({ append: z.array(zModifier).min(1).max(12) });
const zAppendEffects = z.object({ append: z.array(zEffect).min(1).max(8) });
/** V4-125 : des variantes ajoutées à une activation (Coups vicieux, Furtivité suprême : des effets de plus pour la Frappe malicieuse). */
const zAppendVariants = z.object({
  append: z.array(zEffectVariant).min(1).max(8),
});
/** V4-197 : des variantes remplacées à leur place, par identifiant (Armes envenimées : le Poison inflige aussi des dégâts). */
const zReplaceVariants = z.object({
  replace: z.array(zEffectVariant).min(1).max(8),
});
/** V4-197 : des opérations ajoutées au jet d'une activation à déclencheur ; une opération identique n'est pas doublée. */
const zAppendRollOperations = z.object({ append: z.array(zRollOperation).min(1).max(8) });

export function applyPatches(
  features: readonly ResolvedFeature[],
): ResolvedFeature[] {
  const patches = features.flatMap((f) => f.patches ?? []);
  if (patches.length === 0) return [...features];
  return features.map((f) => {
    let out = f;
    for (const p of patches.filter((x) => x.rule === f.key)) {
      const [kind, ...rest] = p.field.split(".");
      if (
        kind === "aura" &&
        rest[0] === "radius" &&
        typeof p.value === "number" &&
        out.auras
      ) {
        out = {
          ...out,
          auras: out.auras.map((a) => ({ ...a, radius: p.value as number })),
        };
      } else if (
        kind === "resource" &&
        rest.length === 2 &&
        rest[1] === "recharge" &&
        typeof p.value === "string" &&
        out.resources
      ) {
        out = {
          ...out,
          resources: out.resources.map((r) =>
            r.key === rest[0]
              ? { ...r, recharge: p.value as typeof r.recharge }
              : r,
          ),
        };
      } else if (
        kind === "durable_effect" &&
        rest.length === 2 &&
        rest[1] === "duration" &&
        typeof p.value === "object" &&
        out.activation
      ) {
        out = {
          ...out,
          activation: {
            ...out.activation,
            durable_effects: out.activation.durable_effects.map((d) =>
              d.id === rest[0]
                ? { ...d, duration: p.value as typeof d.duration }
                : d,
            ),
          },
        };
      } else if (kind === "durable_effect" && rest.length === 2 && rest[1] === "zone_size" && typeof p.value === "number" && p.value > 0 && p.value <= 300 && out.activation) {
        const taille = p.value;
        out = {
          ...out,
          activation: {
            ...out.activation,
            durable_effects: out.activation.durable_effects.map((d) => (d.id === rest[0] && d.zone ? { ...d, zone: { ...d.zone, area: { ...d.zone.area, size: taille } } } : d)),
          },
        };
      } else if (kind === "durable_effect" && rest.length === 2 && rest[1] === "modifiers" && out.activation) {
        const lu = zAppendModifiers.safeParse(p.value);
        if (lu.success) {
          out = {
            ...out,
            activation: {
              ...out.activation,
              durable_effects: out.activation.durable_effects.map((d) => (d.id === rest[0] ? { ...d, modifiers: [...d.modifiers, ...lu.data.append] } : d)),
            },
          };
        }
      } else if (
        kind === "activation" &&
        rest.length === 2 &&
        rest[1] === "effects" &&
        out.activation
      ) {
        // V4-70 : des effets ajoutés à une activation (Décalage tactique : Second souffle accorde aussi du mouvement).
        // Lus avec le vocabulaire fermé des effets ; une liste mal formée ne retouche rien.
        const lu = zAppendEffects.safeParse(p.value);
        if (lu.success) {
          out = {
            ...out,
            activation: {
              ...out.activation,
              activations: out.activation.activations.map((a) =>
                a.id === rest[0]
                  ? { ...a, effects: [...a.effects, ...lu.data.append] }
                  : a,
              ),
            },
          };
        }
      } else if (
        kind === "activation" &&
        rest.length === 2 &&
        rest[1] === "variants" &&
        out.activation
      ) {
        // V4-125 : une variante déjà là (même identifiant) n'est pas doublée.
        const lu = zAppendVariants.safeParse(p.value);
        const remplace = zReplaceVariants.safeParse(p.value);
        if (remplace.success) {
          const parId = new Map(remplace.data.replace.map((v) => [v.id, v]));
          out = {
            ...out,
            activation: {
              ...out.activation,
              activations: out.activation.activations.map((a) =>
                a.id === rest[0] ? { ...a, variants: (a.variants ?? []).map((v) => parId.get(v.id) ?? v) } : a,
              ),
            },
          };
        } else if (lu.success) {
          out = {
            ...out,
            activation: {
              ...out.activation,
              activations: out.activation.activations.map((a) =>
                a.id === rest[0]
                  ? {
                      ...a,
                      variants: [
                        ...(a.variants ?? []),
                        ...lu.data.append.filter(
                          (v) => !(a.variants ?? []).some((w) => w.id === v.id),
                        ),
                      ],
                    }
                  : a,
              ),
            },
          };
        }
      } else if (kind === "activation" && rest.length === 2 && rest[1] === "roll_operations" && out.activation) {
        const lu = zAppendRollOperations.safeParse(p.value);
        if (lu.success) {
          out = {
            ...out,
            activation: {
              ...out.activation,
              activations: out.activation.activations.map((a) => {
                if (a.id !== rest[0]) return a;
                const deja = (a.roll_operations ?? []).map((o) => JSON.stringify(o));
                const admises = lu.data.append.filter((o) => rollOperationProblems(a.trigger, [o]).length === 0 && !deja.includes(JSON.stringify(o)));
                return admises.length > 0 ? { ...a, roll_operations: [...(a.roll_operations ?? []), ...admises] } : a;
              }),
            },
          };
        }
      } else if (kind === "activation" && rest.length === 2 && rest[1] === "removable_conditions" && out.activation) {
        // V4-146 : Toucher réparateur — les états que l'Imposition des mains retire aussi, d'un même geste.
        const lu = zRemovableConditions.safeParse(p.value);
        if (lu.success) {
          out = {
            ...out,
            activation: { ...out.activation, activations: out.activation.activations.map((a) => (a.id === rest[0] ? { ...a, removable_conditions: lu.data } : a)) },
          };
        }
      } else if (
        kind === "activation" &&
        rest.length === 2 &&
        rest[1] === "range" &&
        typeof p.value === "number" &&
        out.activation
      ) {
        out = {
          ...out,
          activation: {
            ...out.activation,
            activations: out.activation.activations.map((a) =>
              a.id === rest[0]
                ? {
                    ...a,
                    targets: {
                      ...a.targets,
                      range: { value: p.value as number, unit: "m" as const },
                    },
                  }
                : a,
            ),
          },
        };
      }
    }
    return out;
  });
}
