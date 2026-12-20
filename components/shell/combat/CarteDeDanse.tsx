"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ChoixDeDanse, PlacesDeDanse } from "@/lib/ui/reactionTableApi";

/**
 * V4-197 (Déplacement exaltant, esquisse B) — la carte de réaction d'une danse à la table : les places du barde
 * (rangée de pastilles, une seule choisie), puis qui il entraîne (« Brann, s'écarter », ou personne), et « Danser » :
 * un clic pose les deux pions. Les places viennent du serveur et y sont recalculées à la réponse.
 * V4-197 (Frappes agiles, esquisse A) : un barde qui frappe à mains nues en dépensant l'Inspiration a une rangée
 * de plus, « Frapper {source} d'abord » (choisie d'office) ou « Sans frappe ».
 */
export default function CarteDeDanse({
  ordre = false,
  source,
  places,
  busy,
  onDanser,
  onLaisser,
}: {
  /** V4-197 (Manœuvre tactique) : un ordre de se replacer, pas une danse ; seule la question change. */
  ordre?: boolean;
  source: string;
  places: PlacesDeDanse;
  busy: boolean;
  onDanser: (choix: ChoixDeDanse) => void;
  onLaisser: () => void;
}) {
  const t = useTranslations("reactionTable");
  const [barde, setBarde] = useState(
    places.barde.find((q) => q.cle === "ecarter")?.cle ?? places.barde[0]!.cle,
  );
  const suites = places.allies
    .flatMap((a) =>
      a.places
        .filter((q) => q.cle !== "rester")
        .map((q) => ({
          id: a.id,
          cle: q.cle,
          label: `${a.label}, ${q.label.charAt(0).toLowerCase()}${q.label.slice(1)}`,
          metres: q.metres,
        })),
    )
    .slice(0, 6);
  const [allie, setAllie] = useState<{ id: string; cle: string } | null>(null);
  const [frapper, setFrapper] = useState(places.frappe);
  const m = (n: number) => `${String(n).replace(".", ",")} m`;
  const pastille = (actif: boolean) =>
    `min-h-11 rounded-md border px-3 py-0.5 text-xs font-medium transition-colors disabled:opacity-50 sm:min-h-0 ${actif ? "border-accent bg-panel-raised text-accent" : "border-edge text-ink hover:bg-panel-raised"}`;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm font-semibold text-accent">
        {ordre ? t("ordreSeReplacer", { source }) : t("danseQuestion", { source, nom: places.label })}
      </p>
      <div
        role="radiogroup"
        aria-label={t("danseOuAller")}
        className="flex flex-wrap items-center gap-1.5"
      >
        {places.barde.map((q) => (
          <button
            key={q.cle}
            type="button"
            role="radio"
            aria-checked={barde === q.cle}
            onClick={() => setBarde(q.cle)}
            disabled={busy}
            className={pastille(barde === q.cle)}
          >
            {q.label}
            {q.metres > 0 ? (
              <span className="ml-1 text-ink-soft">{m(q.metres)}</span>
            ) : null}
          </button>
        ))}
      </div>
      {suites.length > 0 && (
        <div
          role="radiogroup"
          aria-label={t("danseEntrainer")}
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="text-xs text-ink-muted">{t("danseEntrainer")}</span>
          {suites.map((s) => {
            const actif = allie?.id === s.id && allie.cle === s.cle;
            return (
              <button
                key={`${s.id}:${s.cle}`}
                type="button"
                role="radio"
                aria-checked={actif}
                onClick={() => setAllie({ id: s.id, cle: s.cle })}
                disabled={busy}
                className={pastille(actif)}
              >
                {s.label}
                <span className="ml-1 text-ink-soft">{m(s.metres)}</span>
              </button>
            );
          })}
          <button
            type="button"
            role="radio"
            aria-checked={allie === null}
            onClick={() => setAllie(null)}
            disabled={busy}
            className={pastille(allie === null)}
          >
            {t("dansePersonne")}
          </button>
        </div>
      )}
      {places.frappe && (
        <div
          role="radiogroup"
          aria-label={t("danseFrappes")}
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="text-xs text-ink-muted">{t("danseFrappes")}</span>
          <button
            type="button"
            role="radio"
            aria-checked={frapper}
            onClick={() => setFrapper(true)}
            disabled={busy}
            className={pastille(frapper)}
          >
            {t("danseFrapper", { source })}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!frapper}
            onClick={() => setFrapper(false)}
            disabled={busy}
            className={pastille(!frapper)}
          >
            {t("danseSansFrappe")}
          </button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onDanser({ barde, allie, ...(frapper ? { frapper: true } : {}) })}
          disabled={busy}
          className="min-h-11 rounded-lg bg-accent px-3 py-1 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {t("danser")}
        </button>
        <button
          type="button"
          onClick={onLaisser}
          disabled={busy}
          className="min-h-11 rounded-lg border border-edge px-3 py-1 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50"
        >
          {t("danseLaisser")}
        </button>
      </div>
    </div>
  );
}
