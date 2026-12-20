"use client";

import { useTranslations } from "next-intl";
import type { SpellDuration } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { UNITES_DUREE_SORT } from "@/lib/ui/editeurDeFiche";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";

/** V4-63 — la primitive `Duration` (esquisse B) : l'unité en pastilles, le nombre quand l'unité en demande un, la concentration à côté. */
export default function ChampDuree({
  valeur,
  concentration,
  onChange,
}: {
  valeur: SpellDuration;
  concentration: boolean;
  onChange: (d: SpellDuration, concentration: boolean) => void;
}) {
  const t = useTranslations("regles.editeur.duree");
  const nombre = "amount" in valeur ? valeur.amount : undefined;
  return (
    <div className="flex flex-col gap-2">
      <Pastilles
        libelle={t("titre")}
        valeur={valeur.unit}
        options={UNITES_DUREE_SORT.map((u) => ({ value: u, label: t(`unites.${u}`) }))}
        onChange={(unit) => {
          if (unit === "round" || unit === "minute" || unit === "hour" || unit === "day") onChange({ unit, amount: nombre ?? 1 }, concentration);
          else onChange({ unit }, unit === "instantaneous" ? false : concentration);
        }}
      />
      <div className="flex flex-wrap items-end gap-2">
        {nombre !== undefined && (
          <ChampNombre
            libelle={t("nombre")}
            valeur={nombre}
            entier
            onChange={(n) => n !== undefined && (valeur.unit === "round" || valeur.unit === "minute" || valeur.unit === "hour" || valeur.unit === "day") && onChange({ unit: valeur.unit, amount: n }, concentration)}
          />
        )}
        {valeur.unit === "until_dispelled" && (
          <Pastille active={valeur.or_triggered === true} onClick={() => onChange({ unit: "until_dispelled", ...(valeur.or_triggered ? {} : { or_triggered: true }) }, concentration)}>
            {t("ouDeclenche")}
          </Pastille>
        )}
        {valeur.unit !== "instantaneous" && (
          <Pastille active={concentration} onClick={() => onChange(valeur, !concentration)}>
            {t("concentration")}
          </Pastille>
        )}
      </div>
    </div>
  );
}
