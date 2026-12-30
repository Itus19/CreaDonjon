import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardCombatRoute } from "@/lib/combats/routeGuard";
import { apercuDegagement, seDegagerALaTable, type RefusDegagement } from "@/src/server/services/degagementALaTable";
import type { Locale } from "@/src/i18n/request";
import { brancherLesEclats } from "@/src/server/services/zonesALaTable";

// V4-258 : une créature convoquée qui part d'ici peut exploser (`eclatsDesConvoques.ts`).
brancherLesEclats();

/**
 * V4-156 (esquisse A, choix de l'auteur du 12 décembre 2026) — « Se dégager ▸ » : un monstre empoigné tente
 * de se dégager. GET : l'aperçu de la rangée (compétence, bonus, DD, qui le tient), lu quand la rangée
 * s'affiche, sans écriture. POST : le serveur lance le test (règle 8) ; réussi, la fenêtre de réaction des PJ.
 * MJ seulement (`guardCombatRoute`, revérifié par le service). Aucun corps : l'adresse suffit (validée par Zod).
 */
type Params = { params: Promise<{ campaignId: string; combatId: string; participantId: string }> };

const MESSAGES: Record<RefusDegagement, { status: number; error: string }> = {
  not_found: { status: 404, error: "Combat ou participant introuvable." },
  not_running: { status: 409, error: "Le combat n'est pas en cours." },
  forbidden: { status: 403, error: "Seul le MJ fait agir un monstre." },
  pas_empoigne: { status: 409, error: "Ce participant n'est pas empoigné." },
  sans_agrippeur: { status: 409, error: "On ne sait pas qui le tient : pose l'état Empoigné avec « par qui »." },
  fiche_illisible: { status: 422, error: "La fiche du monstre ou de qui le tient est illisible." },
};

async function porte(params: Params["params"]) {
  const guard = await guardCombatRoute(params);
  if (!guard.ok) return guard;
  const locale = (await getLocale()) as Locale;
  return { ...guard, args: { campaignId: guard.params.campaignId, combatId: guard.params.combatId!, participantId: guard.params.participantId!, userId: guard.userId, locale } };
}

export async function GET(_request: NextRequest, { params }: Params) {
  const g = await porte(params);
  if (!g.ok) return g.response;
  const r = await apercuDegagement(g.supabase, g.args);
  if (!r.ok) return NextResponse.json(MESSAGES[r.reason], { status: MESSAGES[r.reason].status });
  return NextResponse.json(r.apercu, { status: 200 });
}

export async function POST(_request: NextRequest, { params }: Params) {
  const g = await porte(params);
  if (!g.ok) return g.response;
  const r = await seDegagerALaTable(g.supabase, g.args);
  if (!r.ok) return NextResponse.json(MESSAGES[r.reason], { status: MESSAGES[r.reason].status });
  return NextResponse.json(r, { status: 200 });
}
