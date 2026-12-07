"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { calendrierDeLaPartie, zNouvellePartie, type NouvellePartieInput } from "@/lib/solo/nouvellePartie";
import { isSuperadmin } from "@/src/server/services/account";
import { createWorldWithCampaign, updateCalendar } from "@/src/server/services/worlds";
import { startSoloGameWorld } from "@/src/server/services/worldExport";
import { writeTableSettings } from "@/src/server/services/tableSettings";
import { getWorldOwnerId } from "@/src/server/repos/worlds";

/**
 * V3.2-91 — Lance une partie solo depuis l'écran « Nouvelle partie » : un
 * monde vierge (`createWorldWithCampaign`) ou la copie d'un monde que l'on
 * possède (`startSoloGameWorld`, ADR 0126), avec sa graine, puis les
 * réglages choisis écrits sur la campagne neuve. Mène ensuite à la création
 * du personnage (V3.2-88).
 */
export async function lancerPartieSoloAction(input: NouvellePartieInput): Promise<{ error: string } | void> {
  const parsed = zNouvellePartie.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Formulaire invalide." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Session expirée, reconnecte-toi." };
  // V2-M2 : le solo est réservé au superadmin, vérifié ici et jamais seulement par l'écran.
  if (!(await isSuperadmin(supabase, user.id))) return { error: "Le mode solo est réservé au superadmin." };

  const donnees = parsed.data;
  let cree: { world: { id: string; slug: string }; campaign: { id: string } };
  if (donnees.source === "vierge") {
    cree = await createWorldWithCampaign(supabase, { ownerId: user.id, name: donnees.name, rulesetId: donnees.rulesetId, mode: "solo", worldSeed: donnees.worldSeed });
    // V3.2-184 : le calendrier choisi et sa date du jour (sans elle, ni âge ni saison ni date d'ouverture).
    await updateCalendar(supabase, cree.world.id, calendrierDeLaPartie(donnees.temps, donnees.worldSeed));
  } else {
    // Seul un monde à soi se copie : celui d'un autre emporterait ses secrets de MJ dans un monde dont on serait MJ.
    if ((await getWorldOwnerId(supabase, donnees.sourceWorldId)) !== user.id) return { error: "Seul un de tes mondes peut servir de départ." };
    cree = await startSoloGameWorld(supabase, { sourceWorldId: donnees.sourceWorldId, ownerId: user.id, name: donnees.name, worldSeed: donnees.worldSeed });
  }

  if (Object.keys(donnees.reglages).length > 0) {
    const ecrit = await writeTableSettings(supabase, { userId: user.id, campaignId: cree.campaign.id, patch: donnees.reglages });
    // La partie existe déjà : un réglage refusé ne la défait pas, il se refait depuis l'écran solo.
    if (typeof ecrit === "string") console.error("Réglages de la nouvelle partie non écrits", cree.campaign.id, ecrit);
  }

  revalidatePath("/");
  // V3.2-206 : le choix du personnage d'abord, avec les personnages tirés au sort.
  redirect(`/m/${cree.world.slug}/joueur`);
}
