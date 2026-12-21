"use client";

import { useTranslations } from "next-intl";
import type { ConditionEffectsBlockData } from "@/src/core/schemas/rule-blocks";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { effetDEtatNeuf } from "@/lib/ui/effetDEtat";
import EffetDEtat from "@/components/rules/editeur/EffetDEtat";

/**
 * V4-63 — ce que fait un état (bloc `condition_effects`) : une ligne par effet,
 * un nom et son texte ; puis l'effet qui dure que lit le moteur (`effect`,
 * V4-56 et V4-105 : états inclus, interdits, jets subis, lien à la source,
 * modificateurs), à allumer pour un état neuf (`EffetDEtat`).
 */
export default function BlocEtat({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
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
      {d.effect ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-ink">{t("joue")}</span>
            <button
              type="button"
              onClick={() => {
                onErreurs([]);
                const reste: ConditionEffectsBlockData = { ...d };
                delete reste.effect;
                onChange(reste);
              }}
              className="text-xs text-ink-muted hover:text-danger"
            >
              {t("nePlusJouer")}
            </button>
          </div>
          <EffetDEtat effet={d.effect} onChange={(effect) => onChange({ ...d, effect })} onErreurs={onErreurs} />
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onChange({ ...d, effect: effetDEtatNeuf(d.effects[0]?.name || "État") })}
            className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised"
          >
            {t("jouer")}
          </button>
          <p className="text-xs text-ink-muted">{t("jouerAide")}</p>
        </div>
      )}
    </div>
  );
}
