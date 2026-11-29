import { z } from "zod";
import { zCampaignTableSettings } from "@/src/core/campaigns/tableSettings";
import { isGameSeed } from "@/src/core/worldgen/gameSeed";

/**
 * V3.2-91 — ce que l'écran « Nouvelle partie » envoie au serveur. La carte
 * importée ne passe pas par ici : elle se convertit dans le navigateur et
 * part par la route d'import (un fichier de 7 Mo ne tient pas dans une
 * action serveur), puis ses réglages par la route des réglages de table.
 */
const zCommun = z.object({
  name: z.string().trim().min(1, "Le nom est requis.").max(100, "100 caractères maximum."),
  worldSeed: z.number().refine(isGameSeed, "La graine est un entier de 1 à 4 294 967 295."),
  reglages: zCampaignTableSettings,
});

export const zNouvellePartie = z.discriminatedUnion("source", [
  zCommun.extend({ source: z.literal("vierge"), rulesetId: z.guid() }),
  zCommun.extend({ source: z.literal("monde"), sourceWorldId: z.guid() }),
]);
export type NouvellePartieInput = z.input<typeof zNouvellePartie>;
