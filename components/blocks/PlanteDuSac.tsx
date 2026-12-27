"use client";

import { useTranslations } from "next-intl";
import { planteInconnue } from "@/src/core/rules/identification";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";

const BOUTON = "rounded-full border border-accent/50 bg-accent/10 px-2 py-0.5 text-xs text-accent transition-colors hover:bg-accent/20";

/**
 * V4-77 (esquisse A) — ce que la ligne du sac dit d'une chose cueillie. Reconnue : ses usages, en gris, et si elle se gâte (V4-78 : viande, poisson). Inconnue : la
 * pastille en pointillé, et en jeu « Goûter » et « Étudier », qui écrivent la phrase dans le champ. Une plante prise
 * pour son sosie a exactement l'air du sosie : rien ici ne sait qu'elle n'en est pas un.
 */
export default function PlanteDuSac({ item, onPhrase }: { item: InventoryItem; onPhrase?: (phrase: string) => void }) {
  const t = useTranslations("solo.nature");
  if (!item.wild) return null;
  if (!planteInconnue(item)) {
    const usages = (item.wild.uses ?? (item.wild.edible ? ["edible"] : [])).flatMap((u) => (t.has(`usages.${u}`) ? [t(`usages.${u}`)] : []));
    return usages.length > 0 ? <span className="text-xs text-ink-muted">{t("sertASac", { usages: usages.join(", ") })}{item.wild.fresh_until !== undefined && ` · ${t("frais")}`}</span> : null;
  }
  const signes = "label" in item ? item.label : "";
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="whitespace-nowrap rounded-full border border-dashed border-accent/70 px-2 py-0.5 text-xs text-accent">{t("planteInconnue")}</span>
      {onPhrase && (
        <>
          <button type="button" className={BOUTON} title={t("gouterAide")} onClick={() => onPhrase(t("gouterPhrase", { signes }))}>
            {t("gouter")}
          </button>
          <button type="button" className={BOUTON} title={t("etudierAide")} onClick={() => onPhrase(t("etudierPhrase", { signes }))}>
            {t("etudier")}
          </button>
        </>
      )}
    </span>
  );
}
