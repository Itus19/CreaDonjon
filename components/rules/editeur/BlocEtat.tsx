"use client";

import { useTranslations } from "next-intl";
import type { ConditionEffectsBlockData } from "@/src/core/schemas/rule-blocks";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";

/**
 * V4-63 — ce que fait un état (bloc `condition_effects`) : une ligne par effet,
 * un nom et son texte. L'effet qui dure que lit le moteur (`effect`, V4-56 et
 * V4-105 : états inclus, restrictions, jets subis) se garde tel quel : il n'a
 * pas encore de carte dans l'éditeur.
 */
export default function BlocEtat({ data, onChange }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.etat");
  const d = (data as ConditionEffectsBlockData | null) ?? { effects: [] };
  const maj = (effects: ConditionEffectsBlockData["effects"]) => onChange({ ...d, effects });
  return (
    <div className="flex flex-col gap-3">
      {d.effects.map((e, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-lg border border-edge/60 p-2">
          <div className="flex items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-ink-soft">
              {t("nom")}
              <input
                value={e.name}
                maxLength={120}
                onChange={(ev) => maj(d.effects.map((x, k) => (k === i ? { ...x, name: ev.target.value } : x)))}
                className="w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
              />
            </label>
            <button type="button" onClick={() => maj(d.effects.filter((_, k) => k !== i))} className="pb-2 text-xs text-ink-muted hover:text-danger">
              {t("retirer")}
            </button>
          </div>
          <textarea
            value={e.description}
            rows={2}
            aria-label={t("texte")}
            onChange={(ev) => maj(d.effects.map((x, k) => (k === i ? { ...x, description: ev.target.value } : x)))}
            className="w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
          />
        </div>
      ))}
      <button type="button" onClick={() => maj([...d.effects, { name: "", description: "" }])} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised">
        {t("ajouter")}
      </button>
      {d.effect && <p className="text-xs text-ink-muted">{t("effetGarde")}</p>}
    </div>
  );
}
