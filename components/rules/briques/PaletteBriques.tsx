"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FAMILLES_BRIQUES, type EntreeAjout } from "@/lib/ui/briquesRegle";

/**
 * V4-63 — « Ajouter ▸ » (esquisse B, choisie par l'auteur le 20 décembre
 * 2026) : la forme « rangée d'action » de `specs/grammaire-des-mecaniques.md`
 * §2.2 appliquée à l'écriture d'une règle. Le bouton déplie, juste dessous,
 * la palette des briques en six familles, une ligne pour dire ce que fait
 * chacune ; un clic pose la brique à la fin de la liste où l'on est (la
 * branche « Échec » d'une sauvegarde, par exemple) et replie la palette.
 * Une brique sans objet ici (`sans`) est absente, jamais grisée.
 */
export default function PaletteBriques({ onAjouter, sans = [] }: { onAjouter: (entree: EntreeAjout) => void; sans?: readonly EntreeAjout[] }) {
  const t = useTranslations("regles.briques");
  const [ouverte, setOuverte] = useState(false);

  if (!ouverte) {
    return (
      <button
        type="button"
        onClick={() => setOuverte(true)}
        aria-expanded={false}
        className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised"
      >
        {t("palette.ajouter")}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-accent/60 bg-panel p-3" role="group" aria-label={t("palette.titre")}>
      {FAMILLES_BRIQUES.map((famille) => {
        const briques = famille.briques.filter((b) => !sans.includes(b));
        if (briques.length === 0) return null;
        return (
          <div key={famille.cle} className="flex flex-col gap-1">
            <span className="text-xs text-ink-muted">{t(`palette.familles.${famille.cle}`)}</span>
            <div className="flex flex-wrap gap-2">
              {briques.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => {
                    onAjouter(b);
                    setOuverte(false);
                  }}
                  className="flex min-w-[8rem] max-w-[14rem] flex-col items-start rounded-md border border-edge px-2 py-1 text-left transition-colors hover:border-accent hover:bg-panel-raised"
                >
                  <span className="text-xs font-medium text-ink">{t(`ajout.${b}`)}</span>
                  <span className="text-[11px] leading-snug text-ink-muted">{t(`palette.aide.${b}`)}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
      <div className="flex justify-end">
        <button type="button" onClick={() => setOuverte(false)} className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised">
          {t("palette.annuler")}
        </button>
      </div>
    </div>
  );
}
