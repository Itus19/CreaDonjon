"use client";

import { useTranslations } from "next-intl";
import { denreeAlteree } from "@/src/core/economie/denreesAlterees";
import { sertTelleQuelle } from "@/src/core/nature/clesDAlteration";
import { planteInconnue } from "@/src/core/rules/identification";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";

const BOUTON = "rounded-full border border-accent/50 bg-accent/10 px-2 py-0.5 text-xs text-accent transition-colors hover:bg-accent/20";

/**
 * V4-77 (esquisse A) — ce que la ligne du sac dit d'une chose cueillie. Reconnue : ses usages, en gris, et si elle se gâte (V4-78 : viande, poisson). Inconnue : la
 * pastille en pointillé, et en jeu « Goûter » et « Étudier », qui écrivent la phrase dans le champ. Une plante prise
 * pour son sosie a exactement l'air du sosie : rien ici ne sait qu'elle n'en est pas un.
 *
 * V4-99 (esquisse A) — un pied altéré par la magie : su, la pastille « altérée », ce qu'il fait en une phrase, et
 * « Employer » en jeu s'il sert tel quel ; pas su, la pastille pointillée « étrange » et son signe, sans rien de plus.
 *
 * V4-103 — une denrée altérée, en lot ou à la portion : la même pastille, ce qu'elle fait, et « Ouvrir », « Boire » ou
 * « Manger » en jeu.
 *
 * V4-100 — ce qu'une bête altérée a laissé : de quoi c'est fait, et à qui ça se vend.
 */
export default function PlanteDuSac({ item, onPhrase }: { item: InventoryItem; onPhrase?: (phrase: string) => void }) {
  const t = useTranslations("solo.nature");
  if (item.remains) return <span className="text-xs text-ink-muted">{t(`restes.${item.remains.kind}`)}</span>;
  const nom = "label" in item ? item.label : "";
  const denree = denreeAlteree(item.trade_good ?? item.wild?.species ?? "");
  if (denree) {
    const ouvre = item.trade_good !== undefined && denree.portions !== null;
    const geste = ouvre ? "ouvrir" : item.wild ? "employer" : null;
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="whitespace-nowrap rounded-full border border-accent/70 bg-accent/10 px-2 py-0.5 text-xs text-accent">{t("alteree")}</span>
        <span className="text-xs text-ink-soft">{t(`denrees.${denree.propriete}`)}</span>
        {onPhrase && geste && (
          <button type="button" className={BOUTON} title={t(`${geste}Aide`)} onClick={() => onPhrase(t(ouvre ? "ouvrirPhrase" : denree.nature === "vin" ? "boirePhrase" : "mangerPhrase", { nom }))}>
            {t(geste === "ouvrir" ? "ouvrir" : denree.nature === "vin" ? "boire" : "manger")}
          </button>
        )}
      </span>
    );
  }
  if (!item.wild) return null;
  const { altered, sign } = item.wild;
  if (altered || sign) {
    const gestes = sign ? (["gouterEtrange", "etudierEtrange"] as const) : sertTelleQuelle(altered!) ? (["employer"] as const) : [];
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs text-accent ${sign ? "border-dashed border-accent/70" : "border-accent/70 bg-accent/10"}`}>{t(sign ? "etrange" : "alteree")}</span>
        <span className="text-xs text-ink-soft">{sign ? sign.charAt(0).toUpperCase() + sign.slice(1) + "." : t(`alterations.${altered!}`)}</span>
        {onPhrase &&
          gestes.map((g) => (
            <button key={g} type="button" className={BOUTON} title={t(`${g}Aide`)} onClick={() => onPhrase(t(`${g}Phrase`, { nom }))}>
              {t(g === "gouterEtrange" ? "gouter" : g === "etudierEtrange" ? "etudier" : g)}
            </button>
          ))}
      </span>
    );
  }
  if (!planteInconnue(item)) {
    const usages = (item.wild.uses ?? (item.wild.edible ? ["edible"] : [])).flatMap((u) => (t.has(`usages.${u}`) ? [t(`usages.${u}`)] : []));
    return usages.length > 0 ? <span className="text-xs text-ink-muted">{t("sertASac", { usages: usages.join(", ") })}{item.wild.fresh_until !== undefined && ` · ${t("frais")}`}</span> : null;
  }
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="whitespace-nowrap rounded-full border border-dashed border-accent/70 px-2 py-0.5 text-xs text-accent">{t("planteInconnue")}</span>
      {onPhrase && (
        <>
          <button type="button" className={BOUTON} title={t("gouterAide")} onClick={() => onPhrase(t("gouterPhrase", { signes: nom }))}>
            {t("gouter")}
          </button>
          <button type="button" className={BOUTON} title={t("etudierAide")} onClick={() => onPhrase(t("etudierPhrase", { signes: nom }))}>
            {t("etudier")}
          </button>
        </>
      )}
    </span>
  );
}
