import { z } from "zod";
import type { ResolvedFeature } from "./sheet";
import { zEffect } from "./triggers";
import { zDurableEffect, zEffectVariant } from "../schemas/rule-blocks/effectVocabulary";
import { zFormulaNode, zLocalized, zModifier } from "../schemas/rule-blocks/primitives";
import { rollOperationProblems, zRemovableConditions, zRollOperation, type ActivationBlockData } from "../schemas/rule-blocks/playable";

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
 * V4-197 (Formes du cercle) : la quantité des PV temporaires qu'une activation donne à celui qui l'active
 * (`activation.<id>.temp_hp`, une formule), dans ses effets et ceux de ses variantes : le triple du niveau de Druide.
 * V4-197 (Éclat protecteur amélioré) : la suite d'une activation (`activation.<id>.follow_up`, l'id d'une activation).
 */
const zAppendModifiers = z.object({ append: z.array(zModifier).min(1).max(12) });
/** V4-197 : des ajouts figés à la pose ajoutés à un effet qui dure (`durable_effect.<id>.frozen_modifiers`). */
const zAppendFrozen = z.object({ append: z.array(z.object({ target: z.string().min(1).max(60), op: z.enum(["add", "max"]), value: zFormulaNode })).min(1).max(4) });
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
/**
 * V4-197 (Implacable) — `activations.relief` : chaque activation de la règle qui paie `resource` gagne une jumelle qui
 * ne la paie pas, où la référence `ref` vaut `value` (le dé de Supériorité devient 1d8), limitée à une par tour dans le
 * groupe partagé `group` (`@nom`, toutes règles confondues). Les effets qui durent qui lisent `ref` sont doublés aussi.
 */
const zAllegement = z.object({
  resource: z.string().min(1),
  ref: z.string().min(1),
  value: z.number(),
  group: z.string().regex(/^@[a-z0-9-]+$/),
  suffix: zLocalized,
});
export type Allegement = z.infer<typeof zAllegement>;
export const SUFFIXE_DE_JUMELLE = "--allege";

/** La copie de `x` où chaque `{ op: "ref", name }` lu devient un nombre, et chaque effet posé de `ids` vise sa jumelle. */
function reecrire<T>(x: T, a: Allegement, ids: ReadonlySet<string>): T {
  return JSON.parse(JSON.stringify(x), (_k, v: unknown) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const o = v as Record<string, unknown>;
      if (o.op === "ref" && o.name === a.ref) return { op: "num", value: a.value };
      if (o.action === "apply_effect" && typeof o.effect === "string" && ids.has(o.effect)) return { ...o, effect: o.effect + SUFFIXE_DE_JUMELLE };
    }
    return v;
  }) as T;
}

export function allegerLesActivations(bloc: ActivationBlockData, a: Allegement): ActivationBlockData {
  const lit = (x: unknown) => JSON.stringify(x).includes(`"name":"${a.ref}"`);
  const payantes = bloc.activations.filter((x) => x.cost.resources.some((r) => r.key === a.resource) && !x.id.endsWith(SUFFIXE_DE_JUMELLE));
  if (payantes.length === 0) return bloc;
  const doubles = new Set(bloc.durable_effects.filter(lit).map((d) => d.id));
  const jumelles = payantes.map((x) =>
    reecrire(
      {
        ...x,
        id: x.id + SUFFIXE_DE_JUMELLE,
        label: Object.fromEntries(Object.entries(x.label).map(([l, t]) => [l, t + (a.suffix[l] ?? a.suffix.fr ?? "")])) as typeof x.label,
        cost: { ...x.cost, resources: x.cost.resources.filter((r) => r.key !== a.resource) },
        limit: { per: "turn" as const, group: a.group },
      },
      a,
      doubles,
    ),
  );
  const effets = bloc.durable_effects.filter((d) => doubles.has(d.id)).map((d) => reecrire({ ...d, id: d.id + SUFFIXE_DE_JUMELLE }, a, new Set()));
  return { ...bloc, activations: [...bloc.activations, ...jumelles], durable_effects: [...bloc.durable_effects, ...effets] };
}

/** V4-197 (Maléfice occulte) : des effets qui durent ajoutés à la règle visée ; un identifiant déjà là n'est pas doublé. */
const zAppendDurables = z.object({ append: z.array(zDurableEffect).min(1).max(8) });

