import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { resolveCampaignId } from "@/src/server/services/campaigns";
import { vueDesAfflictions } from "@/src/server/services/afflictionsDuMj";
import PanneauDesAfflictions from "@/components/shell/afflictions/PanneauDesAfflictions";
import RegisterPrimaryWindow from "@/components/shell/RegisterPrimaryWindow";

/**
 * Outil MJ « Afflictions » (V4-94, option C de Gab) : exposer plusieurs
 * personnes à un poison, une contagion, la peur ou un grand stress, hors
 * combat ou non, et faire passer un jour. La vue arrive avec la page (C1).
 */
export default async function MjAfflictionsPage({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const supabase = await createClient();
  const [world, t] = await Promise.all([getWorldBySlug(supabase, worldSlug), getTranslations("afflictions")]);
  if (!world) notFound();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) notFound();
  const campaignId = await resolveCampaignId(supabase, world.id);
  const vue = campaignId ? await vueDesAfflictions(supabase, { campaignId, userId: user.id }) : null;

  return (
    <div className="flex flex-col gap-4">
      <RegisterPrimaryWindow windowRef={{ kind: "mj", key: "afflictions" }} name={t("titre")} badge="" homeHref={`/m/${worldSlug}/mj/afflictions`} />
      <div>
        <h1 className="block-title text-base">{t("titre")}</h1>
        <p className="text-xs text-ink-muted">{t("description")}</p>
      </div>
      {campaignId && vue && vue !== "forbidden" ? (
        <PanneauDesAfflictions campaignId={campaignId} vueInitiale={vue} />
      ) : (
        <p className="text-sm italic text-ink-muted">{t("aucuneCampagne")}</p>
      )}
    </div>
  );
}
