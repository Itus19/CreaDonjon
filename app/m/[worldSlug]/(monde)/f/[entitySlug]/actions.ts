"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { overwriteCharacterFromWizardSchema } from "@/lib/characterCreator/schemas";
import { overwriteCharacterFromWizard } from "@/src/server/services/characterCreator";
import { poserParticularites } from "@/src/server/services/particularitesDuLieu";
import { z } from "zod";

export interface OverwriteCharacterFromWizardInput {
  entityId: string;
  expectedVersion: number;
  name: string;
  character: unknown;
  inventory?: unknown;
  spellcasting?: unknown;
  /** V4-326 : la foi, quand l'assistant l'a demandée. */
  faith?: string;
}

/**
 * Ecrase l'entite courante avec le personnage compose par l'assistant
 * (retour utilisateur : "Assistant de creation" lance depuis une fiche
 * existante) — jamais de redirection, contrairement a
 * `createCharacterFromWizardAction` : l'entite et son URL (slug) ne
 * changent jamais, seuls son nom et ses blocs sont mis a jour. Appelee
 * directement comme une fonction depuis `CharacterCreatorWizard.tsx`, meme
 * motif que `createCharacterFromWizardAction`.
 */
export async function overwriteCharacterFromWizardAction(
  worldSlug: string,
  input: OverwriteCharacterFromWizardInput
): Promise<{ error: string } | { ok: true; name: string; version: number }> {
  const parsed = overwriteCharacterFromWizardSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Données invalides." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "Non authentifié." };
  }

  const result = await overwriteCharacterFromWizard(supabase, {
    entityId: parsed.data.entityId,
    expectedVersion: parsed.data.expectedVersion,
    changedBy: user.id,
    name: parsed.data.name,
    character: parsed.data.character,
    inventory: parsed.data.inventory,
    spellcasting: parsed.data.spellcasting,
    faith: parsed.data.faith,
  });

  if (!result.ok) {
    const messages = {
      conflict: "Cette fiche a été modifiée entre-temps. Rechargez la page avant de réessayer.",
      forbidden: "Vous n'avez pas le droit de modifier cette fiche.",
      not_found: "Fiche introuvable.",
      system_kind: "Ce type de fiche ne se choisit pas à la main.",
    };
    return { error: messages[result.reason] };
  }

  revalidatePath(`/m/${worldSlug}`, "layout");
  return { ok: true, name: result.entity.name, version: result.entity.version };
}

const zPoserParticularites = z.object({
  entityId: z.string().uuid(),
  traits: z.object({ other_plane: z.boolean(), teleport_circle: z.boolean() }).strict(),
});

/**
 * V4-196 (esquisse 4 A) — les pastilles « Autre plan » et « Cercle de
 * téléportation » de l'en-tête d'une page de lieu. Règle 4 : entrée validée
 * par Zod ; le droit d'écrire est vérifié par le service (celui de la page).
 */
export async function poserParticularitesAction(worldSlug: string, input: unknown): Promise<{ error: string } | { ok: true }> {
  const parsed = zPoserParticularites.safeParse(input);
  if (!parsed.success) return { error: "Données invalides." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié." };
  const r = await poserParticularites(supabase, { entityId: parsed.data.entityId, userId: user.id, traits: parsed.data.traits });
  if (!r.ok) return { error: r.reason === "forbidden" ? "Vous n'avez pas le droit de modifier cette fiche." : "Cette fiche a été modifiée entre-temps. Rechargez la page." };
  revalidatePath(`/m/${worldSlug}`, "layout");
  return { ok: true };
}
