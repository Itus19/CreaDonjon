"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CarteDeButin } from "@/components/blocks/CarteDeButin";
import { magieDeGemme } from "@/src/core/butin/gemmes";
import { vueDeLObjet } from "@/src/core/butin/vue";
import type { EtalVue } from "@/src/core/economie/comptoir";
import { formatCpFr } from "@/src/i18n/fr";

/**
 * V4-409 (esquisse B du butin) — à un marché ou dans un atelier, une pastille « L'étal » au-dessus de la barre. Ouverte,
 * elle montre une carte de butin par pièce, avec son prix d'ici ; le bouton écrit la phrase d'achat dans le champ, à
 * relire avant de jouer. Tout vient du serveur avec la barre : aucun prix n'est renvoyé.
 */
export default function EtalDesObjets({ worldSlug, etal, occupe, onProposer }: { worldSlug: string; etal: EtalVue | undefined; occupe: boolean; onProposer: (phrase: string) => void }) {
  const t = useTranslations("solo.etal");
  const [ouvert, setOuvert] = useState(false);
  if (!etal) return null;

  return (
    <section aria-label={t("aria")} className="mb-1.5">
      <button
        type="button"
        aria-expanded={ouvert}
        onClick={() => setOuvert((v) => !v)}
        className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors md:min-h-8 ${ouvert ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
      >
        {t(etal.atelier ? "pastilleAtelier" : "pastille")}
        <span aria-hidden="true">{ouvert ? "▾" : "▸"}</span>
      </button>
      {ouvert && (
        <div className="mt-1.5 flex max-h-[45dvh] flex-col gap-3 overflow-y-auto rounded-lg border border-edge bg-panel p-3 text-sm">
          <p className="text-xs text-ink-muted">{t("aide")}</p>
          <ul className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(15rem, 100%), 1fr))" }}>
            {etal.pieces.map((p) => {
              // Le prix de l'étal est sur le bouton : la carte ne redit pas la valeur neuve.
              const vue = vueDeLObjet(p.ligne, { ...p.donnees, prixCp: null });
              return (
                vue && (
                  <li key={p.id} className="flex flex-col items-center gap-1.5">
                    <CarteDeButin worldSlug={worldSlug} carte={{ id: p.id, nom: p.label, base: p.base, vue, panoplie: null }} />
                    {p.raison && <p className="max-w-xs text-center text-xs text-ink-muted">{p.raison}</p>}
                    <button
                      type="button"
                      disabled={occupe}
                      onClick={() => { onProposer(p.phrase); setOuvert(false); }}
                      aria-label={t("ecrire", { objet: p.label, prix: formatCpFr(p.priceCp) })}
                      className="mt-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-edge px-3 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50 md:min-h-8"
                    >
                      {t("acheter")} <span className="font-mech">{formatCpFr(p.priceCp)}</span>
                    </button>
                  </li>
                )
              );
            })}
          </ul>
          {etal.gemmes.length > 0 && (
            <ul aria-label={t("gemmes")} className="flex flex-col gap-1.5">
              {etal.gemmes.map((g) => {
                const magie = magieDeGemme(g.gem);
                return (
                  <li key={g.id} className="flex flex-wrap items-center gap-2 border-t border-edge pt-1.5">
                    <span className="flex min-w-0 flex-1 basis-40 flex-col">
                      <span className="text-ink">{g.label}</span>
                      {magie && <span className="text-xs" style={{ color: "var(--rarity-very-rare)" }}>{magie}</span>}
                      {g.raison && <span className="text-xs text-ink-muted">{g.raison}</span>}
                    </span>
                    <button
                      type="button"
                      disabled={occupe}
                      onClick={() => { onProposer(g.phrase); setOuvert(false); }}
                      aria-label={t("ecrire", { objet: g.label, prix: formatCpFr(g.priceCp) })}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-edge px-3 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 md:min-h-8"
                    >
                      {t("acheter")} <span className="font-mech">{formatCpFr(g.priceCp)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {etal.livres.length > 0 && (
            <ul aria-label={t("livres")} className="flex flex-col gap-1.5">
              {etal.livres.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-2 border-t border-edge pt-1.5">
                  <span className="min-w-0 flex-1 basis-40 text-ink">{l.label}</span>
                  <button
                    type="button"
                    disabled={occupe}
                    onClick={() => { onProposer(l.phrase); setOuvert(false); }}
                    aria-label={t("ecrire", { objet: l.label, prix: formatCpFr(l.priceCp) })}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-edge px-3 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 md:min-h-8"
                  >
                    {t("acheter")} <span className="font-mech">{formatCpFr(l.priceCp)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
