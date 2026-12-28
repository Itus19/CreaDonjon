import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { activateFeatureSchema } from "@/lib/characterActions/schemas";
import { activateFeature, type ActivateFeatureFailure } from "@/src/server/services/featureActivation";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import type { Locale } from "@/src/i18n/request";

/**
 * V3.1-130 (ADR 0060 §5) — « utiliser » une règle du personnage. Entrée Zod,
 * droit d'agir sur la fiche (garde commune, `canEditEntity`), puis le service :
 * le noyau vérifie et lance les dés côté serveur. Le MJ écrit directement ; un
 * joueur écrit par changement signé ce qui n'est pas à lui (ADR 0041, 0073).
 */
const MESSAGES: Record<ActivateFeatureFailure, string> = {
  not_found: "Fiche de personnage ou campagne introuvable.",
  feature_not_owned: "Ce personnage n'a pas cette règle.",
  no_activation_block: "Cette règle ne se joue pas (aucune activation déclarée).",
  unknown_activation: "Activation inconnue pour cette règle.",
  unknown_variant: "Variante inconnue pour cette activation.",
  requires_not_met: "Les conditions de cette activation ne sont pas remplies.",
  not_enough_resource: "Ressource insuffisante.",
  slot_too_low: "Il faut un emplacement d'au moins le niveau du sort.",
  no_target: "Choisissez au moins une cible.",
  too_many_targets: "Trop de cibles pour cette activation.",
  unknown_target: "Cible inconnue.",
  unknown_effect: "La règle pose un effet qu'elle ne décrit pas.",
  invalid_formula: "Une formule de cette règle n'a pas pu se calculer.",
  no_combat: "Aucun combat en cours pour viser ces cibles.",
  target_not_found: "Cette cible n'est pas dans le combat en cours.",
  untargetable: "L'arme spirituelle est un objet de sort : on ne peut pas la viser.",
  spell_not_known: "Ce personnage ne connaît pas ce sort.",
  no_slot_available: "Plus d'emplacement de ce niveau.",
  unknown_cast_option: "Cette option de lancement n'existe pas pour ce personnage.",
  token_required: "Cette utilisation n'existe que tant que l'effet qui l'accorde dure.",
  out_of_range: "Hors de portée sur le plan.",
  area_unplaced: "La zone ne se pose pas : jeton du lanceur, point ou direction manquant sur le plan.",
  target_out_of_area: "Cette cible n'est pas dans la zone.",
  teleport_too_far: "Ce point est hors de portée de la téléportation.",
  teleport_occupied: "Ce point est déjà occupé : choisis un espace libre.",
  teleport_unseen: "Tu ne vois pas ce point : la téléportation exige un espace que tu vois.",
  teleport_unlit: "Ce point est trop éclairé : il faut un espace dans la Lumière faible ou les Ténèbres.",
  no_teleport: "Cette option suit une téléportation : aucune téléportation récente à prolonger, ou elle a déjà la sienne.",
  target_unseen: "Le lanceur ne voit pas cette cible.",
  target_warded: "Sanctuaire : la sauvegarde de Sagesse est ratée. Choisis une autre cible, ou l'attaque est perdue.",
  amount_out_of_range: "Choisis une quantité entre 1 et le maximum permis.",
  removal_not_allowed: "Cet état ne peut pas être retiré par ce geste.",
  weapon_not_held: "Il faut tenir une arme de corps à corps pour l'imprégner.",
  item_not_held: "L'objet à consommer n'est pas dans l'inventaire.",
  limit_reached: "Déjà utilisée ce tour-ci : une seule fois par tour.",
  creature_not_allowed: "Cette forme n'est pas permise par le sort.",
  innate_uses_left: "Il reste un usage de Sorcellerie innée : les 2 points ne servent qu'une fois les usages épuisés.",
  target_filtered: "Cette créature ne peut pas être visée par cette règle (type, taille, état…).",
  effect_not_movable: "L'effet ne peut pas changer de cible : il n'est pas posé, ou sa cible n'est pas tombée.",
  bond_in_combat: "Le lien se noue par un rituel d'une heure : pas en plein combat.",
  rite_in_combat: "Ce rite dure une heure : pas en plein combat.",
  cost_not_expected: "Cette aptitude ne se joue pas à ce moment du tour.",
  bond_refused: "Cette arme ne peut pas être liée.",
  weapon_not_bonded: "Aucune arme liée à convoquer : choisis-en une.",
};
/** V4-197 : pourquoi le lien est refusé, dit en clair (le `detail` du service). */
const REFUS_DE_LIEN: Record<string, string> = {
  item_not_found: "Choisis une arme de ton sac.",
  bonded_to_other: "Elle est déjà liée à une autre créature.",
  attuned: "Quelqu'un est harmonisé avec elle.",
  too_many_bonds: "Tu as déjà assez d'armes liées : renonce d'abord à l'une d'elles.",
};

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, activateFeatureSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;

  const campaign = await getCampaign(supabase, body.campaignId);
  if (!campaign) return NextResponse.json({ error: MESSAGES.not_found }, { status: 404 });
  const callerIsGm = await isWorldAdmin(supabase, { worldId: campaign.worldId, userId });

  const locale = (await getLocale()) as Locale;
  const result = await activateFeature(supabase, {
    entityId,
    campaignId: body.campaignId,
    ruleKey: body.ruleKey,
    activationId: body.activationId,
    variantId: body.variantId,
    targetParticipantIds: body.targetParticipantIds,
    callerId: userId,
    callerIsGm,
    locale,
    ...(body.spell ? { spell: body.spell } : {}),
    ...(body.area ? { area: body.area } : {}),
    ...(body.destination ? { destination: body.destination } : {}),
    ...(body.amount !== undefined ? { amount: body.amount } : {}),
    ...(body.retraits !== undefined ? { retraits: body.retraits } : {}),
    ...(body.creature !== undefined ? { creature: body.creature } : {}),
    ...(body.sparedParticipantIds ? { sparedParticipantIds: body.sparedParticipantIds } : {}),
    ...(body.partage ? { partage: body.partage.parts ? { parts: body.partage.parts } : {} } : {}),
    ...(body.objetDuSac ? { objetDuSac: body.objetDuSac } : {}),
    ...(body.emplacement !== undefined ? { emplacement: body.emplacement } : {}),
    ...(body.apresUnSort ? { apresUnSort: body.apresUnSort } : {}),
    ...(body.renonce ? { renonce: body.renonce } : {}),
    // V4-197 (Chaos maîtrisé) : le dé gardé rejoue la seule table ; rien ne se paie une seconde fois.
    ...(body.tirageGarde !== undefined ? { tirageGarde: body.tirageGarde, skipBudget: true } : {}),
  });
  if (!result.ok) {
    const refus = result.reason === "bond_refused" && result.detail ? REFUS_DE_LIEN[result.detail] : undefined;
    const message = refus ? `${MESSAGES[result.reason]} ${refus}` : MESSAGES[result.reason];
    return NextResponse.json({ error: message, reason: result.reason, ...(result.detail ? { detail: result.detail } : {}) }, { status: 400 });
  }
  return NextResponse.json(result, { status: 200 });
}
