"use client";

import { useTranslations } from "next-intl";

type Lumiere = "sunlight" | "bright" | "dim" | "dark";

const CHOIX: readonly (readonly [Lumiere, string])[] = [
  ["sunlight", "lumiereSoleil"],
  ["bright", "lumiereVive"],
  ["dim", "lumiereFaible"],
  ["dark", "lumiereTenebres"],
];

/** V3.1-184 : la lumière du combat. Extrait de l'outil Initiative (V4-158) pour que la barre de l'écran de bataille et l'ancien écran partagent le même sélecteur. */
export default function SelecteurLumiere({ valeur, occupe, onChoisir }: { valeur: string; occupe: boolean; onChoisir: (lumiere: Lumiere) => void }) {
  const t = useTranslations("initiative");
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("lumiereChoix")}>
      <span className="pr-1 text-xs font-bold uppercase tracking-wide text-ink-muted">{t("lumiere")}</span>
      {CHOIX.map(([v, cle]) => (
        <button
          key={v}
          type="button"
          aria-pressed={valeur === v}
          disabled={occupe}
          onClick={() => onChoisir(v)}
          className={`min-h-11 rounded-full border px-4 py-1 text-sm disabled:opacity-50 ${valeur === v ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
        >
          {t(cle)}
        </button>
      ))}
    </div>
  );
}
