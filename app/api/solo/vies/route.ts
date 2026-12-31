import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { TEXTE_DU_MJ_MAX, type RefusDuFait } from "@/src/core/rules/mainSurLesVies";
import { EVENEMENTS_DE_VIE } from "@/src/core/worldgen/filDeVieEtat";
import { getCampaignById, isCampaignGm } from "@/src/server/repos/campaigns";
import { effacerUnFaitDeVie, lireLesViesDuMj, noterUnFaitDeVie } from "@/src/server/services/mainSurLesVies";
import { isWorldAdmin } from "@/src/server/services/permissions";

/**
 * V4-361 — Les fils de vie d'une partie, à la main du MJ : lire, écrire un
 * fait, retirer un fait de sa main. Réservé au MJ du monde et au MJ de la
 * partie, comme l'agenda : vérifié avant toute lecture (docs/SECURITE.md §2),
 * et de nouveau par la RLS de `scene_states`.
 */

const zCampaignId = z.string().uuid();
const zQui = z.string().min(1).max(200);
const zFait = z.object({ campaignId: zCampaignId, id: zQui, quoi: z.enum(EVENEMENTS_DE_VIE), texte: z.string().trim().max(TEXTE_DU_MJ_MAX), dit: z.boolean() });
const zRetrait = z.object({ campaignId: zCampaignId, id: zQui, saison: z.number().int(), quoi: z.enum(EVENEMENTS_DE_VIE) });

const REFUS: Record<RefusDuFait, string> = {
  figees: "Dans ce monde, la vie des gens est figée.",
  inconnue: "La partie ne suit pas la vie de cette personne.",
  morte: "Cette personne est morte : sa vie n'avance plus.",
  mineure: "Ni noces ni naissance pour une personne mineure ou d'âge inconnu.",
};

async function contexte(campaignId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { erreur: NextResponse.json({ error: "Non authentifié." }, { status: 401 }) } as const;
  const campaign = await getCampaignById(supabase, campaignId);
  const mj = campaign
    ? (await isWorldAdmin(supabase, { worldId: campaign.world_id, userId: user.id })) || (await isCampaignGm(supabase, { campaignId, userId: user.id }))
    : false;
  if (!campaign || !mj) return { erreur: NextResponse.json({ error: "Réservé au MJ de la partie." }, { status: 403 }) } as const;
  return { supabase, user, campaign } as const;
}

const invalide = (error: z.ZodError) => NextResponse.json({ error: error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });

export async function GET(request: NextRequest) {
  const parsed = zCampaignId.safeParse(request.nextUrl.searchParams.get("campaignId"));
  if (!parsed.success) return NextResponse.json({ error: "Campagne invalide." }, { status: 400 });
  const ctx = await contexte(parsed.data);
  if ("erreur" in ctx) return ctx.erreur;
  return NextResponse.json({ gens: await lireLesViesDuMj(ctx.supabase, parsed.data) }, { status: 200 });
}

export async function POST(request: NextRequest) {
  const parsed = zFait.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalide(parsed.error);
  const ctx = await contexte(parsed.data.campaignId);
  if ("erreur" in ctx) return ctx.erreur;
  const { campaignId, id, quoi, texte, dit } = parsed.data;
  const res = await noterUnFaitDeVie(ctx.supabase, { worldId: ctx.campaign.world_id, campaignId, userId: ctx.user.id, id, quoi, texte: texte || null, dit });
  return res.ok ? NextResponse.json({ gens: res.gens }, { status: 201 }) : NextResponse.json({ error: REFUS[res.raison] }, { status: 400 });
}

export async function DELETE(request: NextRequest) {
  const parsed = zRetrait.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalide(parsed.error);
  const ctx = await contexte(parsed.data.campaignId);
  if ("erreur" in ctx) return ctx.erreur;
  const gens = await effacerUnFaitDeVie(ctx.supabase, { ...parsed.data, userId: ctx.user.id });
  return gens ? NextResponse.json({ gens }, { status: 200 }) : NextResponse.json({ error: "Fait introuvable." }, { status: 404 });
}
