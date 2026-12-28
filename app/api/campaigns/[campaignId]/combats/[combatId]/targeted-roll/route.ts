import { NextResponse, type NextRequest } from "next/server";
import { moineALaTable } from "@/src/server/services/moineSolo";
import { optionsAuJetALaTable } from "@/src/server/services/optionsAuJet";
import { getLocale } from "next-intl/server";
import { guardCombatRoute } from "@/lib/combats/routeGuard";
import { targetedRollSchema } from "@/lib/combats/schemas";
import { resolveTargetedRoll } from "@/src/server/services/targetedRoll";
import { temeriteParLaFiche } from "@/src/server/services/barbareSolo";
import { armeSacreeParLaFiche } from "@/src/server/services/armeSacree";
import { TARGETED_ROLL_MESSAGES as MESSAGES } from "@/lib/combats/targetedRollMessages";
import { chutesDeSelleALaTable } from "@/src/server/services/selleALaTable";
import type { Locale } from "@/src/i18n/request";
import { brancherLesSuitesAutomatiques } from "@/src/server/services/suitesAutomatiquesBranchees";

// V4-197 (Fragilisation occulte) : la suite d'une réaction automatique se joue par l'activation d'aptitude.
brancherLesSuitesAutomatiques();

type Params = { params: Promise<{ campaignId: string; combatId: string }> };


/**
 * V3.1-105 (ADR 0042) — « Cibler » : un jet résolu par le moteur contre un
 * participant du combat en cours, puis appliqué et journalisé. MJ seulement
 * (garde des routes de combat) : un joueur attend les changements signés
 * (ADR 0041, V3.1-104).
 */
export async function POST(request: NextRequest, { params }: Params) {
  const guard = await guardCombatRoute(params);
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = targetedRollSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  }

  const locale = (await getLocale()) as Locale;
  const acteur = parsed.data.actor;
  const result = await resolveTargetedRoll(guard.supabase, {
    campaignId: guard.params.campaignId,
    combatId: guard.params.combatId!,
    callerId: guard.userId,
    locale,
    input: parsed.data,
    // V4-130 : la Témérité demandée dans l'outil de dés s'active par la fiche du PJ.
    ...(acteur.kind === "character"
      ? {
            activerTemerite: temeriteParLaFiche(guard.supabase, { entityId: acteur.entityId, campaignId: guard.params.campaignId, callerId: guard.userId, callerIsGm: true, locale }),
            // V4-146 : l'Arme sacrée demandée dans l'outil de dés, par la fiche du PJ.
            activerArmeSacree: armeSacreeParLaFiche(guard.supabase, { entityId: acteur.entityId, campaignId: guard.params.campaignId, callerId: guard.userId, callerIsGm: true, locale }),
            // V4-172 : la frappe du moine (action Bonus, Déluge) et ses techniques aux dégâts, par la fiche du PJ.
            moine: moineALaTable(guard.supabase, { campaignId: guard.params.campaignId, callerId: guard.userId, callerIsGm: true, locale }),
            // V4-211 : les options au jet de ses règles qui jouent une activation.
            jouerLesOptions: optionsAuJetALaTable(guard.supabase, { campaignId: guard.params.campaignId, callerId: guard.userId, callerIsGm: true, locale }),
          }
      : {}),
  });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error, ...(result.detail ? { detail: result.detail } : {}) }, { status });
  }
  // V4-188 (esquisse 1A) : un coup qui met À terre (Renverser, bousculade) un cavalier ou sa monture : la sauvegarde de chute.
  // Une lecture des lignes ; rien d'autre sans cavalier. Une panne n'emporte pas le jet, déjà appliqué (le tour suivant rattrape).
  try {
    await chutesDeSelleALaTable(guard.supabase, { campaignId: guard.params.campaignId, combatId: guard.params.combatId!, userId: guard.userId, callerIsGm: true, locale });
  } catch (e) {
    console.error("V4-188 : chutes de selle non demandées après le jet ciblé", e);
  }
  return NextResponse.json(result, { status: 200 });
}
