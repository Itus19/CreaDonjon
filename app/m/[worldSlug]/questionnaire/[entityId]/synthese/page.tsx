import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { destinationApresQuestionnaire, lireSuite } from "@/lib/questionnaire/suite";
import type { Locale } from "@/src/i18n/request";
import { PRONOUN_SETS } from "@/src/core/rules/pronouns";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import { zCharacterBlockData } from "@/src/core/schemas/blocks/character";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zWorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import { listBlocksForEntity } from "@/src/server/repos/blocks";
import { getEntityById } from "@/src/server/repos/entities";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { canUserEditEntityById } from "@/src/server/services/permissions";
import { resolveBlockReferences } from "@/src/server/services/referenceChips";
import { getWorldBySlug } from "@/src/server/services/worlds";
import SynthesePsyche from "@/components/entities/psyche/SynthesePsyche";

/**
 * V3.2-134 — la synthèse après le questionnaire de psyché : caractère,
 * tempérament, convictions, aspirations, intérêts et intimité d'un coup
 * d'œil, puis la suite (`?suite=`, liste fermée, `lib/questionnaire/suite.ts`).
 *
 * Réservée à qui peut modifier la fiche : elle montre l'intimité et les
 * vraies valeurs, comme l'éditeur (règle 5 : vérifié ici, côté serveur).
 *
 * Lectures (docs/CABLAGE.md, C1) : le monde, la fiche, le droit d'écrire, ses
 * blocs, puis le ruleset du monde et les noms des règles citées (espèce,
 * classes, historique), une fois par affichage.
 */
export default async function SynthesePage({ params, searchParams }: { params: Promise<{ worldSlug: string; entityId: string }>; searchParams: Promise<{ suite?: string }> }) {
  const [{ worldSlug, entityId }, { suite }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const [world, user] = await Promise.all([getWorldBySlug(supabase, worldSlug), getAuthUser(supabase)]);
  if (!world || !user) notFound();
  const entity = await getEntityById(supabase, entityId);
  if (!entity || entity.world_id !== world.id) notFound();
  if (!(await canUserEditEntityById(supabase, { entityId: entity.id, userId: user.id }))) notFound();

  const blocs = await listBlocksForEntity(supabase, entity.id);
  const lire = <T,>(type: string, schema: { safeParse: (d: unknown) => { success: true; data: T } | { success: false } }): T | null => {
    const bloc = blocs.find((b) => b.block_type === type);
    if (!bloc) return null;
    const lu = schema.safeParse(bloc.data);
    return lu.success ? lu.data : null;
  };
  const personnalite = lire("personality", zPersonalityBlockData);
  const convictions = lire("worldview", zWorldviewBlockData);
  const caractere = lire("character", zCharacterBlockData);

  const identite: string[] = [];
  if (caractere) {
    const refs: BlockReference[] = [caractere.species, ...caractere.classes.map((c) => c.class), caractere.background].filter((r): r is BlockReference => r !== null);
    const noms = refs.length > 0 ? await resolveBlockReferences(supabase, world, await getWorldDefaultRulesetId(supabase, world.id), (await getLocale()) as Locale, refs) : [];
    let i = 0;
    const nom = () => noms[i++]?.name ?? null;
    const espece = caractere.species ? nom() : null;
    const classes = caractere.classes.map((c) => `${nom() ?? ""} ${c.level}`.trim());
    const historique = caractere.background ? nom() : null;
    const t = await getTranslations("fiche.psyche.synthese");
    const pronoms = [...(caractere.pronouns?.sets ?? []).map((k) => PRONOUN_SETS.find((s) => s.key === k)?.label).filter(Boolean), caractere.pronouns?.custom].filter(Boolean).join("/");
    identite.push(...[espece, classes.join(" / ") || null, historique, pronoms ? t("pronoms", { pronoms }) : null].filter((l): l is string => Boolean(l)));
  }

  const suiteFinale = lireSuite(suite);
  return (
    // Cette route est directement sous AppShell (`overflow-hidden`, ADR 0025) : elle porte son propre défilement.
    <div className="h-full min-h-0 w-full overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <SynthesePsyche
          nom={entity.name}
          identite={identite}
          personnalite={personnalite}
          convictions={convictions}
          suiteHref={destinationApresQuestionnaire(worldSlug, entity.slug, suiteFinale)}
          ficheHref={`/m/${worldSlug}/f/${entity.slug}`}
          suiteEstFiche={suiteFinale === "fiche"}
        />
      </div>
    </div>
  );
}
