import { z } from "zod";
import { zPlayStyle } from "@/src/core/remote/feed";
import { zWorldExport } from "@/src/core/schemas/worldExport";
import { zCalendarConfig } from "@/src/core/schemas/calendar";
import { zCampaignTableSettings } from "@/src/core/campaigns/tableSettings";
import { zReglagesDeNaissance } from "@/src/core/rules/reglagesDeNaissance";
import { zSourcesChoisies } from "@/src/core/rules/profil";
import { isGameSeed } from "@/src/core/worldgen/gameSeed";

/**
 * Un monde = une campagne (decision produit, prepa V2-G1 export/import) :
 * la creation d'un monde choisit desormais aussi son ruleset et son mode
 * de jeu, plutot que de laisser le monde sans campagne jusqu'a un second
 * passage par `CampaignsPanel.tsx` (qui ne sait plus creer de campagne,
 * seule celle-ci existe).
 */
export const createWorldSchema = z.object({
  name: z.string().trim().min(1, "Le nom est requis.").max(100, "100 caractères maximum."),
  rulesetId: z.string().uuid("Choisissez un ruleset."),
  mode: z.enum(["campaign", "solo"]),
  /** ADR 0103 : la façon de jouer d'une campagne à MJ humain, choisie dès la création. Absente : à table. */
  playStyle: zPlayStyle.default("table"),
});

/** Import de monde (V2-G1, dernier point) : mode choisi par la personne qui importe, jamais impose par le fichier — meme logique qu'a la creation. */
export const importWorldSchema = z.object({
  mode: z.enum(["campaign", "solo"]),
  data: zWorldExport,
  /** V3.2-90 : la graine saisie à l'écran de nouvelle partie (solo seulement) ; absente, elle est tirée au hasard. */
  worldSeed: z.number().refine(isGameSeed, "La graine est un entier de 1 à 4 294 967 295.").optional(),
  /** V4-418 : les règles de la partie, choisies à l'écran. Absent : celles du fichier (le SRD 5.2 pour une carte). */
  rulesetId: z.guid("Choisis un jeu de règles.").optional(),
  /** V4-421 : le calendrier et les réglages de la partie partent avec le monde, dans le même appel. */
  calendar: zCalendarConfig.optional(),
  reglages: zCampaignTableSettings.optional(),
  /** V4-416 : la source des domaines (règles ou monde) choisie à l'écran ; le service refuse celle que ces règles ne permettent pas. */
  sources: zSourcesChoisies.optional(),
  /** V5-37 : qui canalise, le budget de dons, les heures de départ. */
  birth: zReglagesDeNaissance.optional(),
});

/** Reglage du calendrier du monde (V2-H2, onglet MJ) : remplace le calendrier entier. */
export const updateCalendarSchema = zCalendarConfig;

/** Renommage (V2, retour utilisateur, ecran d'accueil) : jamais le slug — voir `updateWorldName` (repo). */
export const renameWorldSchema = z.object({
  worldId: z.guid(),
  name: z.string().trim().min(1, "Le nom est requis.").max(100, "100 caractères maximum."),
});

/**
 * Suppression definitive (V2, retour utilisateur, ecran d'accueil) : la
 * confirmation n'est pas un mot fixe (contrairement a `deleteAccountSchema`)
 * mais le nom EXACT du monde — verifie cote service, pas ici, puisque ce
 * schema ne connait pas le nom du monde concerne.
 */
export const deleteWorldSchema = z.object({
  worldId: z.guid(),
  confirmation: z.string().trim().min(1, "Tapez le nom du monde pour confirmer."),
});

export const updateWikiWelcomeMessageSchema = z.object({
  worldId: z.guid(),
  // "" (champ vide du formulaire) efface la personnalisation — l'appelant
  // retombe alors sur le message calcule (nom de la campagne), jamais une
  // chaine vide stockee.
  message: z.string().trim().max(500, "500 caractères maximum.").optional().or(z.literal("")),
});

/** Dupliquer un monde (V3-F3, ADR 0058) : le mode de la copie et si les règles suivent, choisis à chaque fois. */
export const duplicateWorldSchema = z.object({
  mode: z.enum(["campaign", "solo"]),
  rulesFollow: z.boolean(),
});

/** L'adresse d'une route de monde : son slug (V3.1-41, V3.1-59). Un paramètre d'URL est une entrée comme une autre (SECURITE.md §2). */
export const worldRouteParamsSchema = z.object({ worldSlug: z.string().min(1).max(200) });