/**
 * V4-197 (Maléfice occulte) — une règle que le personnage ne possède pas comme aptitude (un sort qu'il lance) se joue
 * avec les retouches que ses aptitudes déclarent vers elle : celles de `applyPatches`, appliquées à ce seul bloc.
 */
export function retoucherHorsDeLaFiche(
  features: readonly { key: string; patches?: readonly { rule: string; field: string; value: unknown }[] }[],
  ruleKey: string,
  bloc: ActivationBlockData,
): ActivationBlockData {
  const vers = features.flatMap((f) => (f.patches ?? []).filter((p) => p.rule === ruleKey));
  if (vers.length === 0) return bloc;
  const porteur = { key: "\u0000retouches", patches: vers, modifiers: [] } as unknown as ResolvedFeature;
  const regle = { key: ruleKey, modifiers: [], activation: bloc } as unknown as ResolvedFeature;
  return retoucher([porteur, regle])[1]?.activation ?? bloc;
}

const zAppendTokenGrants = z.object({ append: z.array(z.object({ rule: z.string().min(1), activation: z.string().min(1) })).min(1).max(4) });

export function applyPatches(features: readonly ResolvedFeature[]): ResolvedFeature[] {
  return deplierLesVariantesDuJet(suivreLesRayons(retoucher(features)));
}

/** V4-197 — le séparateur de l'identifiant d'une variante dépliée (`frappes-elementaires~fire`). */
export const SEPARATEUR_DE_VARIANTE = "~";

/**
 * V4-197 (Fureur divine, Frappes élémentaires) — une activation qui intervient sur un jet et porte des variantes : la
 * fenêtre du jet offre une réponse par activation, et chaque variante a ses opérations. Chaque variante devient donc une
 * activation sœur (`<id>~<variante>`, « Libellé (variante) »), avec ses opérations, son coût et ses effets ; leur
 * limite est partagée (le groupe de l'activation, sinon son identifiant). Une variante choisie d'office par le type des
 * dégâts subis (`damage_type`, Défense du chasseur supérieure) reste telle quelle.
 */
function deplierLesVariantesDuJet(features: ResolvedFeature[]): ResolvedFeature[] {
  const aDeplier = (a: ActivationBlockData["activations"][number]) =>
    a.trigger?.on === "roll" && (a.variants ?? []).length > 0 && !(a.variants ?? []).some((v) => v.damage_type !== undefined);
  return features.map((f) => {
    if (!f.activation?.activations.some(aDeplier)) return f;
    const activations = f.activation.activations.flatMap((a) => {
      if (!aDeplier(a)) return [a];
      return (a.variants ?? []).map((v) => ({
        ...a,
        id: `${a.id}${SEPARATEUR_DE_VARIANTE}${v.id}`,
        label: Object.fromEntries(Object.entries(a.label).map(([l, t]) => [l, `${t} (${(v.label as Record<string, string>)[l] ?? v.label.fr ?? v.id})`])) as typeof a.label,
        cost: v.cost ?? a.cost,
        effects: v.effects,
        ...(v.roll_operations ?? a.roll_operations ? { roll_operations: v.roll_operations ?? a.roll_operations } : {}),
        ...(a.limit ? { limit: { ...a.limit, group: a.limit.group ?? a.id } } : {}),
        variants: null,
      }));
    });
    return { ...f, activation: { ...f.activation, activations } };
  });
}

/**
 * V4-197 — une aura (`radius_of`) ou la zone d'un effet qui dure (`size_of`) qui prend le rayon de l'aura d'une
 * autre règle du personnage, retouches comprises : Aura de garde, Aura d'entrain, Champion des anciens et Ange
 * vengeur suivent l'Aura de protection (3 m, 9 m avec Aura étendue). La règle suivie absente : le rayon écrit.
 */
