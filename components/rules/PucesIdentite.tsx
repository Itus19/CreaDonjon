"use client";

import { useTranslations } from "next-intl";
import type { RuleEntryBlockView } from "@/src/server/services/rules";
import LienRegle from "@/components/rules/LienRegle";
import { describePrerequisite } from "@/src/core/rules/prerequisites";
import { zFeatBlockData, zPrerequisitesBlockData } from "@/src/core/schemas/rule-blocks/featBlocks";
import { zConditionEffectsBlockData, zLanguageBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { SRD_CONDITION_EFFECTS } from "@/src/core/rules/etats";
import { zItemPropertiesBlockData, type ItemPropertiesBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { ITEM_RARITY_LABELS_FR } from "@/src/i18n/fr";
import { costText, LISTES_DE_SORTS_FR, quantityText } from "@/components/rules/blockContentRenderer";

/** Les blocs que la ligne de puces affiche à la place de leur section (esquisse A de V4-56). */
export const BLOCS_EN_PUCES = new Set(["feat", "prerequisites", "language"]);

/**
 * V4-56 (esquisse A, choisie par l'auteur le 9 décembre) — l'identité d'une
 * fiche de don, d'aptitude ou d'état en une ligne de puces sous son nom :
 * catégorie, prérequis, « Répétable » ; pour un état, les états qu'il inclut
 * (liens). Dans le wiki, les prérequis restent neutres : ils se colorent vus
 * depuis un personnage (création, montée de niveau).
 */
export default function PucesIdentite({ blocks, worldSlug }: { blocks: readonly RuleEntryBlockView[]; worldSlug: string }) {
  const t = useTranslations("regles.identite");
  const feat = zFeatBlockData.safeParse(blocks.find((b) => b.blockType === "feat")?.data);
  const prerequis = zPrerequisitesBlockData.safeParse(blocks.find((b) => b.blockType === "prerequisites")?.data);
  const etat = zConditionEffectsBlockData.safeParse(blocks.find((b) => b.blockType === "condition_effects")?.data);
  const inclus = etat.success ? (etat.data.effect?.conditions ?? []) : [];
  const objet = zItemPropertiesBlockData.safeParse(blocks.find((b) => b.blockType === "item_properties")?.data);
  const langue = zLanguageBlockData.safeParse(blocks.find((b) => b.blockType === "language")?.data);
  if (!langue.success && !feat.success && !prerequis.success && inclus.length === 0 && !objet.success) return null;

  const puce = "rounded-full border px-2 py-0.5 text-xs";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {feat.success && <span className={`${puce} border-accent/60 text-accent`}>{t(`categories.${feat.data.category}`)}</span>}
      {prerequis.success && prerequis.data.all.map((p, i) => <span key={i} className={`${puce} border-edge text-ink-soft`}>{describePrerequisite(p)}</span>)}
      {feat.success && feat.data.repeatable && <span className={`${puce} border-edge text-ink-soft`}>{t("repetable")}</span>}
      {langue.success && <span className={`${puce} border-accent/60 text-accent`}>{t(langue.data.rare ? "langueRare" : "langueCourante")}</span>}
      {langue.success && langue.data.species && (
        <LienRegle worldSlug={worldSlug} ruleKey={langue.data.species} className={`${puce} border-edge text-ink-soft underline underline-offset-2`}>
          {t("langueEspece")}
        </LienRegle>
      )}
      {objet.success && <PucesObjet data={objet.data} t={t} />}
      {inclus.length > 0 && <span className="text-xs text-ink-muted">{t("inclut")}</span>}
      {inclus.map((cle) => (
        <LienRegle key={cle} worldSlug={worldSlug} ruleKey={cle} className={`${puce} border-edge text-ink-soft underline underline-offset-2`}>
          {SRD_CONDITION_EFFECTS[cle]?.label.fr ?? cle}
        </LienRegle>
      ))}
    </div>
  );
}

/**
 * V4-59 (esquisse A, choisie par l'auteur le 10 décembre) — l'identité d'un objet en puces : catégorie, rareté
 * (en or), harmonisation et sa restriction, poids, prix, et ce que la fiche reçoit à l'obtention. Neutres dans le
 * wiki, comme les prérequis d'un don.
 */
function PucesObjet({ data, t }: { data: ItemPropertiesBlockData; t: ReturnType<typeof useTranslations> }) {
  const puce = "rounded-full border px-2 py-0.5 text-xs";
  const qui = data.attunement_by
    ? [...(data.attunement_by.classes ?? []).map((c) => LISTES_DE_SORTS_FR[c] ?? c), ...(data.attunement_by.spellcaster ? [t("lanceur")] : [])].join(", ")
    : data.attunement_restriction;
  return (
    <>
      {data.category && <span className={`${puce} border-edge text-ink-soft`}>{data.category}</span>}
      {data.rarity && <span className={`${puce} border-accent/60 text-accent`}>{ITEM_RARITY_LABELS_FR[data.rarity] ?? data.rarity}</span>}
      {data.requires_attunement && <span className={`${puce} border-edge text-ink-soft`}>{qui ? t("harmonisationPar", { qui }) : t("harmonisation")}</span>}
      {data.receives && <span className={`${puce} border-edge text-ink-soft`}>{t(`recoit.${data.receives}`)}</span>}
      {data.weight && <span className={`${puce} border-edge text-ink-soft`}>{quantityText(data.weight)}</span>}
      {data.cost && <span className={`${puce} border-edge text-ink-soft`}>{costText(data.cost)}</span>}
    </>
  );
}
