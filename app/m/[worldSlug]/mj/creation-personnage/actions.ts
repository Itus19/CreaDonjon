"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createCharacterFromWizardSchema } from "@/lib/characterCreator/schemas";
import { createCharacterFromWizard } from "@/src/server/services/characterCreator";

export interface CreateCharacterFromWizardInput {
  worldId: string;
  name: string;
  character: unknown;
  inventory?: unknown;
  spellcasting?: unknown;
  /** V3.2-104 : les paragraphes de l'étape « Description ». */
  description?: unknown;
  /** V4-326 : la foi du personnage. */
  faith?: string;
}

/**
 * Cree le personnage compose par l'assistant (V2-G1, ecran MJ) et redirige
 * vers sa fiche, après le questionnaire de psyché (V3.2-133). Appelee directement comme une fonction depuis le client
 * (pas un `<form action>`) : la donnee est un objet compose sur plusieurs
 * etapes, pas des champs de formulaire — meme mecanisme Next.js, juste un
 * autre point d'entree que `createBlankEntityAction`.
 */
export async function createCharacterFromWizardAction(
  worldSlug: string,
  input: CreateCharacterFromWizardInput
): Promise<{ error: string } | void> {
  const parsed = createCharacterFromWizardSchema.safeParse(input);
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

  const entity = await createCharacterFromWizard(supabase, {
    worldId: parsed.data.worldId,
    createdBy: user.id,
    name: parsed.data.name,
    character: parsed.data.character,
    inventory: parsed.data.inventory,
    spellcasting: parsed.data.spellcasting,
    description: parsed.data.description,
    faith: parsed.data.faith,
  });

  revalidatePath(`/m/${worldSlug}`, "layout");
  // V3.2-133 : le questionnaire de psyché d'abord, passable, puis la fiche.
  redirect(`/m/${worldSlug}/questionnaire/${entity.id}?suite=fiche`);
}
