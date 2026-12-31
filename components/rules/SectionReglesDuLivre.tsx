"use client";

import { useDeferredValue, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useWorldRuleEntriesEtat } from "@/components/blocks/useWorldRuleEntries";
import { RuleTypeGroup, useCleRegleCourante, useGroupesRegles } from "@/components/rules/SommaireRegles";
import { useExpandedGroups } from "@/components/rules/useExpandedGroups";

/**
 * Section « Règles » du sommaire du livre des joueuses (V4-391), sous les
 * catégories du wiki. La liste des règles n'est demandée que si on l'ouvre,
 * si on cherche, ou sur une fiche de règle : lire une fiche du wiki ne coûte
 * aucun appel de plus (docs/QUOTAS.md).
 */
export default function SectionReglesDuLivre({ worldSlug, base, query }: { worldSlug: string; base: string; query: string }) {
  const t = useTranslations("lecteur");
  const surLesRegles = usePathname().startsWith(base);
  const [pli, setPli] = useState<boolean | null>(null);
  const cherche = query.trim() !== "";
  const ouverte = cherche || (pli ?? surLesRegles);

  return (
    <div className="mt-4 border-t border-edge pt-3">
      <button
        type="button"
        onClick={() => setPli(!ouverte)}
        aria-expanded={ouverte}
        className="mb-2 flex w-full items-center gap-1 px-1 text-sm font-semibold text-ink"
      >
        <span className="w-3 text-xs">{ouverte ? "▾" : "▸"}</span>
        {t("regles")}
      </button>
      {ouverte && <ListeDesRegles worldSlug={worldSlug} base={base} query={query} />}
    </div>
  );
}

function ListeDesRegles({ worldSlug, base, query }: { worldSlug: string; base: string; query: string }) {
  const t = useTranslations("regles");
  const { entries, chargee } = useWorldRuleEntriesEtat(worldSlug);
  const requeteDifferee = useDeferredValue(query);
  const { groups, subclassesByParent, subspeciesByParent, classNameByKey } = useGroupesRegles(entries, requeteDifferee);
  // Catégories dans l'ordre de leur libellé, pas de leur clé anglaise.
  const libelles = t.raw("entryTypes") as Record<string, string>;
  const groupes = [...groups].sort(([a], [b]) => (libelles[a] ?? a).localeCompare(libelles[b] ?? b, "fr"));
  const { isExpanded, toggle } = useExpandedGroups(`creadonjon:expanded:regles-joueur:${worldSlug}`);
  const currentKey = useCleRegleCourante();
  const cherche = query.trim() !== "";

  if (!chargee) return <p className="px-1 text-sm text-ink-muted">{t("chargement")}</p>;
  if (groups.length === 0) return <p className="px-1 text-sm text-ink-muted">{t("aucuneRegleTrouvee")}</p>;

  return (
    <div className="flex flex-col gap-1">
      {groupes.map(([entryType, items]) => (
        <RuleTypeGroup
          key={entryType}
          entryType={entryType}
          items={items}
          worldSlug={worldSlug}
          currentKey={currentKey}
          childrenByParent={entryType === "class" ? subclassesByParent : entryType === "species" ? subspeciesByParent : undefined}
          classNameByKey={entryType === "feature" ? classNameByKey : undefined}
          // Une recherche déplie les catégories qui ont un résultat, sans toucher au pli mémorisé.
          collapsed={!cherche && !isExpanded(entryType)}
          onToggle={() => toggle(entryType)}
          base={base}
        />
      ))}
    </div>
  );
}
