"use client";

import { useTranslations } from "next-intl";
import { ABILITIES } from "@/src/core/rules/abilities";
import { ABILITY_LABELS } from "@/components/blocks/sheetLabels";
import type { CartePersonnageTire } from "@/src/server/services/personnagesTires";

/**
 * V3.2-206 — L'intérieur d'une carte de personnage tiré au sort, dans le
 * carrousel « Choisis ton personnage » d'une partie solo (esquisse A) :
 * initiale et classe, nom, identité, les six caractéristiques (bonus
 * d'historique compris) et sa description. Dans des règles sans classes
 * (V5-52), l'origine tient la pastille et ses meilleures compétences la place
 * des caractéristiques. Le cadre reste à l'appelant,
 * comme pour `ContenuCartePersonnage`.
 */
export default function ContenuCartePersonnageTire({ carte }: { carte: CartePersonnageTire }) {
  const t = useTranslations("choixPersonnage");
  const { caracteristiques, sansClasse } = carte;
  const identite = (sansClasse
    ? [carte.especeLabel, t("tireAge", { age: sansClasse.age }), carte.classeLabel]
    : [carte.especeLabel, t("tireNiveau", { classe: carte.classeLabel }), carte.historiqueLabel]
  )
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <div className="relative flex h-[130px] items-center justify-center overflow-hidden bg-panel-sunken md:h-[150px] lg:h-[180px]">
        <span aria-hidden className="font-display text-[72px] font-bold text-ink-muted">
          {(carte.nom.trim()[0] ?? "").toUpperCase()}
        </span>
        <span className="absolute left-2 top-2 rounded-full border border-edge-strong bg-panel px-2 py-0.5 text-xs font-medium text-accent">
          {carte.classeLabel}
        </span>
        <span className="absolute right-2 top-2 rounded-full border border-dashed border-edge-strong bg-panel px-2 py-0.5 text-xs text-ink-muted">{t("tireBadge")}</span>
      </div>
      <div className="flex flex-col gap-1.5 p-3">
        <span className="block-title text-base">{carte.nom}</span>
        <span className="text-xs text-accent">{identite}</span>
        {carte.foi && <span className="text-xs text-ink-muted">{t("tireFoi", { foi: carte.foi })}</span>}
        {caracteristiques && (
          <dl className="grid grid-cols-6 gap-1">
            {ABILITIES.map((a) => (
              <div key={a} className="flex flex-col items-center rounded-md bg-panel-sunken py-1">
                <dt className="text-xs text-ink-muted">{ABILITY_LABELS[a]}</dt>
                <dd className="text-sm font-semibold text-ink">{caracteristiques[a]}</dd>
              </div>
            ))}
          </dl>
        )}
        {sansClasse && (
          <dl className="grid grid-cols-2 gap-1">
            {sansClasse.competences.map((c) => (
              <div key={c.key} className="flex min-w-0 items-baseline justify-between gap-1 rounded-md bg-panel-sunken px-2 py-1">
                <dt className="truncate text-xs text-ink-muted" title={c.name}>
                  {c.name}
                </dt>
                <dd className="text-sm font-semibold text-ink">{c.level}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="text-xs leading-relaxed text-ink-soft">{carte.description}</p>
      </div>
    </>
  );
}
