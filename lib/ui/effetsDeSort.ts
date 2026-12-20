import { zEffectsBlockData, type EffectsBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { appliedEffectIds } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import type { EffectNode } from "@/src/core/rules/triggers";
import { blocsVersBrouillon, brouillonVersBlocs, nouvelleActivation, brouillonVide, type Brouillon, type BrouillonActivation } from "@/lib/ui/briquesRegle";

/**
 * V4-63 — le bloc `effects` d'un sort, saisi avec les briques de l'éditeur
 * d'aptitudes (`specs/editeur-de-fiche.md` §4.3, ligne 1 : on extrait, on ne
 * réécrit pas). La charge d'effets d'un sort (ADR 0152) est celle d'une
 * activation sans coût : cibles, effets, effets qui durent, variantes. On la
 * relit donc comme UNE activation du brouillon d'aptitude, et on la réécrit
 * par le même code ; le coût, l'emplacement et la portée vivent dans
 * `spell_casting`, jamais ici.
 */

/** L'identifiant de l'activation qui porte la charge : jamais enregistré. */
const ID = "sort";

/** Ce qu'aucun champ de l'éditeur ne saisit et qui se garde tel quel (le rebond H14 de l'Orbe chromatique). */
export interface ConserveEffetsDeSort {
  leap?: EffectsBlockData["leap"];
  /** Les effets qui durent tels que lus : ce que le formulaire ne saisit pas (après la fin, JS répété d'un état…) se garde. */
  durables?: EffectsBlockData["durable_effects"];
  /** Le filtre de cible (B3) : pas encore de champ dans la carte des cibles. */
  filtre?: EffectsBlockData["targets"]["filter"];
}

export function effetsDeSortVersBrouillon(data: EffectsBlockData | null | undefined): { brouillon: Brouillon; activation: BrouillonActivation; conserve: ConserveEffetsDeSort } {
  if (!data) {
    const b = brouillonVide();
    const a = { ...nouvelleActivation(b), id: ID, cibles: { ...nouvelleActivation(b).cibles, kind: "creature" as const } };
    return { brouillon: { ...b, activations: [a] }, activation: a, conserve: {} };
  }
  const b = blocsVersBrouillon([
    {
      blockType: "activation",
      data: {
        activations: [
          { id: ID, label: { fr: "Sort" }, cost: { action: "action", resources: [] }, targets: data.targets, effects: data.effects, variants: data.variants, ...(data.passages ? { passages: data.passages } : {}) },
        ],
        durable_effects: data.durable_effects,
      },
    },
  ]);
  return { brouillon: b, activation: b.activations[0], conserve: { ...(data.leap ? { leap: data.leap } : {}), durables: data.durable_effects, ...(data.targets.filter ? { filtre: data.targets.filter } : {}) } };
}

export type ResultatEffetsDeSort = { ok: true; data: EffectsBlockData | null } | { ok: false; erreurs: string[] };

/** `null` : aucune brique, le bloc s'enlève (un sort seulement décrit, comme quatre sur cinq du SRD). */
export function brouillonVersEffetsDeSort(
  brouillon: Brouillon,
  activation: BrouillonActivation,
  conserve: ConserveEffetsDeSort,
  nomsEtats: Readonly<Record<string, string>>
): ResultatEffetsDeSort {
  if (activation.effets.length === 0 && activation.variantes.length === 0) return { ok: true, data: null };
  // Un libellé est exigé d'une utilisation ; la charge d'un sort n'en a pas.
  const r = brouillonVersBlocs({ ...brouillon, activations: [{ ...activation, label: activation.label.trim() || "Sort" }] }, nomsEtats);
  if (!r.ok) return r;
  const a = r.activation?.activations[0];
  if (!a) return { ok: true, data: null };
  // La portée et la zone d'un sort vivent dans `spell_casting` (zEffectsBlockData les refuse ici).
  const { range: _portee, area: _zone, ...targets } = a.targets;
  void _portee;
  void _zone;
  // Un sort n'a pas de coût ici (il vit dans `spell_casting`) : une citation du coût n'a pas de brique où s'attacher.
  const passages = Object.fromEntries(Object.entries(a.passages ?? {}).filter(([k]) => k !== "cost"));
  const variants = a.variants ? a.variants.map((v) => ({ id: v.id, label: v.label, effects: v.effects })) : null;
  const lu = zEffectsBlockData.safeParse({
    targets: { ...(targets.kind === "area" ? { ...targets, kind: "creature" } : targets), ...(conserve.filtre && !targets.filter ? { filter: conserve.filtre } : {}) },
    effects: a.effects,
    durable_effects: durablesGardes(r.activation?.durable_effects ?? [], [a.effects, ...(variants ?? []).map((v) => v.effects)], conserve.durables ?? []),
    variants,
    ...(conserve.leap ? { leap: conserve.leap } : {}),
    ...(Object.keys(passages).length > 0 ? { passages } : {}),
  });
  if (!lu.success) return { ok: false, erreurs: lu.error.issues.map((i) => i.message) };
  return { ok: true, data: lu.data };
}

type Durable = EffectsBlockData["durable_effects"][number];

/**
 * Les effets qui durent réécrits par le brouillon, complétés par ceux d'avant :
 * un champ que le formulaire ne saisit pas (`after_end`, `repeat_save`…) se
 * garde ; un effet posé par une brique conservée telle quelle (seuil de PV du
 * Mot de pouvoir) revient ; le nom d'avant reste quand les états n'ont pas changé.
 */
function durablesGardes(ecrits: readonly Durable[], listes: readonly (readonly EffectNode[])[], avant: readonly Durable[]): Durable[] {
  const parId = new Map(avant.map((d) => [d.id, d]));
  const sortie: Durable[] = ecrits.map((d) => {
    const o = parId.get(d.id);
    if (!o) return d;
    const memesEtats = JSON.stringify(o.conditions) === JSON.stringify(d.conditions);
    return {
      ...o,
      ...d,
      ...(memesEtats ? { label: o.label } : {}),
      // Les champs fins que la carte ne montre pas (à quel moment le JS se refait, qui peut le rompre, durée selon l'emplacement).
      duration: d.duration.unit === o.duration.unit ? { ...o.duration, ...d.duration } : d.duration,
      ...(d.repeat_save && o.repeat_save ? { repeat_save: { ...o.repeat_save, ...d.repeat_save } } : {}),
      ends_on: d.ends_on.map((f, i) => (o.ends_on[i]?.event === f.event ? { ...o.ends_on[i], ...f } : f)),
      modifiers: d.modifiers.map((m, i) => (o.modifiers[i]?.target === m.target ? { ...o.modifiers[i], ...m } : m)),
    } as Durable;
  });
  const decrits = new Set(sortie.map((d) => d.id));
  for (const id of listes.flatMap((l) => appliedEffectIds(l))) {
    const o = parId.get(id);
    if (!decrits.has(id) && o) {
      sortie.push(o);
      decrits.add(id);
    }
  }
  // L'ordre d'avant, puis les nouveaux : une fiche relue sans changement se réécrit pareil.
  const rang = new Map(avant.map((d, i) => [d.id, i]));
  return sortie.sort((a, b) => (rang.get(a.id) ?? avant.length) - (rang.get(b.id) ?? avant.length));
}

/**
 * V3.2-270 pour un sort : la proposition du modèle est écrite en activation
 * (le format des aptitudes) ; on garde la charge de la première, comme effets
 * du sort. `null` : la proposition ne fait rien qu'on sache saisir.
 */
export function effetsDeSortDepuisProposition(
  blocsProposes: readonly { blockType: string; data: unknown }[],
  nomsEtats: Readonly<Record<string, string>>
): EffectsBlockData | null {
  // La proposition est déjà validée côté serveur ; on la relit par le schéma pour ses valeurs par défaut.
  const lue = zActivationBlockData.safeParse(blocsProposes.find((x) => x.blockType === "activation")?.data);
  if (!lue.success) return null;
  const b = blocsVersBrouillon([{ blockType: "activation", data: lue.data }]);
  const a = b.activations[0];
  if (!a) return null;
  const activation = { ...a, id: ID };
  const r = brouillonVersEffetsDeSort({ ...b, activations: [activation] }, activation, {}, nomsEtats);
  return r.ok ? r.data : null;
}
