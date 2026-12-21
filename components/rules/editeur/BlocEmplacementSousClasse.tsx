"use client";

import { useTranslations } from "next-intl";
import LienRegle from "@/components/rules/LienRegle";
import type { SubclassSlotBlockData } from "@/src/core/schemas/rule-blocks";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre } from "@/components/rules/editeur/Pastilles";

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";

/**
 * V4-63, PR 7 — où une classe choisit sa sous-classe (`subclass_slot`) : le
 * nom du choix (« Voie primitive »), le niveau, et les sous-classes déjà
 * inscrites. Une sous-classe créée dans l'éditeur s'inscrit d'elle-même
 * dans sa classe (PR 3) : ici, on peut seulement en retirer une.
 */
export default function BlocEmplacementSousClasse({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.classe.sousClasse");
  const { regles, worldSlug } = useContexteEditeur();
  const d = data as SubclassSlotBlockData;
  function maj(suivant: SubclassSlotBlockData) {
    onErreurs(suivant.label.trim() === "" ? [t("sansNom")] : []);
    onChange(suivant);
  }
  const options = d.options ?? [];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs text-ink-soft">
          {t("nom")}
          <input value={d.label} maxLength={120} placeholder={t("nomAide")} onChange={(e) => maj({ ...d, label: e.target.value })} className={`${champ} w-full`} />
        </label>
        <ChampNombre libelle={t("niveau")} valeur={d.chosen_at_level} entier onChange={(n) => n && maj({ ...d, chosen_at_level: Math.min(20, n) })} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-soft">{t("inscrites")}</span>
        {options.length === 0 && <p className="text-xs text-ink-muted">{t("aucune")}</p>}
        {options.map((o, i) => (
          <div key={o.key} className="flex items-center gap-2">
            <LienRegle worldSlug={worldSlug} ruleKey={o.key} className="text-sm text-ink hover:underline">
              {regles.find((r) => r.key === o.key)?.name ?? o.key}
            </LienRegle>
            <button
              type="button"
              onClick={() => {
                const suivantes = options.filter((_, k) => k !== i);
                const suivant: SubclassSlotBlockData = { ...d, options: suivantes };
                if (suivantes.length === 0) delete suivant.options;
                maj(suivant);
              }}
              className="text-xs text-ink-muted hover:text-danger"
            >
              {t("retirer")}
            </button>
          </div>
        ))}
        <p className="text-xs text-ink-muted">{t("inscritesAide")}</p>
      </div>
    </div>
  );
}
