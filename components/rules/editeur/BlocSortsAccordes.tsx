"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import type { GrantedSpellsBlockData } from "@/src/core/schemas/rule-blocks";
import type { GrantedSpellData } from "@/src/core/schemas/rule-blocks/choices";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";

type Usages = "aucun" | "1" | "2" | "3" | "proficiency" | "at_will";

function usagesDe(s: GrantedSpellData): Usages | null {
  const u = s.free_cast?.uses;
  if (u === undefined) return "aucun";
  if (u === "proficiency" || u === "at_will") return u;
  if (typeof u === "number" && u <= 3) return String(u) as Usages;
  return null;
}

/**
 * V4-63, PR 3 — les sorts qu'une aptitude accorde (`granted_spells`, ADR 0155) :
 * un sort par ligne, le niveau de personnage où il vient, toujours préparé,
 * et des lancers sans emplacement par repos. Ce que l'ancien formulaire de
 * sous-classe saisissait par aptitude se saisit maintenant sur la fiche de
 * l'aptitude. Un nombre de lancers lu dans une colonne de classe, ou une
 * caractéristique fixée, n'a pas de champ : gardés tels quels.
 */
export default function BlocSortsAccordes({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.editeur.sortsAccordes");
  const { regles } = useContexteEditeur();
  const sorts = useMemo(() => regles.filter((r) => r.entryType === "spell").map((r) => ({ value: r.key, label: r.name })).sort((a, b) => a.label.localeCompare(b.label, "fr")), [regles]);
  const d = (data as GrantedSpellsBlockData | null) ?? { spells: [] };

  function maj(spells: GrantedSpellData[]) {
    onErreurs(spells.length === 0 ? [t("aucun")] : spells.some((s) => s.key === "") ? [t("incomplet")] : []);
    onChange({ ...d, spells });
  }
  const majSort = (i: number, s: GrantedSpellData) => maj(d.spells.map((x, k) => (k === i ? s : x)));

  return (
    <div className="flex flex-col gap-3">
      {d.spells.map((s, i) => {
        const usages = usagesDe(s);
        return (
          <div key={i} className="flex flex-col gap-2 rounded-lg border border-edge/60 p-2">
            <div className="flex flex-wrap items-end gap-2">
              <Dropdown
                value={s.key}
                options={[{ value: "", label: t("choisir") }, ...sorts]}
                onChange={(key) => majSort(i, { ...s, key })}
                aria-label={t("sort")}
                triggerClassName="w-56 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
              />
              <ChampNombre libelle={t("auNiveau")} entier valeur={s.at_level} onChange={(n) => majSort(i, { ...s, at_level: n === undefined ? undefined : Math.min(20, n) })} />
              <Pastille active={s.always_prepared === true} onClick={() => majSort(i, { ...s, always_prepared: s.always_prepared ? undefined : true })}>
                {t("toujoursPrepare")}
              </Pastille>
              <button type="button" onClick={() => maj(d.spells.filter((_, k) => k !== i))} className="pb-1 text-xs text-ink-muted hover:text-danger">
                {t("retirer")}
              </button>
            </div>
            {usages === null ? (
              <p className="text-xs text-ink-muted">{t("lancersGardes")}</p>
            ) : (
              <div className="flex flex-wrap items-end gap-3">
                <Pastilles<Usages>
                  libelle={t("sansEmplacement")}
                  valeur={usages}
                  options={(["aucun", "1", "2", "3", "proficiency", "at_will"] as const).map((u) => ({ value: u, label: t(`usages.${u}`) }))}
                  onChange={(u) => {
                    if (u === "aucun") {
                      const reste: GrantedSpellData = { ...s };
                      delete reste.free_cast;
                      majSort(i, reste);
                      return;
                    }
                    const uses = u === "proficiency" || u === "at_will" ? u : Number(u);
                    majSort(i, { ...s, free_cast: { uses, refresh: s.free_cast?.refresh ?? "long_rest" } });
                  }}
                />
                {s.free_cast && s.free_cast.uses !== "at_will" && (
                  <Pastilles
                    libelle={t("recharge")}
                    valeur={s.free_cast.refresh}
                    options={[
                      { value: "short_rest", label: t("reposCourt") },
                      { value: "long_rest", label: t("reposLong") },
                    ]}
                    onChange={(refresh) => s.free_cast && majSort(i, { ...s, free_cast: { ...s.free_cast, refresh } })}
                  />
                )}
              </div>
            )}
          </div>
        );
      })}
      <button type="button" onClick={() => maj([...d.spells, { key: "", always_prepared: true }])} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised">
        {t("ajouter")}
      </button>
    </div>
  );
}
