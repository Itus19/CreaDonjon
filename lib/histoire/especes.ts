import { z } from "zod";
import { PROFILS, type ContenuDuRuleset } from "@/src/core/rules/profil";
import { zEspeceDePeuple, type EspeceDePeuple } from "@/src/core/worldgen/longevite";
import { zSortDuMonde } from "@/src/core/worldgen/sortsDeLaVille";

const zContenu = z.object({ classes: z.boolean(), especes: z.boolean(), langues: z.boolean(), objets: z.boolean(), prix: z.boolean(), sorts: z.boolean(), magieComposee: z.boolean() }) satisfies z.ZodType<ContenuDuRuleset>;
const zReponse = z.object({ especes: z.array(zEspeceDePeuple), profil: z.enum(PROFILS).optional(), contenu: zContenu.optional(), /** V5-38 : ce que l'histoire peut trouver, quand la magie vient du monde. */ sorts: z.array(zSortDuMonde).optional() });

/** V4-417 — ce qu'un jeu de règles apporte à un départ. Sans profil (demande sans ruleset, ou lecture en échec), l'écran garde les défauts communs. */
export type ReglesDuDepart = z.infer<typeof zReponse>;

/** V4-41 — les espèces d'un jeu de règles (le SRD 5.2 sans choix) et ce qu'elles vivent ; liste vide si elles ne se lisent pas (la carte s'importe sans elles). */
export async function chargerLesRegles(rulesetId?: string): Promise<ReglesDuDepart> {
  try {
    const res = await fetch(`/api/rulesets/especes${rulesetId ? `?ruleset=${encodeURIComponent(rulesetId)}` : ""}`);
    if (!res.ok) throw new Error(`réponse ${res.status}`);
    return zReponse.parse(await res.json());
  } catch (e) {
    console.error("Espèces des peuples illisibles", e);
    return { especes: [] };
  }
}

export const chargerLesEspeces = async (rulesetId?: string): Promise<EspeceDePeuple[]> => (await chargerLesRegles(rulesetId)).especes;
