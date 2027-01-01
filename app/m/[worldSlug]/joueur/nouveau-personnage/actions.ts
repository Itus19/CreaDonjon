"use server";

import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createCharacterFromWizardSchema, overwriteCharacterFromWizardSchema, zCreerNaissance, type CreerNaissanceInput } from "@/lib/characterCreator/schemas";
import { createCharacterFromWizard } from "@/src/server/services/characterCreator";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { listCampaigns } from "@/src/server/services/campaigns";
import { descriptionRemplie } from "@/src/core/entities/descriptionPersonnage";
import { creerNaissanceChoisie } from "@/src/server/services/naissanceChoisie";
import type { Locale } from "@/src/i18n/request";
import { reclamerEtCreerFiche } from "@/src/server/services/choixPersonnage";
import type { CreateCharacterFromWizardInput } from "@/app/m/[worldSlug]/mj/creation-personnage/actions";
import type { OverwriteCharacterFromWizardInput } from "@/app/m/[worldSlug]/(monde)/f/[entitySlug]/actions";

/**
 * "Nouveau PJ" depuis la coquille joueuse (V3.1-10) : crée la fiche PUIS la
 * réclame immédiatement pour l'appelant dans la campagne de ce monde —
 * jamais une fiche flottante que le MJ devrait ensuite attribuer à la main
 * (contrairement à l'écran MJ, `mj/creation-personnage/actions.ts`, qui ne
 * fait que créer). Redirige vers l'onglet Personnage joueur, jamais la
 * fiche MJ ; en solo (V3.2-88), vers la partie. Dans les deux cas, le
 * questionnaire de psyché passe d'abord (V3.2-133).
 */
export async function createAndClaimCharacterAction(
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

  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) {
    return { error: "Monde introuvable." };
  }
  const campaign = (await listCampaigns(supabase, world.id))[0] ?? null;
  if (!campaign) {
    return { error: "Aucune campagne pour ce monde." };
  }
  const solo = campaign.mode === "solo";
  // V3.2-104 : en solo, l'IA raconte le personnage d'après sa description ; une phrase suffit, mais elle est exigée ici aussi.
  if (solo && !descriptionRemplie(parsed.data.description ?? [])) {
    return { error: "Décris ton personnage : une phrase suffit." };
  }

  const cree = await createCharacterFromWizard(supabase, {
    worldId: parsed.data.worldId,
    createdBy: user.id,
    name: parsed.data.name,
    character: parsed.data.character,
    inventory: parsed.data.inventory,
    spellcasting: parsed.data.spellcasting,
    // V3.1-100 : réclamée par `claim_campaign_character` (la joueuse n'écrit
    // plus directement dans `campaign_characters`), avant les blocs.
    claimInCampaignId: campaign.id,
    description: parsed.data.description,
    faith: parsed.data.faith,
  });

  revalidatePath(`/m/${worldSlug}`, "layout");
  // V3.2-36, V3.2-133 : le questionnaire de psyché, proposé et passable, dans tous les modes. Ensuite, en solo
  // (V3.2-88, V3.2-93), le personnage joué entre dans la partie par la scène d'ouverture ; sinon, l'onglet joueur.
  redirect(`/m/${worldSlug}/questionnaire/${cree.id}?suite=${solo ? "ouverture" : "joueur"}`);
}

const REFUS_DE_RECLAMER = {
  already_taken: "Ce personnage vient d'être pris par quelqu'un d'autre — reviens au choix pour en prendre un autre.",
  conflict: "Ton MJ vient de modifier cette fiche. Reviens au choix et rouvre-la avant de réessayer.",
  forbidden: "Tu n'as pas le droit d'écrire cette fiche.",
  not_found: "Fiche introuvable.",
} as const;

/**
 * V5-26 : la même entrée dans des règles sans classes. Le navigateur envoie une
 * naissance, jamais des niveaux : le serveur la refait et dit ce qui s'oppose.
 * Mêmes suites que les deux actions voisines, page nouvelle ou PJ ouvert.
 */
export async function creerMaNaissanceAction(worldSlug: string, input: CreerNaissanceInput): Promise<{ error: string } | void> {
  const parsed = zCreerNaissance.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Données invalides." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié." };
  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) return { error: "Monde introuvable." };
  const campaign = (await listCampaigns(supabase, world.id))[0] ?? null;
  if (!campaign) return { error: "Aucune campagne pour ce monde." };
  const solo = campaign.mode === "solo";
  const { naissance, description, faith, ouvert } = parsed.data;
  if (solo && !ouvert && !descriptionRemplie(description)) return { error: "Décris ton personnage : une phrase suffit." };

  const cree = await creerNaissanceChoisie(
    supabase,
    { worldId: world.id, worldSlug, campaignId: campaign.id, locale: (await getLocale()) as Locale, userId: user.id },
    { naissance, foi: faith, description, reclamer: true, ouvert },
  );
  if (!cree.ok) return { error: "refus" in cree ? cree.refus.join(" ") : REFUS_DE_RECLAMER[cree.reason] };

  revalidatePath(`/m/${worldSlug}`, "layout");
  if (ouvert) redirect(solo ? `/m/${worldSlug}/joueur/ouverture` : `/m/${worldSlug}/joueur?reclame=1`);
  redirect(`/m/${worldSlug}/questionnaire/${cree.entityId}?suite=${solo ? "ouverture" : "joueur"}`);
}

/**
 * V3.1-83 : un PJ ouvert sans fiche, choisi dans le carrousel. La joueuse le
 * réclame ICI, à la fin de l'assistant, puis la fiche s'écrit
 * (`reclamerEtCreerFiche`) : annuler l'assistant ne laisse rien derrière.
 */
export async function reclamerEtCreerFicheAction(
  worldSlug: string,
  input: OverwriteCharacterFromWizardInput
): Promise<{ error: string } | void> {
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

  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) {
    return { error: "Monde introuvable." };
  }
  const campaign = (await listCampaigns(supabase, world.id))[0] ?? null;
  const campaignId = campaign?.id ?? null;
  if (!campaignId) {
    return { error: "Aucune campagne pour ce monde." };
  }

  const result = await reclamerEtCreerFiche(supabase, {
    campaignId,
    userId: user.id,
    entityId: parsed.data.entityId,
    expectedVersion: parsed.data.expectedVersion,
    name: parsed.data.name,
    character: parsed.data.character,
    inventory: parsed.data.inventory,
    spellcasting: parsed.data.spellcasting,
    faith: parsed.data.faith,
  });
  if (!result.ok) return { error: REFUS_DE_RECLAMER[result.reason] };

  revalidatePath(`/m/${worldSlug}`, "layout");
  // ADR 0130 (2b) : en solo, un compagnon qui reprend retourne à la partie (l'ouverture l'y renvoie, la scène étant posée).
  redirect(campaign?.mode === "solo" ? `/m/${worldSlug}/joueur/ouverture` : `/m/${worldSlug}/joueur?reclame=1`);
}
