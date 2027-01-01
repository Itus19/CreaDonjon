import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { castSpellSchema } from "@/lib/characterActions/schemas";
import { castSpell, resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { annonceDeTeleportation } from "@/src/server/services/teleportationTable";
import { payerALaTable, REFUS_DE_PAYER_FR } from "@/src/server/services/magieDuMonde";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { REFUS_DE_RITUEL_FR, rituelDeLaTable } from "@/src/server/services/rituelALaTable";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { lumiereDuLanceurEnPlace } from "@/src/server/services/combatPerception";
import type { Locale } from "@/src/i18n/request";

const ERROR_MESSAGES: Record<string, string> = {
  not_found: "Fiche de personnage introuvable ou sans ruleset résolvable.",
  item_not_found: "Ce sort n'est pas connu par ce personnage.",
  not_a_weapon: "Erreur inattendue.",
  not_a_spellcaster: "Erreur inattendue.",
  no_slot_available: "Aucun emplacement disponible à ce niveau.",
  item_not_mastered: "L'objet ne répond pas : ton jet est raté.",
};

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, castSpellSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;

  const locale = (await getLocale()) as Locale;
  // V5-42 : la magie du monde se paie en points avant de partir ; forcé et brisé, le sort ne part pas.
  const fiche = await resolveCharacterActionContext(supabase, entityId, body.campaignId, locale);
  const rituel = body.ritual && body.campaignId ? await rituelDeLaTable(supabase, { entityId, campaignId: body.campaignId, userId, locale, heures: body.ritual.hours, aides: body.ritual.helpers }) : null;
  if (rituel && "refus" in rituel) return NextResponse.json({ error: REFUS_DE_RITUEL_FR[rituel.refus] }, { status: 409 });
  const paye = fiche && (await payerALaTable(supabase, { ctx: fiche, campaignId: body.campaignId, callerId: userId, cle: body.spellKey, locale, moteur: MOTEUR_DES_AFFLICTIONS, rituel }));
  if (paye && "refus" in paye) return NextResponse.json({ error: REFUS_DE_PAYER_FR[paye.refus] }, { status: 409 });
  if (paye && !paye.part) return NextResponse.json({ faits: paye.faits }, { status: 200 });
  if (rituel && !paye) return NextResponse.json({ error: "Ce sort ne se paie pas en points : son rituel suit les règles ordinaires." }, { status: 409 });
  const result = await castSpell(supabase, {
    entityId,
    campaignId: body.campaignId,
    spellKey: body.spellKey,
    slotLevel: paye ? paye.niveau : body.slotLevel,
    ...(paye ? { free: true } : {}),
    critical: body.critical,
    ...(body.convertTo ? { convertirEn: body.convertTo } : {}),
    actorUserId: userId,
    locale,
    // V4-110 (Maître des ombres) : la lumière à sa place, toutes les sources lues.
    lireLumiere: (ctx) => lumiereDuLanceurEnPlace(supabase, { campaignId: body.campaignId ?? null, ctx, locale }),
  });

  if ("error" in result) {
    return NextResponse.json({ error: ERROR_MESSAGES[result.error] }, { status: 400 });
  }
  // V4-147 (esquisse A) : un sort de téléportation s'annonce à la table ; jeton sur le plan, la pose est signée.
  if (result.teleport && body.campaignId) {
    const campaign = await getCampaign(supabase, body.campaignId);
    const callerIsGm = campaign ? await isWorldAdmin(supabase, { worldId: campaign.worldId, userId }) : false;
    const tp = result.teleport;
    const annonce = await annonceDeTeleportation(supabase, { campaignId: body.campaignId, entityId, entityName: tp.lanceur, cause: tp.nom, porteeM: tp.range_m, decrit: tp.to === "described", compagnons: tp.companions, callerIsGm, regle: body.spellKey, userId });
    return NextResponse.json({ ...result, ...(annonce ? { annonces: [annonce] } : {}), ...(paye ? { faits: paye.faits } : {}) }, { status: 200 });
  }
  return NextResponse.json({ ...result, ...(paye ? { faits: paye.faits } : {}) }, { status: 200 });
}
