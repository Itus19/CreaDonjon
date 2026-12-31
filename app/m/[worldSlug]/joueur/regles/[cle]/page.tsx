import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { ficheDeRegleAvecDanger } from "@/src/server/services/dangerDesCreatures";
import type { Locale } from "@/src/i18n/request";
import RuleEntryView from "@/components/rules/RuleEntryView";
import EnregistrerRecent from "@/components/shell/EnregistrerRecent";

/** Reutilise `RuleEntryView` tel quel (deja en lecture seule — une regle officielle ne se modifie jamais) — jamais `RegisterPrimaryWindow`/fenetres flottantes, hors de propos ici. */
export default async function JoueurRuleEntryPage({
  params,
}: {
  params: Promise<{ worldSlug: string; cle: string }>;
}) {
  const { worldSlug, cle } = await params;
  const supabase = await createClient();
  const locale = (await getLocale()) as Locale;
  const entry = await ficheDeRegleAvecDanger(supabase, worldSlug, cle, locale);
  if (!entry) notFound();

  return (
    <>
      <EnregistrerRecent worldSlug={worldSlug} espace="joueur-regles" titre={entry.name} type={entry.entryType} />
      <RuleEntryView entry={entry} worldSlug={worldSlug} playerRestricted />
    </>
  );
}
