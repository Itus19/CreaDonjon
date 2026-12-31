"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import DoctrineDeLaFoi from "@/components/blocks/DoctrineDeLaFoi";
import type { FoiProposee } from "@/src/core/worldgen/foisDuMonde";
import { doctrineDeLaFoi } from "@/src/i18n/doctrineFr";

const AUCUNE = "aucune";
const AUTRE = "autre";
const PREFIXE = "foi:";

/**
 * Complément de V4-326 — la foi du personnage (esquisse A) : la liste des fois
 * du monde, « Aucune » et « Autre… » pour une saisie libre ; dessous, ce qu'on
 * pratique dans la foi choisie, puis ses dieux, ses dogmes et ses rites (V4-384). Un monde sans histoire connue n'a que la saisie.
 * La valeur est le texte que la page écrira dans son entrée « Foi ».
 */
export default function FoiField({ value, onChange, fois }: { value: string; onChange: (foi: string) => void; fois: readonly FoiProposee[] }) {
  const t = useTranslations("creation.foi");
  const choisie = fois.find((f) => f.nom === value);
  const [libre, setLibre] = useState(value !== "" && !choisie);
  const doctrine = useMemo(() => (choisie && !libre ? doctrineDeLaFoi({ ways: choisie.ways ?? [], doctrine: choisie.doctrine }) : null), [choisie, libre]);
  const saisie = libre || fois.length === 0;
  const note = choisie && !libre ? [t("villes", { n: choisie.villes }), choisie.pratiques && t("pratiques", { pratiques: choisie.pratiques.charAt(0).toUpperCase() + choisie.pratiques.slice(1) })].filter(Boolean).join(" ") : t("note");

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-wide text-ink-muted">{t("titre")}</span>
      <div className="flex flex-wrap items-center gap-2">
        {fois.length > 0 && (
          <Dropdown
            size="md"
            className="w-full max-w-80"
            aria-label={t("titre")}
            value={libre ? AUTRE : choisie ? `${PREFIXE}${choisie.nom}` : AUCUNE}
            options={[{ value: AUCUNE, label: t("aucune") }, ...fois.map((f) => ({ value: `${PREFIXE}${f.nom}`, label: f.nom })), { value: AUTRE, label: t("autre") }]}
            onChange={(v) => {
              setLibre(v === AUTRE);
              onChange(v.startsWith(PREFIXE) ? v.slice(PREFIXE.length) : "");
            }}
          />
        )}
        {saisie && (
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            maxLength={200}
            placeholder={t("exemple")}
            aria-label={t("libre")}
            className="w-full max-w-80 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none"
          />
        )}
      </div>
      <p className="text-xs text-ink-muted">{note}</p>
      {doctrine && <DoctrineDeLaFoi doctrine={doctrine} />}
    </div>
  );
}
