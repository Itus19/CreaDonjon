"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { AdvantageState } from "@/src/core/rules/action";
import { desDeLaTable, nombreDeChamps, type DeSaisiUi, type SaisieDeLaTable as Saisie } from "@/lib/ui/deDeLaTable";

/**
 * V4-159 — « Dé de la table » : le dé nu lu sur le vrai dé (jamais le total), un champ par dé.
 * Même forme que `SaisieVraiDe` (champ arrondi `font-mech`), sans l'interrupteur « modificateur inclus ».
 * Le serveur ajoute bonus, avantage et dés en plus, et reste l'arbitre (règle 8).
 */
export default function SaisieDeLaTable({
  saisie,
  avantage,
  desactive,
  onValider,
}: {
  saisie: Saisie;
  avantage: AdvantageState;
  desactive: boolean;
  onValider: (des: DeSaisiUi[]) => void;
}) {
  const t = useTranslations("outilDes");
  const [champs, setChamps] = useState<string[]>([]);
  const nombre = nombreDeChamps(saisie, avantage);
  const { des, valide } = desDeLaTable(saisie, avantage, champs);

  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (valide && !desactive) onValider(des);
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-semibold text-ink-soft">{t("deDeLaTable")}</span>
        {Array.from({ length: nombre }, (_, i) => (
          <input
            key={i}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={champs[i] ?? ""}
            onChange={(e) => setChamps((c) => Object.assign([...c], { [i]: e.target.value }))}
            placeholder={`1–${saisie.faces}`}
            aria-label={t("valeurDuDe", { faces: saisie.faces, rang: i + 1 })}
            className="h-9 w-16 rounded-full border border-edge bg-panel-sunken px-2 text-center font-mech text-sm text-ink outline-none placeholder:text-ink-muted focus:border-accent"
          />
        ))}
        <button
          type="submit"
          disabled={!valide || desactive}
          className="ml-auto rounded-lg border border-accent px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-accent"
        >
          {t("deDeLaTableOk")}
        </button>
      </div>
      <p className="text-xs text-ink-muted">{saisie.d20 ? t("deDeLaTableAideD20") : t("deDeLaTableAideDegats")}</p>
    </form>
  );
}
