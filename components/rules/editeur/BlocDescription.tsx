"use client";

import { useTranslations } from "next-intl";
import type { DescriptionBlockData } from "@/src/core/schemas/rule-blocks";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";

/**
 * V4-63 — le texte de la règle (bloc `description`) : un paragraphe par
 * ligne vide, et la référence de page. Pour une règle d'un ouvrage sous
 * droits, on écrit la référence, pas la prose (specs/ruleset-personnel.md §1).
 */
export default function BlocDescription({ data, onChange }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.description");
  const d = data as DescriptionBlockData;
  const texte = d.segments.map((s) => s.text).join("\n\n");
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-xs text-ink-soft">
        {t("texte")}
        <textarea
          value={texte}
          rows={6}
          data-texte-regle=""
          onChange={(e) => onChange({ ...d, segments: e.target.value.split(/\n\s*\n/).map((x) => ({ text: x })) })}
          className="w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm leading-relaxed text-ink outline-none"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-ink-soft">
        {t("page")}
        <input
          value={d.page_ref ?? ""}
          maxLength={200}
          placeholder={t("pageExemple")}
          onChange={(e) => {
            const { page_ref: _p, ...reste } = d;
            void _p;
            onChange(e.target.value.trim() === "" ? reste : { ...d, page_ref: e.target.value });
          }}
          className="w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
        />
      </label>
    </div>
  );
}
