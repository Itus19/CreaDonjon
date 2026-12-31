import { notFound } from "next/navigation";
import Link from "@/components/shared/Lien";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { listCampaigns } from "@/src/server/services/campaigns";
import { loadInitiativeScreen } from "@/src/server/services/initiativeScreen";
import type { Locale } from "@/src/i18n/request";
import InitiativeTracker from "@/components/shell/InitiativeTracker";
import RegisterPrimaryWindow from "@/components/shell/RegisterPrimaryWindow";

/**
 * Suivi d'initiative (V1-E4, specs/outils-mj.md §5) : outil d'ecran MJ
 * autonome, meme emplacement que Rencontres/Probabilites — retour
 * explicite de l'utilisateur ("cet outil doit etre disponible dans
 * l'onglet MJ pas ailleurs"). Un combat actif par campagne au plus dans
 * l'usage attendu (rien ne l'impose en base) : la page ouvre directement
 * dessus s'il y en a un, sinon propose "Lancer le combat" depuis Rencontres
 * ou de reprendre un combat termine dans "Mes combats".
 */
export default async function MjInitiativePage({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string }>;
  searchParams: Promise<{ campagne?: string }>;
}) {
  const { worldSlug } = await params;
  const { campagne } = await searchParams;
  const supabase = await createClient();
  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) notFound();

  const campaigns = await listCampaigns(supabase, world.id);
  const selected = campaigns.find((c) => c.id === campagne) ?? campaigns[0] ?? null;

  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("initiative");

  const ecran = selected ? await loadInitiativeScreen(supabase, { campaignId: selected.id, rulesetId: selected.rulesetId, locale }) : null;
  const activeCombat = ecran?.activeCombat ?? null;
  const combats = ecran?.combats ?? [];
  const pcOptions = ecran?.pcOptions ?? [];
  const monsters = ecran?.monsters ?? [];
  const conditions = ecran?.conditions ?? [];
  const etatsASource = ecran?.etatsASource ?? [];

  return (
    <div className="flex flex-col gap-4">
      <RegisterPrimaryWindow windowRef={{ kind: "mj", key: "initiative" }} name={t("titre")} badge="" homeHref={`/m/${worldSlug}/mj/initiative`} />
      <div>
        <h1 className="block-title text-base">{t("titre")}</h1>
        <p className="text-xs text-ink-muted">
          {t("description")}
        </p>
      </div>

      {campaigns.length === 0 ? (
        <p className="text-sm italic text-ink-muted">
          {t("aucuneCampagne")}
        </p>
      ) : (
        <>
          {campaigns.length > 1 && (
            <div className="flex flex-wrap gap-2 border-b border-edge/60 pb-2">
              {campaigns.map((c) => (
                <Link
                  key={c.id}
                  href={`/m/${worldSlug}/mj/initiative?campagne=${c.id}`}
                  className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                    selected?.id === c.id
                      ? "border-accent text-accent"
                      : "border-edge text-ink-soft hover:bg-panel-raised"
                  }`}
                >
                  {c.name}
                </Link>
              ))}
            </div>
          )}
          {selected && (
            <InitiativeTracker
              worldSlug={worldSlug}
              campaignId={selected.id}
              initialCombat={activeCombat}
              savedCombats={combats}
              pcOptions={pcOptions}
              monsters={monsters}
              conditions={conditions}
              etatsASource={etatsASource}
            />
          )}
        </>
      )}
    </div>
  );
}
