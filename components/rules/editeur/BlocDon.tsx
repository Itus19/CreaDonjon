"use client";

import { useTranslations } from "next-intl";
import Checkbox from "@/components/shared/Checkbox";
import { FEAT_CATEGORIES, type FeatBlockData } from "@/src/core/schemas/rule-blocks/featBlocks";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { Pastilles } from "@/components/rules/editeur/Pastilles";

/** V4-63 — l'identité d'un don (bloc `feat`, V4-56) : sa catégorie en pastilles, et s'il se reprend. */
export default function BlocDon({ data, onChange }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.don");
  const tc = useTranslations("regles.identite");
  const d = data as FeatBlockData;
  return (
    <div className="flex flex-col gap-3">
      <Pastilles
        libelle={t("categorie")}
        valeur={d.category}
        options={FEAT_CATEGORIES.map((c) => ({ value: c, label: tc(`categories.${c}`) }))}
        onChange={(category) => onChange({ ...d, category })}
      />
      <Checkbox
        checked={d.repeatable !== undefined}
        onChange={() => {
          const { repeatable: _r, ...reste } = d;
          void _r;
          onChange(d.repeatable ? reste : { ...d, repeatable: {} });
        }}
        label={t("repetable")}
      />
      {d.repeatable && (
        <label className="flex flex-col gap-1 text-xs text-ink-soft">
          {t("choixDistinct")}
          <input
            value={d.repeatable.distinct_choice ?? ""}
            maxLength={80}
            onChange={(e) => onChange({ ...d, repeatable: e.target.value.trim() === "" ? {} : { distinct_choice: e.target.value.trim() } })}
            className="w-full max-w-xs rounded-md border border-edge bg-transparent px-2 py-1.5 font-mech text-sm text-ink outline-none"
          />
        </label>
      )}
    </div>
  );
}
