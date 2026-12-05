import { notFound } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { isAdultAge, sexualityAllowed } from "@/src/core/psyche/interests";
import { drawDilemmas } from "@/src/core/psyche/questionnaire";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getEntityById } from "@/src/server/repos/entities";
import { listCampaigns } from "@/src/server/services/campaigns";
import { canUserEditEntityById } from "@/src/server/services/permissions";
import { serverRng } from "@/src/server/services/rng";
import { getWorldBySlug } from "@/src/server/services/worlds";
import QuestionnairePsyche from "@/components/entities/psyche/QuestionnairePsyche";

/**
 * V3.2-36 — Le questionnaire de psyché d'une fiche : proposé après la
 * création d'un personnage joué (en solo, avant la scène d'ouverture,
 * `?suite=ouverture`) et par un bouton sur le bloc Personnalité d'une fiche
 * existante. Dix dilemmes tirés au hasard par le serveur à chaque passage.
 *
 * La sexualité n'est proposée qu'avec les romances actives, les scènes
 * intimes permises dans la partie solo et un âge connu d'au moins 18 ans
 * (specs/vie-du-monde.md §10.2).
 *
 * Lectures (docs/CABLAGE.md, C1) : le monde, la fiche, le droit d'écrire,
 * son bloc « character », la campagne et ses réglages, une fois par passage.
 */
export default async function QuestionnairePage({ params, searchParams }: { params: Promise<{ worldSlug: string; entityId: string }>; searchParams: Promise<{ suite?: string }> }) {
  const [{ worldSlug, entityId }, { suite }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const [world, user] = await Promise.all([getWorldBySlug(supabase, worldSlug), getAuthUser(supabase)]);
  if (!world || !user) notFound();
  const entity = await getEntityById(supabase, entityId);
  if (!entity || entity.world_id !== world.id) notFound();
  if (!(await canUserEditEntityById(supabase, { entityId: entity.id, userId: user.id }))) notFound();

  const [characterBlocks, campaigns] = await Promise.all([listBlocksByTypeForEntities(supabase, [entity.id], "character"), listCampaigns(supabase, world.id)]);
  const age = (characterBlocks[0]?.data as { age?: unknown } | null)?.age;
  const solo = campaigns.find((c) => c.mode === "solo") ?? null;
  const intimateScenesAllowed = solo ? parseTableSettings(await getCampaignTableSettingsRaw(supabase, solo.id)).recit.scenes_intimes : false;
  const sexualite = sexualityAllowed({ romancesActive: true, intimateScenesAllowed, isAdult: isAdultAge(typeof age === "number" ? age : null) });

  const suiteFinale = suite === "ouverture" ? "ouverture" : "fiche";
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
      <QuestionnairePsyche
        worldSlug={worldSlug}
        entityId={entity.id}
        entityName={entity.name}
        dilemmas={drawDilemmas(serverRng.nextInt(0x7fffffff))}
        sexualite={sexualite}
        suite={suiteFinale}
        passerHref={suiteFinale === "ouverture" ? `/m/${worldSlug}/joueur/ouverture` : `/m/${worldSlug}/f/${entity.slug}`}
      />
    </div>
  );
}
