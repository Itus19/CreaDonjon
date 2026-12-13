import type { TargetedRollErrorReason } from "@/src/server/services/targetedRoll";

/** Les refus d'un jet ciblé, communs à la route du MJ et à celle du joueur (V3.1-107). */
export const TARGETED_ROLL_MESSAGES: Record<TargetedRollErrorReason, { status: number; error: string }> = {
  not_running: { status: 409, error: "Aucun combat en cours." },
  target_not_found: { status: 404, error: "Cible introuvable dans ce combat." },
  actor_not_found: { status: 404, error: "Acteur introuvable." },
  invalid_action: { status: 400, error: "Cette action ne va pas avec ce jet." },
  no_attack: { status: 400, error: "Cette action n'a pas de bonus d'attaque." },
  no_save_data: { status: 400, error: "Ce sort ne déclare pas de sauvegarde." },
  no_formula: { status: 400, error: "Cette action n'a pas de formule de dés." },
  no_slot_available: { status: 409, error: "Plus d'emplacement de ce niveau." },
  no_free_cast: { status: 409, error: "Plus de lancer sans emplacement pour ce sort : un repos le rend." },
  metamagic_refused: { status: 409, error: "Cette Métamagie ne joue pas : option non choisie, sort qui ne s’y prête pas, une option de trop, ou plus assez de points de sorcellerie." },
  wild_shape_no_spell: { status: 409, error: "Sous Forme sauvage, pas de sort : il faut d'abord reprendre sa forme." },
  wild_shape_costly_material: { status: 409, error: "Même avec Sorts de bête, un sort à composante coûteuse ou consumée ne se lance pas sous forme de Bête." },
  mouth_not_free: { status: 409, error: "Dans une zone de Silence, un sort à composante verbale ne peut pas être lancé." },
  not_a_weapon: { status: 400, error: "Cet objet n'est pas une arme." },
  item_not_found: { status: 404, error: "Objet ou sort introuvable sur la fiche." },
  not_a_spellcaster: { status: 400, error: "Ce personnage ne lance pas de sorts." },
  not_found: { status: 404, error: "Fiche introuvable." },
  invalid_target: { status: 422, error: "Cet effet ne peut pas viser cette cible." },
  untargetable: { status: 422, error: "L'arme spirituelle est un objet de sort : on ne peut pas la viser." },
  total_cover: { status: 422, error: "La cible est entièrement à l'abri (un mur sur la ligne) : on ne peut pas la viser directement." },
  familiar_cannot_attack: {
    status: 409,
    error: "Un familier n'attaque qu'avec le Pacte de la chaîne de son maître, qui lui cède une attaque (avec la Réaction du familier) ou, avec l'Engagement, son action Bonus : rien de cela n'est libre.",
  },
  gaze_link_missing: { status: 409, error: "Pour lancer depuis l'espace d'une créature, il faut la Perception transférée sur elle (action Bonus, jusqu'à la fin du prochain tour)." },
  gaze_too_far: { status: 409, error: "La créature liée est à plus de 18 m : le sort ne peut pas partir de son espace." },
  save_gm_only: { status: 409, error: "Un sort à jet de sauvegarde se résout par le MJ." },
  // V4-59 : un sort lancé depuis un objet du sac.
  item_attunement_required: { status: 400, error: "Cet objet demande un lien : harmonise-toi avec lui avant de t'en servir." },
  item_attunement_not_allowed: { status: 400, error: "Cet objet ne se lie qu'à certaines classes, et la tienne n'en est pas." },
  item_spell_missing: { status: 400, error: "Cet objet ne porte pas ce sort." },
  spell_not_on_class_list: { status: 400, error: "Ce sort n'est sur la liste d'aucune de tes classes : le parchemin reste illisible." },
  item_no_charges: { status: 409, error: "L'objet n'a plus assez de charges." },
  // V4-171 : l'Intervention divine.
  not_cleric_spell: { status: 409, error: "L'Intervention divine ne lance qu'un sort de la liste du Clerc." },
  level_too_high: { status: 409, error: "L'Intervention divine lance un sort du 5e niveau ou moins (Souhait seulement au niveau 20)." },
  reaction_spell: { status: 409, error: "L'Intervention divine ne lance pas un sort dont l'incantation est une réaction." },
  intervention_spent: { status: 409, error: "Intervention divine déjà employée : un repos long la rend (plusieurs après Souhait)." },
  no_divine_intervention: { status: 409, error: "Ce personnage n'a pas l'Intervention divine (Clerc 10)." },
};
