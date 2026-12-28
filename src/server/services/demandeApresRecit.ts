import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { demanderDeLAide } from "@/src/server/services/intrigues";
import { demanderDeLAideContreUneMenace } from "@/src/server/services/menaces";
import type { SoloTurnContext } from "@/src/server/services/turnContext";

type Demande = Omit<Parameters<typeof demanderDeLAide>[1], "intrigues" | "presents">;

/**
 * V3.2-112, V4-240 — Une fois le tour raconté, un PNJ du casting présent
 * demande de l'aide si la destinée le permet ; sinon, le proche d'une victime
 * d'une menace, ou la prime que la ville affiche. Décidé par le moteur seul,
 * d'après le contexte déjà lu, jamais d'après le récit : l'ancien récit
 * structuré et la conteuse (V4-17) l'appellent tous deux.
 * Best-effort : la narration est acquise ; le fait sert au tour suivant.
 */
export async function demanderDeLAideApresLeRecit(supabase: SupabaseClient<Database>, demande: Demande, contexte: Pick<SoloTurnContext, "npcs" | "intrigueStates" | "menaceStates" | "cityId">): Promise<void> {
  try {
    const commun = { ...demande, presents: contexte.npcs };
    const demandee = await demanderDeLAide(supabase, { ...commun, intrigues: contexte.intrigueStates });
    if (!demandee) await demanderDeLAideContreUneMenace(supabase, { ...commun, menaces: contexte.menaceStates, cityId: contexte.cityId });
  } catch (erreur) {
    console.error("Demande d'aide impossible", erreur);
  }
}
