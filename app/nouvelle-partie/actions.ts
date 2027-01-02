"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { calendrierDeLaPartie, zNouvellePartie, type NouvellePartieInput } from "@/lib/solo/nouvellePartie";
import { peutJouerEnSolo } from "@/src/server/services/account";
import { createWorldWithCampaign } from "@/src/server/services/worlds";
import { startSoloGameWorld } from "@/src/server/services/worldExport";
import { getWorldOwnerId } from "@/src/server/repos/worlds";

/**
 * V3.2-91 — Lance une partie solo depuis l'écran « Nouvelle partie » : un
 * monde vierge (`createWorldWithCampaign`) ou la copie d'un monde que l'on
 * possède (`startSoloGameWorld`, ADR 0126), avec sa graine, son
 * calendrier et ses réglages, le tout dans la même écriture (V4-421). Mène ensuite à la création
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
  if (!(await peutJouerEnSolo(supabase, user.id))) return { error: "Le mode solo est réservé au superadmin." };

  const donnees = parsed.data;
  let slug: string;
  try {
    if (donnees.source === "vierge") {
      const { name, rulesetId, worldSeed, reglages } = donnees;
      // V3.2-184 : le calendrier choisi et sa date du jour (sans elle, ni âge ni saison ni date d'ouverture).
      const cree = await createWorldWithCampaign(supabase, { ownerId: user.id, name, rulesetId, mode: "solo", worldSeed, calendar: calendrierDeLaPartie(donnees.temps, worldSeed), reglages });
      slug = cree.world.slug;
    } else {
      // Seul un monde à soi se copie : celui d'un autre emporterait ses secrets de MJ dans un monde dont on serait MJ.
      if ((await getWorldOwnerId(supabase, donnees.sourceWorldId)) !== user.id) return { error: "Seul un de tes mondes peut servir de départ." };
      const cree = await startSoloGameWorld(supabase, { sourceWorldId: donnees.sourceWorldId, ownerId: user.id, name: donnees.name, worldSeed: donnees.worldSeed, reglages: donnees.reglages });
      slug = cree.world.slug;
    }
  } catch (error) {
    // V4-421 : le monde entamé a été retiré ; l'écran garde les choix et propose de réessayer.
    console.error("Lancement de la partie en échec", error);
    return { error: error instanceof Error ? error.message : "La partie n'a pas pu être créée." };
  }

  revalidatePath("/");
  // V3.2-206 : le choix du personnage d'abord, avec les personnages tirés au sort.
  redirect(`/m/${slug}/joueur`);
}
