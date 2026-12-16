import type { Localized } from "../schemas/rule-blocks/primitives";
import type { ActivationBlockData } from "../schemas/rule-blocks/playable";
import type { EffectsBlockData, SpellCastingBlockData } from "../schemas/rule-blocks/spellBlocks";
import { spellSummary } from "./spellCast";

/**
 * V4-192 — la carte de la table d'un sort à effet qui dure (genre `buff` :
 * Bénédiction, Bouclier de la foi, Aide…), déduite de sa charge d'effets.
 *
 * Le solo lance un sort par sa charge (`castSoloSpell`, l'exécuteur V4-120) ;
 * la fiche de la table ne montre une carte que pour un sort qui porte un bloc
 * `activation` (`loadSpellActivations`, V3.1-166). Plutôt que d'écrire chaque
 * sort deux fois, l'import pose ce bloc d'après la charge : mêmes cibles,
 * mêmes effets, mêmes effets qui durent ; le coût vient de l'incantation
 * (action → action Magie, action Bonus, emplacement du niveau du sort), la
 * portée aussi (contact : 1,50 m). Une réaction (elle attend son déclencheur)
 * et un sort qui n'est pas un effet qui dure n'en reçoivent pas.
 *
 * Pur : l'import l'appelle, le résultat est validé comme tout bloc.
 */
export function carteDuSort(p: { key: string; label: Localized; casting: SpellCastingBlockData; effets: EffectsBlockData }): ActivationBlockData | null {
  if (spellSummary(p.effets).genre !== "buff") return null;
  const unite = p.casting.casting_time.unit;
  if (unite === "reaction") return null;
  const action = unite === "bonus_action" ? "bonus" : "magic";
  const r = p.casting.range;
  const portee = r.kind === "distance" ? { value: r.value, unit: "m" as const } : r.kind === "touch" ? { value: 1.5, unit: "m" as const } : undefined;
  const cibles = p.effets.targets;
  return {
    activations: [
      {
        id: p.key,
        label: p.label,
        cost: { action, resources: [], slot: { level: p.casting.level } },
        targets: cibles.kind === "self" || !portee ? cibles : { ...cibles, range: portee },
        effects: p.effets.effects,
        variants: p.effets.variants,
      },
    ],
    durable_effects: p.effets.durable_effects,
  };
}
