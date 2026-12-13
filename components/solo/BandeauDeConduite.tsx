"use client";

import { useTranslations } from "next-intl";

/** V4-114 — l'ordre que suit le personnage ce tour, tel que le fil le rend (`/fil`, `conduiteDuPj`). */
export interface ConduiteDuPjVue {
  titre: string;
  consigne: string;
  /** Ce que fait « Obéir » : jouer la phrase (`jouer`), ou la poser dans le champ (l'attaque de Confusion) ; `null` : pas de bouton. */
  obeir: { phrase: string; jouer: boolean } | null;
}

/**
 * V4-114 (esquisse solo A, choix de l'auteur) — au-dessus de la phrase, en combat : l'ordre que suit le
 * personnage (Injonction « À terre », Confusion et son d10 tiré par le serveur). La phrase reste libre pour le
 * ton ; le moteur ne joue que le geste imposé. « Obéir » joue le tour sans rien écrire. Hors ordre, rien.
 */
export default function BandeauDeConduite({ conduite, occupe, onObeir }: { conduite: ConduiteDuPjVue | null; occupe: boolean; onObeir: (obeir: { phrase: string; jouer: boolean }) => void }) {
  const t = useTranslations("solo.bandeauConduite");
  if (!conduite) return null;
  return (
    <section aria-label={t("aria")} className="mb-1.5 flex flex-wrap items-start gap-2 rounded-lg border border-accent/60 bg-accent/10 px-3 py-2">
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-accent">{conduite.titre}</h3>
        <p className="text-sm text-ink">{conduite.consigne}</p>
        <p className="text-xs text-ink-muted">{t("note")}</p>
      </div>
      {conduite.obeir !== null && (
        <button
          type="button"
          disabled={occupe}
          onClick={() => onObeir(conduite.obeir!)}
          className="shrink-0 self-center rounded-full border border-accent px-4 py-1.5 text-sm text-accent transition-colors hover:bg-accent/15 disabled:opacity-50"
        >
          {t("obeir")}
        </button>
      )}
    </section>
  );
}
