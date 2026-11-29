"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { MOMENTS } from "@/src/core/rules/ouverture";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { listCampaigns } from "@/src/server/services/campaigns";
import { getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { ouvrirLaPartie } from "@/src/server/services/ouverture";

const zOuverture = z.object({
  lieuId: z.string().uuid().nullable(),
  moment: z.enum(["accroche", ...(Object.keys(MOMENTS) as (keyof typeof MOMENTS)[])]),
  accrocheId: z.string().regex(/^[a-z-]{1,40}$/).nullable(),
});

/**
 * V3.2-93 — « Commencer la partie » : le moteur ouvre la scène (lieu, heure,
 * accroche), le journal en garde le premier tour, et l'IA raconte. Le
 * personnage joué est celui que la personne a réclamé ; la scène n'est posée
 * que par qui administre le monde (en solo, la personne qui joue), comme la
 * RLS de `scene_states` l'exige de toute façon.
 */
export async function commencerPartieAction(worldSlug: string, input: z.input<typeof zOuverture>): Promise<{ error: string } | void> {
  const parsed = zOuverture.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Données invalides." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié." };
  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) return { error: "Monde introuvable." };
  const campaign = (await listCampaigns(supabase, world.id))[0] ?? null;
  if (!campaign || campaign.mode !== "solo") return { error: "Ce monde n'a pas de partie solo." };
  if (!(await isWorldAdmin(supabase, { worldId: world.id, userId: user.id }))) return { error: "Seule la personne qui mène la partie peut l'ouvrir." };
  const playerEntityId = await getClaimedCharacterEntityId(supabase, { campaignId: campaign.id, userId: user.id });
  if (!playerEntityId) redirect(`/m/${worldSlug}/joueur/nouveau-personnage`);

  const ouverte = await ouvrirLaPartie(supabase, { worldId: world.id, campaignId: campaign.id, userId: user.id, playerEntityId, ...parsed.data });
  // Déjà ouverte (un double clic, un onglet resté ouvert) : on rejoint simplement la partie.
  if ("error" in ouverte && ouverte.error === "lieu_inconnu") return { error: "Ce lieu n'existe pas dans ce monde." };
  redirect(`/m/${worldSlug}/joueur/solo`);
}
