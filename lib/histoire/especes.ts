import { z } from "zod";
import { zEspeceDePeuple, type EspeceDePeuple } from "@/src/core/worldgen/longevite";

const zReponse = z.object({ especes: z.array(zEspeceDePeuple) });

/** V4-41 — les espèces d'un jeu de règles (le SRD 5.2 sans choix) et ce qu'elles vivent ; liste vide si elles ne se lisent pas (la carte s'importe sans elles). */
export async function chargerLesEspeces(rulesetId?: string): Promise<EspeceDePeuple[]> {
  try {
    const res = await fetch(`/api/rulesets/especes${rulesetId ? `?ruleset=${encodeURIComponent(rulesetId)}` : ""}`);
    if (!res.ok) throw new Error(`réponse ${res.status}`);
    return zReponse.parse(await res.json()).especes;
  } catch (e) {
    console.error("Espèces des peuples illisibles", e);
    return [];
  }
}
