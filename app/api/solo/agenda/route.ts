import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCampaignById, isCampaignGm } from "@/src/server/repos/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { AGENDA_KINDS, RENDEZ_VOUS_HEURES_MAX } from "@/src/core/worldgen/agenda";
import { ajouterAuAgenda, lireAgenda, retirerDeLAgenda } from "@/src/server/services/lifeAgenda";

/**
 * V3.2-32 — L'agenda d'une partie, à la main du MJ : lire, noter un
 * rendez-vous ou un état, retirer une ligne.
 *
 * Réservé au MJ du monde et au MJ de la partie : vérifié ici, avant toute
 * lecture (« refusé » avant « introuvable », docs/SECURITE.md §2), et de
 * nouveau par la RLS de `life_agenda`. Le service vérifie que la personne et
 * le lieu appartiennent au monde de la partie.
 */

const zCampaignId = z.string().uuid();

/** Un état sans fin vaut jusqu'à nouvel ordre ; deux mois au plus sinon. */
const ETAT_HEURES_MAX = 24 * 60;

const zAjout = z
  .object({
    campaignId: zCampaignId,
    whoEntityId: z.string().uuid(),
    kind: z.enum(AGENDA_KINDS),
    placeId: z.string().uuid().nullable(),
    startsAt: z.number().int().min(0).max(24 * 100_000),
    hours: z.number().int().min(1).max(ETAT_HEURES_MAX).nullable(),
    reason: z.string().trim().min(1).max(200),
  })
  .refine((b) => b.kind !== "agenda" || (b.placeId !== null && b.hours !== null && b.hours <= RENDEZ_VOUS_HEURES_MAX), {
    message: `Un rendez-vous a un lieu et dure de 1 à ${RENDEZ_VOUS_HEURES_MAX} heures.`,
  });

const zRetrait = z.object({ campaignId: zCampaignId, id: z.string().uuid() });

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
  if (!mj) return { erreur: NextResponse.json({ error: "Réservé au MJ de la partie." }, { status: 403 }) } as const;
  if (!campaign) return { erreur: NextResponse.json({ error: "Campagne introuvable." }, { status: 404 }) } as const;
  return { supabase, user, campaign } as const;
}

export async function GET(request: NextRequest) {
  const parsed = zCampaignId.safeParse(request.nextUrl.searchParams.get("campaignId"));
  if (!parsed.success) return NextResponse.json({ error: "Campagne invalide." }, { status: 400 });
  const ctx = await contexte(parsed.data);
  if ("erreur" in ctx) return ctx.erreur;
  const lignes = await lireAgenda(ctx.supabase, { campaignId: parsed.data });
  return NextResponse.json({ lignes }, { status: 200 });
}

export async function POST(request: NextRequest) {
  const parsed = zAjout.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const ctx = await contexte(parsed.data.campaignId);
  if ("erreur" in ctx) return ctx.erreur;
  const b = parsed.data;
  try {
    const res = await ajouterAuAgenda(ctx.supabase, {
      worldId: ctx.campaign.world_id,
      campaignId: b.campaignId,
      callerId: ctx.user.id,
      ligne: { who: { entityId: b.whoEntityId }, kind: b.kind, placeId: b.kind === "agenda" ? b.placeId : null, startsAt: b.startsAt, endsAt: b.hours === null ? null : b.startsAt + b.hours, reason: b.reason },
    });
    if (!res.ok) return NextResponse.json({ error: res.raison === "personne_inconnue" ? "Personne introuvable dans ce monde." : "Lieu introuvable dans ce monde." }, { status: 400 });
    return NextResponse.json({ ligne: res.ligne }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "La ligne n'a pas pu être notée." }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const parsed = zRetrait.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const ctx = await contexte(parsed.data.campaignId);
  if ("erreur" in ctx) return ctx.erreur;
  const retire = await retirerDeLAgenda(ctx.supabase, { campaignId: parsed.data.campaignId, callerId: ctx.user.id, id: parsed.data.id });
  return retire ? NextResponse.json({ ok: true }, { status: 200 }) : NextResponse.json({ error: "Ligne introuvable." }, { status: 404 });
}