function suivreLesRayons(features: ResolvedFeature[]): ResolvedFeature[] {
  const rayons = new Map<string, number>();
  for (const f of features) if (f.auras?.[0]) rayons.set(f.key, f.auras[0].radius);
  const suivi = (cle: string | undefined, actuel: number) => (cle !== undefined ? (rayons.get(cle) ?? actuel) : actuel);
  return features.map((f) => {
    const auras = f.auras?.some((a) => a.radius_of) ? f.auras.map((a) => ({ ...a, radius: suivi(a.radius_of, a.radius) })) : f.auras;
    const effets = f.activation?.durable_effects;
    const aSuivre = effets?.some((d) => d.aura?.radius_of || d.zone?.size_of);
    if (auras === f.auras && !aSuivre) return f;
    return {
      ...f,
      ...(auras ? { auras } : {}),
      ...(f.activation && aSuivre
        ? {
            activation: {
              ...f.activation,
              durable_effects: f.activation.durable_effects.map((d) => ({
                ...d,
                ...(d.aura?.radius_of ? { aura: { ...d.aura, radius: suivi(d.aura.radius_of, d.aura.radius) } } : {}),
                ...(d.zone?.size_of ? { zone: { ...d.zone, area: { ...d.zone.area, size: suivi(d.zone.size_of, d.zone.area.size) } } } : {}),
              })),
            },
          }
        : {}),
    };
  });
}

function retoucher(features: readonly ResolvedFeature[]): ResolvedFeature[] {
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
      } else if (kind === "durable_effect" && rest.length === 2 && rest[1] === "token_grants" && out.activation) {
        // V4-197 (Inspiration martiale) : le jeton de la règle accorde aussi des activations d'une autre (`token.grants_also`).
        const lu = zAppendTokenGrants.safeParse(p.value);
        if (lu.success) {
          out = {
            ...out,
            activation: {
              ...out.activation,
              durable_effects: out.activation.durable_effects.map((d) =>
                d.id === rest[0] && d.token ? { ...d, token: { ...d.token, grants_also: [...(d.token.grants_also ?? []), ...lu.data.append].slice(0, 4) } } : d,
              ),
            },
          };
        }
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
      } else if (kind === "durable_effect" && rest.length === 2 && rest[1] === "frozen_modifiers" && out.activation) {
        // V4-197 (Illusion guérisseuse) : des ajouts figés à la pose (`frozen_modifiers`), au plus quatre en tout.
        const lu = zAppendFrozen.safeParse(p.value);
        if (lu.success) {
          out = {
            ...out,
            activation: {
              ...out.activation,
              durable_effects: out.activation.durable_effects.map((d) => (d.id === rest[0] ? { ...d, frozen_modifiers: [...(d.frozen_modifiers ?? []), ...lu.data.append].slice(0, 4) } : d)),
            },
          };
        }
      } else if (kind === "durable_effects" && rest.length === 0 && out.activation) {
        const lu = zAppendDurables.safeParse(p.value);
        if (lu.success) {
          const deja = new Set(out.activation.durable_effects.map((d) => d.id));
          out = { ...out, activation: { ...out.activation, durable_effects: [...out.activation.durable_effects, ...lu.data.append.filter((d) => !deja.has(d.id))] } };
        }
      } else if (kind === "activations" && rest.length === 1 && rest[0] === "relief" && out.activation) {
        const lu = zAllegement.safeParse(p.value);
        if (lu.success) out = { ...out, activation: allegerLesActivations(out.activation, lu.data) };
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
      } else if (kind === "activation" && rest.length === 2 && rest[1] === "temp_hp" && out.activation) {
        const lu = zFormulaNode.safeParse(p.value);
        if (lu.success) {
          const amount = lu.data;
          const retouche = <T extends { action: string; who?: unknown }>(effets: readonly T[]): T[] =>
            effets.map((e) => (e.action === "temp_hp" && e.who === "self" ? { ...e, amount } : e));
          out = {
            ...out,
            activation: {
              ...out.activation,
              activations: out.activation.activations.map((a) =>
                a.id === rest[0] ? { ...a, effects: retouche(a.effects), ...(a.variants ? { variants: a.variants.map((v) => ({ ...v, effects: retouche(v.effects) })) } : {}) } : a,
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
      } else if (kind === "activation" && rest.length === 2 && rest[1] === "follow_up" && typeof p.value === "string" && p.value.length > 0 && out.activation) {
        // V4-197 (Éclat protecteur amélioré) : la réaction enchaîne désormais cette activation sur la cible du jet.
        const suite = p.value;
        out = { ...out, activation: { ...out.activation, activations: out.activation.activations.map((a) => (a.id === rest[0] ? { ...a, follow_up: suite } : a)) } };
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
