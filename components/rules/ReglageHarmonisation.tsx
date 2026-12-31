"use client";

import { useTranslations } from "next-intl";
import Choix from "@/components/solo/reglages/Choix";
import { LIENS_DU_LIVRE, LIENS_MAX, LIENS_MIN, LIMITES_DE_LIENS, TEMPS_DU_LIEN, type Harmonisation } from "@/src/core/rules/harmonisation";

const NOMBRES = Array.from({ length: LIENS_MAX - LIENS_MIN + 1 }, (_, i) => String(LIENS_MIN + i));

/**
 * V5-51 (`specs/butin-procedural.md` §6) — l'harmonisation, un réglage de la
 * partie : combien d'objets se lient, et ce que demande un lien. Le même
 * composant pour une partie solo et pour une table. `null` : ce que disent les
 * règles (trois objets, un repos court ; sans classes, la Volonté en ajoute).
 */
export default function ReglageHarmonisation({ valeur, occupe = false, onChange }: { valeur: Harmonisation | null; occupe?: boolean; onChange: (valeur: Harmonisation | null) => void }) {
  const t = useTranslations("liens.reglage");
  const base: Harmonisation = valeur ?? { limit: "fixed", count: LIENS_DU_LIVRE, bond: "short_rest" };
  const limite = valeur?.limit ?? "rules";
  return (
    <div className="flex flex-col gap-3">
      <Choix
        libelle={t("limite")}
        options={(["rules", ...LIMITES_DE_LIENS] as const).map((l) => ({ valeur: l, texte: t(`limites.${l}`) }))}
        actuelle={limite}
        aide={t(`limitesAide.${limite}`)}
        occupe={occupe}
        onChange={(l) => onChange(l === "rules" ? null : { ...base, limit: l })}
      />
      {limite === "fixed" && (
        <Choix libelle={t("nombre")} options={NOMBRES.map((n) => ({ valeur: n, texte: n }))} actuelle={String(base.count)} aide={t("nombreAide")} occupe={occupe} onChange={(n) => onChange({ ...base, count: Number(n) })} />
      )}
      {(limite === "fixed" || limite === "grows") && (
        <Choix libelle={t("temps")} options={TEMPS_DU_LIEN.map((b) => ({ valeur: b, texte: t(`tempsNoms.${b}`) }))} actuelle={base.bond} aide={t(`tempsAide.${base.bond}`)} occupe={occupe} onChange={(b) => onChange({ ...base, bond: b })} />
      )}
    </div>
  );
}
