"use client";

import { useTranslations } from "next-intl";
import type { DemandeDeTable } from "@/lib/ui/pileDeLaTable";

/**
 * V4-203 — des demandes repliées, une ligne chacune (le genre, la personne, ce qui est en jeu) ; un clic l'ouvre.
 * Sous la carte ouverte d'une pile, et chez le MJ : l'onglet « En attente », la liste du combat, l'outil Table.
 */
export default function ListeDeDemandes({ demandes, desactive = false, onOuvrir }: { demandes: readonly DemandeDeTable[]; desactive?: boolean; onOuvrir: (id: string) => void }) {
  const t = useTranslations("demande");
  return (
    <ul className="flex flex-col gap-1.5" data-testid="liste-demandes">
      {demandes.map(({ vue }) => {
        const genre = t(`genres.${vue.genre}`);
        return (
          <li key={vue.id}>
            <button
              type="button"
              disabled={desactive}
              onClick={() => onOuvrir(vue.id)}
              className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-full border border-edge px-4 py-1 text-left text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50"
            >
              <span className="shrink-0">{vue.qui ? t("genreEtQui", { genre, qui: vue.qui }) : genre}</span>
              <span className="min-w-0 truncate text-xs text-ink-muted">{vue.phrase}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
