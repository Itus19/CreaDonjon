"use client";

import { useTranslations } from "next-intl";
import type { CreatureUsage } from "@/src/core/schemas/rule-blocks/creatureBlocks";
import { ChampNombre, Pastille, Pastilles } from "@/components/rules/editeur/Pastilles";

/**
 * V4-63, PR 6 — l'usage borné d'un trait ou d'une action de créature
 * (`zCreatureUsage`) : sans limite, « Recharge 5–6 » (le plus petit résultat
 * du d6 en pastilles), ou « x par jour » (et en son repaire).
 */
export default function UsageCreature({ usage, onChange }: { usage: CreatureUsage | undefined; onChange: (u: CreatureUsage | undefined) => void }) {
  const t = useTranslations("regles.editeur.creature.usage");
  const genre = usage?.kind ?? "";
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Pastilles
        libelle={t("titre")}
        valeur={genre}
        options={[
          { value: "", label: t("libre") },
          { value: "recharge", label: t("recharge") },
          { value: "per_day", label: t("parJour") },
        ]}
        onChange={(v) => onChange(v === "recharge" ? { kind: "recharge", min: 5, max: 6 } : v === "per_day" ? { kind: "per_day", times: 1 } : undefined)}
      />
      {usage?.kind === "recharge" && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-ink-soft">{t("rechargeDes")}</span>
          <div className="flex gap-1.5">
            {[4, 5, 6].map((n) => (
              <Pastille key={n} role="radio" active={usage.min === n} onClick={() => onChange({ kind: "recharge", min: n, max: 6 })}>
                {n === 6 ? "6" : `${n}–6`}
              </Pastille>
            ))}
          </div>
        </div>
      )}
      {usage?.kind === "per_day" && (
        <>
          <ChampNombre libelle={t("fois")} entier valeur={usage.times} onChange={(n) => n !== undefined && onChange({ ...usage, times: Math.min(20, n) })} />
          <ChampNombre
            libelle={t("foisRepaire")}
            entier
            valeur={usage.lair_times}
            onChange={(n) => {
              const suivant = { ...usage, lair_times: n === undefined ? undefined : Math.min(20, n) };
              if (n === undefined) delete suivant.lair_times;
              onChange(suivant);
            }}
          />
        </>
      )}
    </div>
  );
}
