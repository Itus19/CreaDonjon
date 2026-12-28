"use client";

import { useTranslations } from "next-intl";
import type { LigneCompacte } from "@/lib/ui/ecranBataille";
import { initiales } from "@/lib/ui/planCombat";
import AnneauPv from "@/components/shell/initiative/AnneauPv";

/**
 * V4-158 — l'ordre du tour compact de l'écran de bataille : rang, jeton
 * entouré de l'anneau de PV, nom, CA, premier état, PV chiffrés. Toucher une
 * ligne choisit la créature (le volet et le plan la suivent). Ne charge rien.
 * V4-114 (esquisse table A) : sous le nom, la conduite imposée qu'elle suit
 * (l'ordre d'Injonction, ou le d10 de Confusion tiré à la bascule de tour).
 */
export default function OrdreDuTourCompact({
  lignes,
  selectionId,
  campDe,
  onSelection,
  aRepondre,
}: {
  lignes: readonly LigneCompacte[];
  selectionId: string | null;
  /** `true` : camp des joueuses (la teinte du jeton). */
  campDe: (id: string) => boolean;
  onSelection: (id: string) => void;
  /** V4-162 : les lignes de PJ à qui une réponse est demandée (pastille dorée). */
  aRepondre?: ReadonlySet<string>;
}) {
  const t = useTranslations("bataille");
  if (lignes.length === 0) return <p className="px-2 py-3 text-xs italic text-ink-muted">{t("aucunParticipant")}</p>;
  return (
    <ul className="flex flex-col gap-1" aria-label={t("ordreDuTour")}>
      {lignes.map((l) => {
        const choisie = l.id === selectionId;
        return (
          <li key={l.second ? `${l.id}:second` : l.id} className={l.enRetrait ? "ml-5" : undefined} data-en-retrait={l.enRetrait || undefined}>
            <button
              type="button"
              onClick={() => onSelection(l.id)}
              aria-pressed={choisie}
              aria-label={t("selectionner", { nom: l.nom })}
              aria-current={l.actif ? "step" : undefined}
              className={`grid min-h-11 w-full grid-cols-[1.25rem_2.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-xl border px-2 py-1 text-left transition-colors hover:bg-panel-sunken ${
                l.second ? "border-dashed border-accent" : choisie ? "border-edge-strong bg-panel-raised" : "border-transparent"
              } ${l.actif ? "shadow-[inset_3px_0_0_var(--accent)]" : ""} ${l.horsCombat ? "opacity-60" : ""}`}
            >
              <span className="text-center font-mech text-xs text-ink-muted">{l.rang}</span>
              <span className="relative flex h-10 w-10 items-center justify-center">
                {l.anneau && (
                  <span className="absolute inset-0">
                    <AnneauPv fractions={l.anneau} taille="h-10 w-10" />
                  </span>
                )}
                <span className={`relative flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${campDe(l.id) ? "bg-accent text-accent-ink" : "bg-danger text-accent-ink"}`} aria-hidden="true">
                  {initiales(l.nom)}
                </span>
              </span>
              <span className="flex min-w-0 flex-col">
                <b className="truncate text-sm font-semibold text-ink">{l.nom}</b>
                {l.savoir && <span className="line-clamp-2 text-xs text-ink-soft">{l.savoir}</span>}
                {l.second && <span className="text-xs font-semibold text-accent">{t("secondTour")}</span>}
                <span className="flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
                  {l.ca !== null && <span className="shrink-0">{t("caCourt", { n: l.ca })}</span>}
                  {l.premierEtat && <span className="min-w-0 truncate rounded-full border border-gm px-1.5 text-gm">{l.premierEtat}</span>}
                  {l.autresEtats > 0 && <span>{t("etatsEnPlus", { n: l.autresEtats })}</span>}
                  {l.horsCombat && <span className="text-danger">{t("horsDeCombat")}</span>}
                  {aRepondre?.has(l.id) && (
                    <span className="min-w-0 truncate rounded-full border border-accent bg-accent/15 px-1.5 text-accent" data-testid="pastille-reponse">
                      {t("demandes.pastille")}
                    </span>
                  )}
                </span>
                {l.conduite && (
                  <span className="mt-0.5 min-w-0 truncate rounded-full border border-gm px-1.5 text-xs text-gm" title={l.conduite} data-testid="pastille-conduite">
                    {l.conduite}
                  </span>
                )}
              </span>
              <span className="text-right font-mech text-xs text-ink-soft">{l.pv ?? ""}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
