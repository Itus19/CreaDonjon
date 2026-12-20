"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { SpellRange } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { DISTANCES_COURANTES, GENRES_PORTEE, metresEcrits } from "@/lib/ui/editeurDeFiche";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";

/**
 * V4-63 — la primitive `Range` (esquisse B) : le genre en pastilles ; pour une
 * distance, les valeurs courantes du livre, et « autre… » pour le reste.
 * Une valeur que le moteur ne saurait pas lire ne peut pas s'écrire.
 */
export default function ChampPortee({ valeur, onChange }: { valeur: SpellRange; onChange: (r: SpellRange) => void }) {
  const t = useTranslations("regles.editeur.portee");
  const distance = valeur.kind === "distance" ? valeur.value : undefined;
  const [autre, setAutre] = useState(() => distance !== undefined && !(DISTANCES_COURANTES as readonly number[]).includes(distance));

  return (
    <div className="flex flex-col gap-2">
      <Pastilles
        libelle={t("titre")}
        valeur={valeur.kind}
        options={GENRES_PORTEE.map((g) => ({ value: g, label: t(`genres.${g}`) }))}
        onChange={(kind) => onChange(kind === "distance" ? { kind, value: distance ?? 18, unit: "m" } : { kind })}
      />
      {valeur.kind === "distance" && (
        <div className="flex flex-wrap items-end gap-1.5">
          {DISTANCES_COURANTES.map((d) => (
            <Pastille
              key={d}
              role="radio"
              active={!autre && d === distance}
              onClick={() => {
                setAutre(false);
                onChange({ kind: "distance", value: d, unit: "m" });
              }}
            >
              {metresEcrits(d)} m
            </Pastille>
          ))}
          <Pastille role="radio" active={autre} onClick={() => setAutre(true)}>
            {t("autre")}
          </Pastille>
          {autre && <ChampNombre libelle={t("metres")} valeur={distance} suffixe="m" onChange={(n) => n !== undefined && onChange({ kind: "distance", value: n, unit: "m" })} />}
        </div>
      )}
    </div>
  );
}
