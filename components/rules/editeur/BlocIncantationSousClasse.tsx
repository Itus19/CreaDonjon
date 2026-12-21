"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import type { SubclassSpellcastingBlockData } from "@/src/core/schemas/rule-blocks";
import { incantationDuBrouillon, incantationVersBrouillon, type Carac, type Fraction, type IncantationDraft } from "@/lib/ui/incantationSousClasse";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import { Pastilles } from "@/components/rules/editeur/Pastilles";

const CARACS: readonly Carac[] = ["str", "dex", "con", "int", "wis", "cha"];
const FRACTIONS: readonly Fraction[] = ["third", "half", "full"];

/**
 * V4-63, PR 3 — une sous-classe qui lance des sorts (`subclass_spellcasting`,
 * Arnaqueur arcanique, Chevalier occulte) : caractéristique et poids au
 * multiclassage en pastilles, la liste où choisir, puis la table
 * d'emplacements reprise de l'ancien formulaire (une ligne par niveau de
 * classe qui change, les sorts mineurs et préparés en or).
 */
export default function BlocIncantationSousClasse({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.incantationSousClasse");
  const { regles } = useContexteEditeur();
  const classes = regles.filter((r) => r.entryType === "class").map((c) => ({ value: c.key, label: c.name }));
  const [b, setB] = useState<IncantationDraft>(() => incantationVersBrouillon(data as SubclassSpellcastingBlockData));

  function maj(patch: Partial<IncantationDraft>) {
    const suivant = { ...b, ...patch };
    setB(suivant);
    const r = incantationDuBrouillon(suivant);
    onErreurs(r.erreurs);
    if (r.data) onChange(r.data);
  }
  const majLigne = (i: number, patch: Partial<IncantationDraft["rows"][number]>) => maj({ rows: b.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const colonnes = Array.from({ length: b.colonnes }, (_, i) => i);
  const champ = "w-12 rounded-md border border-edge bg-transparent px-1.5 py-1 text-center text-sm text-ink outline-none";

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-ink-muted">{t("aide")}</p>
      <Pastilles libelle={t("caracteristique")} valeur={b.ability} options={CARACS.map((c) => ({ value: c, label: t(`carac.${c}`) }))} onChange={(ability) => maj({ ability })} />
      <Pastilles libelle={t("multiclassage")} valeur={b.fraction} options={FRACTIONS.map((f) => ({ value: f, label: t(`fraction.${f}`) }))} onChange={(fraction) => maj({ fraction })} />
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
        <span>{t("listeDeSorts")}</span>
        <Dropdown value={b.spellList} options={[{ value: "", label: t("aucuneListe") }, ...classes]} onChange={(spellList) => maj({ spellList })} aria-label={t("listeDeSorts")} />
        <span className="text-ink-muted">{t("listeDeSortsAide")}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="text-sm text-ink">
          <thead>
            <tr className="text-xs text-ink-muted">
              <th className="px-1 py-1 text-left font-medium">{t("niveauDeClasse")}</th>
              {colonnes.map((i) => (
                <th key={i} className="px-1 py-1 font-medium">
                  {t("niveauEmplacement", { n: i + 1 })}
                </th>
              ))}
              <th className="px-1 py-1 font-medium text-accent">{t("mineurs")}</th>
              <th className="px-1 py-1 font-medium text-accent">{t("prepares")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r, i) => (
              <tr key={i}>
                <td className="px-1 py-0.5">
                  <input type="number" min={1} max={20} value={r.level} onChange={(e) => majLigne(i, { level: e.target.value })} aria-label={t("niveauDeClasse")} className={champ} />
                </td>
                {colonnes.map((c) => (
                  <td key={c} className="px-1 py-0.5">
                    <input
                      type="number"
                      min={0}
                      max={9}
                      value={r.counts[c] ?? ""}
                      placeholder="—"
                      onChange={(e) => majLigne(i, { counts: colonnes.map((k) => (k === c ? e.target.value : (r.counts[k] ?? ""))) })}
                      aria-label={t("emplacementsDuNiveau", { niveau: r.level, n: c + 1 })}
                      className={champ}
                    />
                  </td>
                ))}
                {(["cantrips", "prepared"] as const).map((col) => (
                  <td key={col} className="px-1 py-0.5">
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={r[col]}
                      placeholder="—"
                      onChange={(e) => majLigne(i, { [col]: e.target.value })}
                      aria-label={t(col === "cantrips" ? "mineursAuNiveau" : "preparesAuNiveau", { niveau: r.level })}
                      className={`${champ} border-accent/60`}
                    />
                  </td>
                ))}
                <td className="px-1 py-0.5">
                  <button type="button" onClick={() => maj({ rows: b.rows.filter((_, j) => j !== i) })} className="text-xs text-ink-muted hover:text-danger">
                    {t("retirer")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            const dernier = Math.max(0, ...b.rows.map((r) => Number(r.level) || 0));
            maj({ rows: [...b.rows, { level: String(Math.min(20, dernier + 1)), counts: colonnes.map(() => ""), cantrips: "", prepared: "" }] });
          }}
          className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised"
        >
          {t("ajouterLigne")}
        </button>
        {b.colonnes < 9 && (
          <button
            type="button"
            onClick={() => maj({ colonnes: b.colonnes + 1, rows: b.rows.map((r) => ({ ...r, counts: [...r.counts, ""] })) })}
            className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised"
          >
            {t("ajouterColonne")}
          </button>
        )}
      </div>
    </div>
  );
}
