import { getLocale, getTranslations } from "next-intl/server";
import type { createClient } from "@/lib/supabase/server";
import type { Locale } from "@/src/i18n/request";
import { PRONOUN_SETS } from "@/src/core/rules/pronouns";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import { zCharacterBlockData } from "@/src/core/schemas/blocks/character";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { resolveBlockReferences } from "@/src/server/services/referenceChips";
import type { getWorldBySlug } from "@/src/server/services/worlds";

/**
 * V3.2-212 — les lignes d'identité de la synthèse du questionnaire (espèce,
 * classes, historique, pronoms), tirées du bloc `character` donné. Sorti de
 * l'ancienne page « synthèse » pour que l'aperçu du questionnaire les montre
 * avant d'appliquer. Une lecture : les noms des règles citées.
 */
export async function lignesIdentite(
  supabase: Awaited<ReturnType<typeof createClient>>,
  world: NonNullable<Awaited<ReturnType<typeof getWorldBySlug>>>,
  donneesCaractere: unknown,
): Promise<string[]> {
  const lu = zCharacterBlockData.safeParse(donneesCaractere);
  if (!lu.success) return [];
  const caractere = lu.data;
  const refs: BlockReference[] = [caractere.species, ...caractere.classes.map((c) => c.class), caractere.background].filter((r): r is BlockReference => r !== null);
  const noms = refs.length > 0 ? await resolveBlockReferences(supabase, world, await getWorldDefaultRulesetId(supabase, world.id), (await getLocale()) as Locale, refs) : [];
  let i = 0;
  const nom = () => noms[i++]?.name ?? null;
  const espece = caractere.species ? nom() : null;
  const classes = caractere.classes.map((c) => `${nom() ?? ""} ${c.level}`.trim());
  const historique = caractere.background ? nom() : null;
  const t = await getTranslations("fiche.psyche.synthese");
  const pronoms = [...(caractere.pronouns?.sets ?? []).map((k) => PRONOUN_SETS.find((s) => s.key === k)?.label).filter(Boolean), caractere.pronouns?.custom].filter(Boolean).join("/");
  return [espece, classes.join(" / ") || null, historique, pronoms ? t("pronoms", { pronoms }) : null].filter((l): l is string => Boolean(l));
}
