"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import Tabs from "@/components/shared/Tabs";
import { quiOnAttend } from "@/lib/ui/filMele";
import { useTableADistanceContexte } from "./TableADistanceContexte";

/**
 * V4-165 — l'écran du MJ à distance a deux vues : « Récit » (l'écran d'avant,
 * qui ne change pas) et « Bataille » (l'écran de bataille de V4-158, dont le
 * journal est devenu le fil). La bascule n'existe que s'il y a un combat à
 * montrer (`bataille` non nul) ; hors combat, l'écran est exactement l'ancien.
 *
 * Les deux vues restent montées, l'une masquée : l'écran de bataille garde son
 * combat et ses canaux (aucune relecture au retour), et la vue « Récit » garde
 * ses colonnes. La vue masquée est dite à l'autre par `useVueMj` (le fil du
 * combat ne se relit pas pendant qu'on est dans le récit).
 */

export type VueMj = "recit" | "bataille";

const Contexte = createContext<VueMj>("recit");

/** La vue montrée : « bataille » seulement quand l'écran de bataille est à l'écran. */
export function useVueMj(): VueMj {
  return useContext(Contexte);
}

export default function VueMjDistance({ recit, bataille }: { recit: ReactNode; bataille: ReactNode | null }) {
  const t = useTranslations("distance");
  const { view } = useTableADistanceContexte();
  const [choisie, choisir] = useState<VueMj>("recit");
  const vue: VueMj = bataille === null ? "recit" : choisie;
  const attendus = quiOnAttend(view.waiting);

  return (
    <Contexte.Provider value={vue}>
      {bataille !== null && (
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <Tabs
            aria-label={t("vuesBataille.aria")}
            value={vue}
            onChange={choisir}
            items={[
              { value: "recit", label: t("vuesBataille.recit") },
              { value: "bataille", label: t("vuesBataille.bataille") },
            ]}
          />
          {vue === "bataille" && attendus.length > 0 && (
            <span className="rounded-full border border-accent bg-accent/10 px-3 py-1 text-xs text-accent" role="status">
              {t("attendNoms", { noms: attendus.join(", ") })}
            </span>
          )}
        </div>
      )}
      <div className={vue === "recit" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>{recit}</div>
      {bataille !== null && <div className={vue === "bataille" ? "min-h-0 flex-1 overflow-y-auto" : "hidden"}>{bataille}</div>}
    </Contexte.Provider>
  );
}
