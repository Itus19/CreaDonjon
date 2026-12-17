import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { resolveCampaignId } from "@/src/server/services/campaigns";
import { vueDuMilieu } from "@/src/server/services/milieuALaTable";
import PanneauDuMilieu from "@/components/shell/milieu/PanneauDuMilieu";
import RegisterPrimaryWindow from "@/components/shell/RegisterPrimaryWindow";

/**
 * Outil MJ « Milieu » (V4-92, esquisse A) : les dangers du milieu de la
 * scène, lus dans la météo ou posés d'un geste, et « Une heure passe ». La
 * vue arrive avec la page (C1).
 */
export default async function MjMilieuPage({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const supabase = await createClient();
  const [world, t] = await Promise.all([getWorldBySlug(supabase, worldSlug), getTranslations("milieu")]);
  if (!world) notFound();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) notFound();
  const campaignId = await resolveCampaignId(supabase, world.id);
  const vue = campaignId ? await vueDuMilieu(supabase, { campaignId, userId: user.id }) : null;
  const lisible = vue && vue !== "forbidden" && vue !== "not_found" ? vue : null;

  return (
    <div className="flex flex-col gap-4">
      <RegisterPrimaryWindow windowRef={{ kind: "mj", key: "milieu" }} name={t("titre")} badge="" homeHref={`/m/${worldSlug}/mj/milieu`} />
      <div>
        <h1 className="block-title text-base">{t("titre")}</h1>
        <p className="text-xs text-ink-muted">{t("description")}</p>
      </div>
      {campaignId && lisible ? (
        <PanneauDuMilieu campaignId={campaignId} vueInitiale={lisible} />
      ) : (
        <p className="text-sm italic text-ink-muted">{t("aucuneCampagne")}</p>
      )}
    </div>
  );
}
