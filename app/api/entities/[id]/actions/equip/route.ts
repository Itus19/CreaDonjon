import { NextResponse, type NextRequest } from "next/server";
import { facteurDEnfilage } from "@/src/core/butin/objetAssemble";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { equipItemSchema } from "@/lib/characterActions/schemas";
import { setItemEquipped } from "@/src/server/services/inventoryActions";
import { interactionALEquipement } from "@/src/server/services/combatActionsRestantes";

const ERROR_RESPONSES = {
  not_found: { message: "Fiche introuvable.", status: 404 },
  forbidden: { message: "Vous n'avez pas le droit de modifier cet inventaire.", status: 403 },
  conflict: { message: "L'inventaire a été modifié entre-temps. Réessayez.", status: 409 },
  insufficient_funds: { message: "Fonds insuffisants, même en cassant des pièces plus grosses.", status: 400 },
  item_not_found: { message: "Cet objet n'est pas dans l'inventaire.", status: 404 },
  unknown_coin: { message: "Cette pièce n'existe pas dans le système monétaire de ce monde.", status: 400 },
  kept_item: { message: "Un effet retient cet objet : impossible de s'en séparer avant Délivrance des malédictions.", status: 409 },
  // V4-125, V5-51 : la limite d'harmonisation de la partie ; le nombre s'ajoute au message plus bas.
  attunement_full: { message: "Lien impossible : la limite d'objets liés est atteinte, délies-en un d'abord.", status: 400 },
  // V4-95 : le message vient du service (le nom de la malédiction) ; celui-ci est le repli.
  cursed: { message: "Une malédiction retient cet objet : le lien ne se rompt qu'après Délivrance des malédictions.", status: 409 },
} as const;

// Aucun interrupteur de table pour l'équipement : le droit d'éditer la fiche suffit, comme avant.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, equipItemSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;

  const result = await setItemEquipped(supabase, { entityId, itemId: body.itemId, equipped: body.equipped, attuned: body.attuned, actorUserId: userId, campaignId: body.campaignId });
  if ("error" in result) {
    const { message, status } = ERROR_RESPONSES[result.error];
    return NextResponse.json({ error: result.message ?? ("limit" in result && result.limit !== undefined ? `${message} (${result.limit} au plus)` : message) }, { status });
  }
  // V4-183, V4-185 : en combat, pendant son tour, équiper ou ranger se compte (interaction, action pour un bouclier, minutes pour une armure ; jamais bloquant).
  if (body.equipped !== undefined) {
    const objet = result.block.data.items.find((i) => i.id === body.itemId);
    try {
      const cleDeRegle = objet && "ref" in objet && objet.ref.kind === "rule" ? objet.ref.key : null;
      await interactionALEquipement(supabase, { entityId, userId, nomDeLObjet: objet && "label" in objet ? objet.label : (cleDeRegle?.replace(/-/g, " ") ?? "un objet"), cleDeRegle, enfiler: body.equipped, ...(objet ? { facteur: facteurDEnfilage(objet) } : {}) });
    } catch (e) {
      console.error("Interaction du changement d'équipement non comptée", e);
    }
  }
  // V4-95 : la malédiction déclenchée se dit à l'écran (en-tête, la réponse reste le bloc).
  return NextResponse.json(result.block, { status: 200, headers: result.malediction ? { "x-malediction": encodeURIComponent(result.malediction) } : {} });
}
