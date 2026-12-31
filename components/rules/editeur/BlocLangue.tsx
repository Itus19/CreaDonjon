"use client";

import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { Pastilles } from "@/components/rules/editeur/Pastilles";
import type { LanguageBlockData } from "@/src/core/schemas/rule-blocks";

/** V4-420 — une langue du jeu de règles (bloc `language`) : courante ou rare, et l'espèce qui la parle entre soi. */
export default function BlocLangue({ data, onChange }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.langue");
  const { regles } = useContexteEditeur();
  const d = (data as LanguageBlockData | null) ?? {};
  const ecrire = (rare: boolean, species: string | undefined) => onChange({ ...(rare ? { rare } : {}), ...(species ? { species } : {}) });
  const especes = regles.filter((r) => r.entryType === "species").map((r) => ({ value: r.key, label: r.name }));
  return (
    <div className="flex flex-col gap-3">
      <Pastilles
        libelle={t("usage")}
        valeur={d.rare ? "rare" : "standard"}
        options={(["standard", "rare"] as const).map((v) => ({ value: v, label: t(`usages.${v}`) }))}
        onChange={(v) => ecrire(v === "rare", d.species)}
      />
      <div className="flex flex-col items-start gap-1">
        <span className="text-xs text-ink-soft">{t("espece")}</span>
        <Dropdown value={d.species ?? ""} onChange={(v) => ecrire(d.rare === true, v || undefined)} options={[{ value: "", label: t("aucune") }, ...especes]} aria-label={t("espece")} />
      </div>
      <p className="text-xs text-ink-muted">{t(d.rare ? "aideRare" : "aide")}</p>
    </div>
  );
}
