import { z } from "zod";
import { zCharacterBlockData } from "@/src/core/schemas/blocks/character";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zSpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import { zNaissanceChoisie } from "@/src/core/rules/naissanceChoisie";

/**
 * Sortie de l'assistant de creation de personnage (specs/wiki-liens-et-
 * personnages.md §B8) — appelee depuis une server action (`actions.ts`), pas
 * une route API, donc validee ici plutot que par `createBlockSchema` /
 * `createBlankEntitySchema` qui couvrent chacun un seul appel plus simple.
 */
/**
 * V3.2-104 — la description écrite à l'étape « Description » : des
 * paragraphes de texte brut, chacun éventuellement dissimulé avec sa
 * difficulté (V3.2-81). Le serveur en fait le bloc Texte de la fiche.
 */
export const zWizardDescription = z
  .array(
    z.object({
      text: z.string().trim().min(1, "Un paragraphe vide ne s'enregistre pas.").max(2000, "2000 caractères maximum par paragraphe."),
      concealedDc: z.number().int().min(5).max(30).nullable(),
    })
  )
  .max(12, "12 paragraphes au plus.");
export type WizardDescription = z.infer<typeof zWizardDescription>;

/** V4-326 — la foi du personnage telle que sa page l'écrit ; chaîne vide : aucune. */
const zFoi = z.string().trim().max(200, "200 caractères maximum.").optional();

export const createCharacterFromWizardSchema = z.object({
  worldId: z.guid(),
  name: z.string().trim().min(1, "Le nom est requis.").max(200, "200 caractères maximum."),
  character: zCharacterBlockData,
  inventory: zInventoryBlockData.optional(),
  spellcasting: zSpellcastingBlockData.optional(),
  description: zWizardDescription.optional(),
  faith: zFoi,
});

/**
 * Meme sortie d'assistant, mais pour ECRASER une entite EXISTANTE plutot que
 * d'en creer une (retour utilisateur : "Assistant de creation" lance depuis
 * une fiche) — `entityId`/`expectedVersion` remplacent `worldId`, memes
 * verrous de concurrence optimiste que `EditEntityForm.tsx`/`EntityBlocks.tsx`.
 */
export const overwriteCharacterFromWizardSchema = z.object({
  entityId: z.guid(),
  expectedVersion: z.number().int().nonnegative(),
  name: z.string().trim().min(1, "Le nom est requis.").max(200, "200 caractères maximum."),
  character: zCharacterBlockData,
  inventory: zInventoryBlockData.optional(),
  spellcasting: zSpellcastingBlockData.optional(),
  faith: zFoi,
});

/** V5-26 — un personnage sans classe : sa naissance, jamais ses niveaux ; le serveur en tire tout. `ouvert` : un personnage sans fiche, réclamé à la création. */
export const zCreerNaissance = z
  .object({
    naissance: zNaissanceChoisie,
    description: zWizardDescription.default([]),
    faith: zFoi,
    ouvert: z.object({ entityId: z.guid(), version: z.number().int().nonnegative() }).strict().optional(),
  })
  .strict();
export type CreerNaissanceInput = z.input<typeof zCreerNaissance>;

export const zVilleDeNaissance = z.object({ ville: z.guid() });
