/**
 * Liste fermee de ruleset_entries.entry_type (SCHEMA.md §9). `magic_item`
 * et `mount` ajoutes en V1-D7 (passe Objet, retour utilisateur explicite) —
 * meme migration `20260817120001` cote base (le CHECK constraint est aussi
 * une liste fermee, jamais un texte libre).
 */
export const ENTRY_TYPES = [
  "spell",
  "item",
  "weapon",
  "armor",
  "class",
  "subclass",
  "feature",
  "monster",
  "condition",
  "rule",
  "background",
  "species",
  "magic_item",
  "mount",
  // V4-420 : une langue ajoutée par une variante (`add_entry`). Aucune base n'en importe : la liste du CHECK de `ruleset_entries` ne la connaît pas.
  "language",
  // V5-20 : une compétence des règles sans classes, ajoutée comme une langue.
  "skill",
  // V5-25 : un don ou une tare, et une origine, ajoutés de même.
  "gift",
  "origin",
  // V5-44 : un gabarit ou un trait d'élite de créature, ajouté de même.
  "creature_template",
] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

/**
 * Blocs qu'un type d'entree doit posseder (specs/regles-blocs.md §5,
 * exemple donne au mot pres). Une entree a laquelle il manque un bloc
 * requis reste valide mais signalee — on avertit, on n'interdit pas.
 *
 * V1-D1 (12 aout) : `weapon`/`armor`/`item_properties`/`class_basics`/
 * `subclass_slot`/`stat_block`/`actions` ont maintenant un vrai schema Zod
 * (`src/core/schemas/rule-blocks/blocks.ts`) — mais ce ticket ne touche pas
 * l'import (`scripts/ingest-srd.ts`, V1-D2), donc aucune entree n'en a
 * encore reellement en base. Le manque reste attendu jusqu'a V1-D2, pas un
 * bug de celui-ci. `charges`/`prerequisites`/`traits`/
 * `spellcasting_progression` restent volontairement hors de cette liste :
 * trop d'entrees n'en ont legitimement pas (la plupart des objets n'ont pas
 * de charges, la plupart des dons n'ont pas de prerequis, toutes les
 * classes n'incantent pas) pour en faire une exigence globale par type.
 */
export const REQUIRED_BLOCKS: Partial<Record<EntryType, string[]>> = {
  // `effects` n'est attendu que sous condition (V3.1-1, `requiredBlocks.ts`).
  spell: ["spell_casting"],
  class: ["class_progression", "class_basics", "subclass_slot"],
  weapon: ["weapon"],
  armor: ["armor"],
  item: ["item_properties"],
  monster: ["stat_block", "actions"],
  background: ["background"],
  condition: ["condition_effects"],
  subclass: ["subclass_features"],
  species: ["species_traits"],
  magic_item: ["item_properties"],
  mount: ["item_properties"],
  language: ["language"],
  skill: ["skill"],
  gift: ["gift"],
  origin: ["origin"],
  creature_template: ["creature_template"],
};
