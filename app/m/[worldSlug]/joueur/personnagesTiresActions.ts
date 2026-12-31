"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { listCampaigns } from "@/src/server/services/campaigns";
import { getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { creerPersonnageTire, retirerPersonnage, type CartePersonnageTire } from "@/src/server/services/personnagesTires";
import type { Locale } from "@/src/i18n/request";

/**
 * V3.2-206 — Les gestes des personnages tirés au sort : « Retirer au sort »
 * (lecture seule) et « Jouer » (crée la fiche). Seule une partie solo en
 * propose ; le serveur refait le tirage, le navigateur ne fournit que la
 * classe (ou l'origine, V5-52) et le compteur (règle 4 : validés ici).
 */
const zTirage = z.object({
  classKey: z.string().trim().min(1).max(100),
  compteur: z.number().int().min(0).max(100_000),
});

type Partie =
  | { ok: true; ctx: { worldId: string; worldSlug: string; campaignId: string; locale: Locale; userId: string } }
  | { ok: false; error: string };

async function partieSoloSansPersonnage(worldSlug: string): Promise<Partie> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Non authentifié." };
  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) return { ok: false, error: "Monde introuvable." };
  const campaign = (await listCampaigns(supabase, world.id))[0] ?? null;
  if (!campaign || campaign.mode !== "solo") return { ok: false, error: "Les personnages tirés au sort n'existent qu'en partie solo." };
  if (await getClaimedCharacterEntityId(supabase, { campaignId: campaign.id, userId: user.id })) {
    return { ok: false, error: "Tu joues déjà un personnage dans cette partie." };
  }
  return { ok: true, ctx: { worldId: world.id, worldSlug, campaignId: campaign.id, locale: (await getLocale()) as Locale, userId: user.id } };
}

export async function retirerPersonnageAction(worldSlug: string, input: unknown): Promise<{ carte: CartePersonnageTire } | { error: string }> {
  const parsed = zTirage.safeParse(input);
  if (!parsed.success) return { error: "Tirage invalide." };
  const partie = await partieSoloSansPersonnage(worldSlug);
  if (!partie.ok) return { error: partie.error };
  const carte = await retirerPersonnage(await createClient(), partie.ctx, parsed.data.classKey, parsed.data.compteur);
  return carte ? { carte } : { error: "Les règles de la partie ne connaissent pas ce personnage." };
}

export async function jouerPersonnageTireAction(worldSlug: string, input: unknown): Promise<{ error: string } | void> {
  const parsed = zTirage.safeParse(input);
  if (!parsed.success) return { error: "Tirage invalide." };
  const partie = await partieSoloSansPersonnage(worldSlug);
  if (!partie.ok) return { error: partie.error };
  const cree = await creerPersonnageTire(await createClient(), partie.ctx, parsed.data.classKey, parsed.data.compteur);
  if (!cree.ok) {
    return { error: cree.reason === "sans_ruleset" ? "Ce monde n'a pas de règles actives." : "Les règles de la partie ne connaissent pas ce personnage." };
  }
  revalidatePath(`/m/${worldSlug}`, "layout");
  // Comme un personnage de l'assistant (V3.2-133, V3.2-93) : le questionnaire de psyché, puis l'ouverture de la partie.
  redirect(`/m/${worldSlug}/questionnaire/${cree.entityId}?suite=ouverture`);
}
