import { notFound, redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { listCampaigns } from "@/src/server/services/campaigns";
import { getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { listSceneChoices } from "@/src/server/services/soloScene";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { ACCROCHES, accrocheDeLaGraine } from "@/src/core/rules/ouverture";
import ChoixOuverture from "./ChoixOuverture";

/**
 * V3.2-93 — La dernière marche avant le premier tour : où et quand la partie
 * commence, et sur quelle accroche. Tout est tiré d'office (lieu au hasard,
 * accroche de la graine, heure de l'accroche) ; la personne qui joue peut
 * choisir autrement. On y revient tant que la partie n'est pas ouverte : sans
 * personnage, retour à la création ; scène déjà posée, droit à la partie.
 *
 * Lectures (docs/CABLAGE.md, C1) : la campagne, le personnage, la scène, les
 * lieux du monde et la graine, une fois par partie.
 */
export default async function OuverturePage({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const supabase = await createClient();
  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) notFound();
  const user = await getAuthUser(supabase);
  if (!user) notFound();
  const campaign = (await listCampaigns(supabase, world.id))[0] ?? null;
  if (!campaign || campaign.mode !== "solo") redirect(`/m/${worldSlug}/joueur`);
  const entityId = await getClaimedCharacterEntityId(supabase, { campaignId: campaign.id, userId: user.id });
  if (!entityId) redirect(`/m/${worldSlug}/joueur/nouveau-personnage`);
  const [scene, choix, graine] = await Promise.all([getSceneState(supabase, campaign.id), listSceneChoices(supabase, world.id), readGameSeed(supabase, campaign.id)]);
  // ADR 0130 : une scène en attente de relève repasse par ici, avec le nouveau personnage.
  if (scene && !scene.releve) redirect(`/m/${worldSlug}/joueur/solo`);

  const parDefaut = accrocheDeLaGraine(graine);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
      <ChoixOuverture
        worldSlug={worldSlug}
        lieux={choix.locations}
        accroches={ACCROCHES.map((a) => ({ id: a.id, titre: a.titre, heure: a.heure }))}
        accrocheDeLaGraine={parDefaut ? (ACCROCHES.find((a) => a.id === parDefaut)?.titre ?? null) : null}
      />
    </div>
  );
}
