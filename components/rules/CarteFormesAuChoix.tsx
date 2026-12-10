"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { SummonFormsView } from "@/src/server/services/rules";
import { useRuleEntryBlocks } from "@/components/blocks/useRuleEntryBlocks";
import CarteCreatureConvoquee from "@/components/rules/CarteCreatureConvoquee";

const FORMATS_FP: Record<number, string> = { 0.125: "1/8", 0.25: "1/4", 0.5: "1/2" };

/**
 * V4-122 — les formes au choix d'une convocation dans la fiche du sort
 * (Appel de familier, esquisse A choisie par l'auteur le 9 décembre) : une
 * rangée de formes ; un toucher montre la carte de celle choisie, tirée de sa
 * fiche de bête du wiki (rien de recopié), avec son lien. « Autre bête de
 * FP 0 » ouvre une liste des seules créatures que le sort admet ; leur fiche
 * se lit au choix.
 */
export default function CarteFormesAuChoix({ formes, worldSlug }: { formes: SummonFormsView; worldSlug: string }) {
  const t = useTranslations("regles.convocation");
  const [choisie, setChoisie] = useState<string | null>(formes.forms[0]?.entryKey ?? null);
  const autres = formes.other?.choices ?? [];
  const autre = autres.find((a) => a.key === choisie) ?? null;
  // Une autre bête : sa fiche se lit au choix (une requête groupée, mise en cache).
  const blocsAutre = useRuleEntryBlocks(worldSlug, autre ? [autre.key] : []);
  const listee = formes.forms.find((f) => f.entryKey === choisie) ?? null;
  const vue = listee ?? (autre ? { entryKey: autre.key, name: autre.name, blocks: blocsAutre[autre.key] ?? [] } : null);
  const fp = formes.other ? (FORMATS_FP[formes.other.cr_max] ?? String(formes.other.cr_max)) : "";

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("forme")}>
        <span className="mr-1 text-xs text-ink-muted">{t("forme")}</span>
        {formes.forms.map((f) => (
          <button
            key={f.entryKey}
            type="button"
            aria-pressed={f.entryKey === choisie}
            onClick={() => setChoisie(f.entryKey)}
            className={`rounded border px-1.5 py-0.5 text-sm ${f.entryKey === choisie ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink-muted hover:bg-panel-raised"}`}
          >
            {f.name}
          </button>
        ))}
        {autres.length > 0 && (
          <select
            aria-label={t("autreForme", { fp })}
            value={autre ? autre.key : ""}
            onChange={(e) => setChoisie(e.target.value === "" ? (formes.forms[0]?.entryKey ?? null) : e.target.value)}
            className={`rounded border bg-panel px-1.5 py-0.5 text-sm ${autre ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
          >
            <option value="">{t("autreForme", { fp })}</option>
            {autres.map((a) => (
              <option key={a.key} value={a.key}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {autre && <p className="mt-1 text-xs text-ink-muted">{t("autreFormeAide", { fp })}</p>}
      {vue && vue.blocks.length > 0 && <CarteCreatureConvoquee key={vue.entryKey} creature={vue} worldSlug={worldSlug} />}
    </div>
  );
}
