"use client";

import { useTranslations } from "next-intl";
import type { SpellcastingProgressionBlockData } from "@/src/core/schemas/rule-blocks";
import { ABILITIES, ABILITY_LABELS } from "@/src/core/rules/sheet";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre, Pastilles } from "@/components/rules/editeur/Pastilles";

const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";

/**
 * V4-63, PR 7 — l'incantation d'une classe (`spellcasting_progression`) : la
 * caractéristique en pastilles, le niveau où elle commence, puis les
 * paragraphes de règle (sorts préparés, focaliseur…). Les nombres par niveau
 * (sorts mineurs, emplacements) vivent dans la table de progression.
 */
export default function BlocIncantationDeClasse({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.classe.incantation");
  const d = data as SpellcastingProgressionBlockData;
  function maj(suivant: SpellcastingProgressionBlockData) {
    onErreurs(suivant.info.some((i) => i.name.trim() === "") ? [t("sansTitre")] : []);
    onChange(suivant);
  }
  const majInfo = (i: number, patch: Partial<SpellcastingProgressionBlockData["info"][number]>) => maj({ ...d, info: d.info.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-ink-muted">{t("aide")}</p>
      <Pastilles libelle={t("caracteristique")} valeur={d.ability} options={ABILITIES.map((a) => ({ value: a, label: ABILITY_LABELS[a] }))} onChange={(ability) => maj({ ...d, ability })} />
      <ChampNombre libelle={t("debut")} valeur={d.starts_at_level} entier onChange={(n) => n && maj({ ...d, starts_at_level: Math.min(20, n) })} />
      {d.info.map((info, i) => (
        <div key={i} className="flex flex-col gap-1.5 rounded-lg border border-edge/60 p-2">
          <div className="flex items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-ink-soft">
              {t("titre")}
              <input value={info.name} maxLength={200} onChange={(e) => majInfo(i, { name: e.target.value })} className={`${champ} w-full`} />
            </label>
            <button type="button" onClick={() => maj({ ...d, info: d.info.filter((_, k) => k !== i) })} className="pb-1.5 text-xs text-ink-muted hover:text-danger">
              {t("retirer")}
            </button>
          </div>
          <textarea value={info.description} rows={3} aria-label={t("texte")} onChange={(e) => majInfo(i, { description: e.target.value })} className={`${champ} w-full`} />
        </div>
      ))}
      <button type="button" onClick={() => maj({ ...d, info: [...d.info, { name: "", description: "" }] })} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised">
        {t("ajouter")}
      </button>
    </div>
  );
}
