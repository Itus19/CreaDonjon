"use client";

import { useTranslations } from "next-intl";
import type { ClassEquipmentBlockData } from "@/src/core/schemas/rule-blocks";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ObjetsDEquipement, OptionsDEquipement } from "@/components/rules/editeur/Equipement";

const bouton = "w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised";

/**
 * V4-63, PR 7 — l'équipement de départ d'une classe (`class_equipment`) :
 * les objets toujours donnés, puis des choix indépendants, chacun en
 * options A / B comme celui d'un historique (même saisie, `Equipement.tsx`).
 */
export default function BlocEquipementDeClasse({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.classe.equipement");
  const d = data as ClassEquipmentBlockData;
  function maj(suivant: ClassEquipmentBlockData) {
    onErreurs(suivant.choices.some((c) => c.options.length === 0) ? [t("uneOption")] : []);
    onChange(suivant);
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("toujours")}</span>
        <ObjetsDEquipement items={d.fixed} onChange={(fixed) => maj({ ...d, fixed })} />
        <button type="button" onClick={() => maj({ ...d, fixed: [...d.fixed, { label: "", quantity: 1 }] })} className={bouton}>
          {t("ajouterObjet")}
        </button>
      </div>
      {d.choices.map((c, i) => (
        <div key={i} className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-soft">{t("choix", { n: i + 1 })}</span>
            <button type="button" onClick={() => maj({ ...d, choices: d.choices.filter((_, k) => k !== i) })} className="text-xs text-ink-muted hover:text-danger">
              {t("retirer")}
            </button>
          </div>
          <OptionsDEquipement options={c.options} onChange={(options) => maj({ ...d, choices: d.choices.map((x, k) => (k === i ? { options } : x)) })} />
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          maj({
            ...d,
            choices: [
              ...d.choices,
              {
                options: [
                  { label: "A", items: [] },
                  { label: "B", items: [], gold: { value: 50, unit: "gp" } },
                ],
              },
            ],
          })
        }
        className={bouton}
      >
        {t("ajouterChoix")}
      </button>
    </div>
  );
}
