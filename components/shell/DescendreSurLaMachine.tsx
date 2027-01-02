"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useCote } from "./Cote";

/**
 * V5-74 — descendre une partie solo, ou toutes, sur cette machine. N'existe que
 * côté table d'une app installée. Un formulaire ordinaire : le navigateur passe
 * sur la machine, qui montre où ça en est.
 */
export default function DescendreSurLaMachine({ parties, descendue }: { parties: string[]; /** La date de la dernière descente ; absent : le bouton « toutes ». */ descendue?: string | null }) {
  const t = useTranslations("descente");
  const format = useFormatter();
  const cote = useCote();
  const [enCours, setEnCours] = useState(false);
  if (cote?.cote !== "table" || parties.length === 0) return null;
  const toutes = descendue === undefined;
  const bouton = (
    <form action="/auth/parties" method="post" onSubmit={() => setEnCours(true)}>
      {parties.map((id) => (
        <input key={id} type="hidden" name="partie" value={id} />
      ))}
      <button
        disabled={enCours}
        className={
          toutes
            ? "text-xs text-accent transition-colors hover:text-accent-hover disabled:opacity-50"
            : "rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        }
      >
        {t(enCours ? "enCours" : toutes ? "toutes" : "descendre")}
      </button>
    </form>
  );
  if (toutes) return bouton;
  return (
    <section className="flex flex-col gap-2 border-b border-edge pb-4">
      <h3 className="text-sm font-semibold text-ink">{t("sectionTitre")}</h3>
      <p className="text-sm text-ink-muted">{t("sectionNote")}</p>
      {descendue && <p className="text-sm text-ink">{t("descendueLe", { date: format.dateTime(new Date(descendue), { dateStyle: "long" }) })}</p>}
      {bouton}
    </section>
  );
}
