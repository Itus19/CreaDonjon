"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { LUMIERES_DES_CREATURES, lireMarqueDeLumiere, lumiereDeLObjet, marqueDeLumiere } from "@/src/core/rules/lumieres";

/**
 * V4-187 (esquisse A, choix de l'auteur) — la lumière que tient une créature
 * sans fiche (un gobelin, un garde du bestiaire) : une ligne « Lumière » dans
 * son panneau. « + Lumière » ouvre Torche, Lanterne à capuchon, Bougie ; en
 * choisir une l'allume sans dépenser d'action (le MJ corrige), la pastille
 * dorée l'éteint. La lumière est une marque `lumiere:<clé>` sur la ligne de
 * combat : la vue la lit, la Bourrasque souffle une flamme nue.
 */
export default function LumiereDeLaCreature({ conditions, occupe, permis, onChanger }: { conditions: readonly string[]; occupe: boolean; permis: boolean; onChanger: (conditions: string[]) => void }) {
  const t = useTranslations("voletCombat.lumiere");
  const [menu, setMenu] = useState(false);
  const allumee = conditions.map((c) => lireMarqueDeLumiere(c)).find((m) => m !== null) ?? null;
  const sansLumiere = conditions.filter((c) => lireMarqueDeLumiere(c) === null);
  const metres = (m: number) => m.toLocaleString("fr-FR");

  return (
    <div role="group" aria-label={t("titre")} className="flex shrink-0 flex-wrap items-center gap-1.5 text-xs">
      <span className="text-ink-muted">{t("titre")}</span>
      {allumee ? (
        <button
          type="button"
          disabled={occupe || !permis}
          onClick={() => onChanger(sansLumiere)}
          aria-label={t("eteindre", { nom: t(`nom.${allumee.lumiere.cle}`) })}
          data-testid="volet-lumiere-eteindre"
          className="rounded-full border border-accent bg-accent/15 px-2 py-0.5 font-semibold text-accent disabled:opacity-40"
        >
          {t(`nom.${allumee.lumiere.cle}`)} <span aria-hidden>✕</span>
        </button>
      ) : (
        <span className="relative">
          <button
            type="button"
            disabled={occupe || !permis}
            aria-expanded={menu}
            onClick={() => setMenu((m) => !m)}
            data-testid="volet-lumiere-ajouter"
            className="rounded-full border border-accent/60 px-2 py-0.5 text-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("ajouter")}
          </button>
          {menu && (
            <span role="menu" className="absolute left-0 top-full z-10 mt-1 flex min-w-max flex-col rounded border border-edge-strong bg-panel-raised py-1 shadow-lg">
              {LUMIERES_DES_CREATURES.map((cle) => {
                const l = lumiereDeLObjet(cle);
                if (!l) return null;
                return (
                  <button
                    key={cle}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      onChanger([...sansLumiere, marqueDeLumiere(cle)]);
                    }}
                    className="px-3 py-1 text-left text-ink hover:bg-accent/10 hover:text-accent"
                  >
                    {t("choix", { nom: t(`nom.${cle}`), vive: metres(l.vive), faible: metres(l.faible) })}
                  </button>
                );
              })}
            </span>
          )}
        </span>
      )}
    </div>
  );
}
