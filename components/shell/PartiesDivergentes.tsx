"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { Divergence } from "@/src/core/saves/synchro";

/**
 * V5-5 (ADR 0241) — une partie a avancé en ligne et ici, chacune de son côté :
 * on dit les deux, la personne tranche, on ne fusionne jamais. Mêmes trois
 * issues que pour un fichier (`PanneauSauvegarde`). Des formulaires
 * ordinaires : le choix s'accomplit sur l'écran de la descente.
 */
export default function PartiesDivergentes({ parties }: { parties: { id: string; nom: string; divergence: Divergence }[] }) {
  const t = useTranslations("synchro");
  const format = useFormatter();
  const [enCours, setEnCours] = useState(false);
  const date = (iso: string | null) => (iso ? t("dernierTour", { date: format.dateTime(new Date(iso), { dateStyle: "long", timeStyle: "short" }) }) : t("aucunTour"));
  return parties.map(({ id, nom, divergence }) => (
    <section key={id} className="flex flex-col gap-2 rounded-lg border border-accent bg-panel p-4">
      <h2 className="font-medium text-ink">{t("titre", { nom })}</h2>
      <p className="text-sm text-ink-muted">{t("intro")}</p>
      <div className="grid grid-cols-2 gap-2">
        {(["table", "machine"] as const).map((cote) => (
          <div key={cote} className="rounded-lg border border-edge bg-panel-sunken p-3">
            <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">{t(cote)}</p>
            <p className="font-display text-2xl text-ink">{t("tour", { tour: divergence[cote].tour })}</p>
            <p className="text-xs text-ink-muted">{date(divergence[cote].date)}</p>
          </div>
        ))}
      </div>
      <form action="/auth/parties" method="post" onSubmit={() => setEnCours(true)} className="flex flex-col gap-1.5">
        <input type="hidden" name="partie" value={id} />
        {(["table", "ici", "deux"] as const).map((choix) => (
          <button key={choix} name="choix" value={choix} aria-disabled={enCours} className="rounded-lg border border-edge bg-panel px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-panel-raised aria-disabled:pointer-events-none aria-disabled:opacity-50">
            {t(`choix.${choix}`)}
            <span className="block text-xs text-ink-muted">{t(`notes.${choix}`)}</span>
          </button>
        ))}
      </form>
    </section>
  ));
}
