"use client";

import { useTranslations } from "next-intl";
import type { ArmorBlockData } from "@/src/core/schemas/rule-blocks";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";
import { ChampPoids, ChampPrix } from "@/components/rules/editeur/ChampsObjet";

const CATEGORIES = ["light", "medium", "heavy", "shield"] as const;

/**
 * V4-63, PR 5 — une armure ou un bouclier (`armor`, V1-D1), lu par la CA du
 * personnage (`armorAcModifier`) : catégorie en pastilles, CA de base, bonus
 * de Dextérité (et son plafond), Force minimale, désavantage en Discrétion,
 * poids et prix. Un bouclier ajoute sa CA et ne lit jamais la Dextérité.
 */
export default function BlocArmure({ data, onChange }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.armure");
  const d = data as ArmorBlockData;
  function sans<K extends keyof ArmorBlockData>(cle: K, valeur: ArmorBlockData[K] | undefined): ArmorBlockData {
    const suivant: ArmorBlockData = { ...d, [cle]: valeur };
    if (valeur === undefined) delete suivant[cle];
    return suivant;
  }
  function categorie(c: ArmorBlockData["category"]) {
    // Les valeurs du livre : la légère lit toute la Dextérité, l'intermédiaire jusqu'à +2, la lourde et le bouclier aucune.
    const suivant: ArmorBlockData = { ...d, category: c, dex_bonus: c === "light" || c === "medium" };
    if (c === "medium") suivant.max_dex_bonus = d.max_dex_bonus ?? 2;
    else delete suivant.max_dex_bonus;
    onChange(suivant);
  }
  const bouclier = d.category === "shield";

  return (
    <div className="flex flex-col gap-4">
      <Pastilles libelle={t("categorie")} valeur={d.category} options={CATEGORIES.map((c) => ({ value: c, label: t(`categories.${c}`) }))} onChange={categorie} />
      <div className="flex flex-wrap items-end gap-3">
        <ChampNombre libelle={bouclier ? t("bonusCa") : t("caDeBase")} entier valeur={d.base_ac} onChange={(n) => n !== undefined && onChange({ ...d, base_ac: n })} />
        {!bouclier && (
          <div className="flex flex-col gap-1 pb-1">
            <span className="text-xs text-ink-soft">{t("dexterite")}</span>
            <Pastille active={d.dex_bonus} onClick={() => onChange(d.dex_bonus ? { ...sans("max_dex_bonus", undefined), dex_bonus: false } : { ...d, dex_bonus: true })}>
              {t("ajouteDex")}
            </Pastille>
          </div>
        )}
        {!bouclier && d.dex_bonus && <ChampNombre libelle={t("plafondDex")} entier valeur={d.max_dex_bonus} onChange={(n) => onChange(sans("max_dex_bonus", n))} />}
        {!bouclier && <ChampNombre libelle={t("forceMin")} entier valeur={d.strength_minimum} onChange={(n) => onChange(sans("strength_minimum", n))} />}
        {!bouclier && (
          <div className="pb-1">
            <Pastille active={d.stealth_disadvantage === true} onClick={() => onChange(sans("stealth_disadvantage", d.stealth_disadvantage ? undefined : true))}>
              {t("discretion")}
            </Pastille>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <ChampPoids valeur={d.weight} onChange={(q) => onChange(sans("weight", q))} />
        <ChampPrix valeur={d.cost} onChange={(q) => onChange(sans("cost", q))} />
      </div>
    </div>
  );
}
