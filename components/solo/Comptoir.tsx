"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ComptoirVue } from "@/src/core/economie/comptoir";
import { lbToKg } from "@/src/core/rules/encumbrance";
import { formatCpFr } from "@/src/i18n/fr";

const CHER = "text-danger";
const BON_MARCHE = "text-success";

function couleurDuPrix(niveau: ComptoirVue["lots"][number]["niveau"]): string {
  if (niveau === "rare" || niveau === "penurie") return CHER;
  return niveau === "surabondant" || niveau === "abondant" ? BON_MARCHE : "text-ink";
}

const kg = (lb: number) => Math.round(lbToKg(lb));

/**
 * V4-86 (esquisse A, choix de l'auteur) — devant un marché ou une personne qui fait commerce, une pastille
 * « Denrées » au-dessus de la barre. Elle ouvre le comptoir : ce qui s'achète en gros et son prix ici, ce que le
 * sac peut y vendre, ce qu'on sait des prix ailleurs. Toucher une ligne écrit la phrase dans le champ, à relire ou
 * à changer avant de jouer. Tout vient du serveur avec la barre : aucune requête de plus, aucun prix renvoyé.
 */
export default function Comptoir({ comptoir, occupe, onProposer }: { comptoir: ComptoirVue | undefined; occupe: boolean; onProposer: (phrase: string) => void }) {
  const t = useTranslations("solo.comptoir");
  const [ouvert, setOuvert] = useState(false);
  if (!comptoir) return null;

  const proposer = (phrase: string) => {
    onProposer(phrase);
    setOuvert(false);
  };
  const titre = "text-xs font-semibold uppercase tracking-wide text-ink-muted";
  const ligne = "flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1 text-left transition-colors hover:bg-panel-raised disabled:opacity-50 md:min-h-8";
  const tropCharge = comptoir.charge !== null && comptoir.charge.porteeLb > comptoir.charge.capaciteLb;

  return (
    <section aria-label={t("aria")} className="mb-1.5">
      <button
        type="button"
        aria-expanded={ouvert}
        onClick={() => setOuvert((v) => !v)}
        className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors md:min-h-8 ${ouvert ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
      >
        {t("pastille")}
        <span aria-hidden="true">{ouvert ? "▾" : "▸"}</span>
      </button>
      {ouvert && (
        <div className="mt-1.5 flex max-h-[45dvh] flex-col gap-3 overflow-y-auto rounded-lg border border-edge bg-panel p-3 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 className="font-semibold text-ink">{t("titre")}</h3>
            <span className="text-xs text-ink-muted">{comptoir.ville}</span>
          </div>
          {comptoir.lots.length > 0 && (
            <ul className="flex flex-col">
              {comptoir.lots.map((l) => (
                <li key={l.id} className="odd:bg-panel-sunken/60">
                  <button type="button" disabled={occupe} onClick={() => proposer(l.phrase)} title={t("acheter", { lot: l.label })} className={ligne}>
                    <span className="min-w-0 flex-1 text-ink">
                      {l.label}
                      {l.raison && <span className="ml-1.5 text-xs text-ink-muted">{l.raison}</span>}
                    </span>
                    {l.poidsLb !== null && <span className="shrink-0 whitespace-nowrap text-xs text-ink-muted">{t("poids", { kg: kg(l.poidsLb) })}</span>}
                    <span className={`min-w-24 shrink-0 whitespace-nowrap text-right font-mech ${couleurDuPrix(l.niveau)}`}>{formatCpFr(l.priceCp)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {comptoir.noir && (
            <div className="flex flex-col gap-1 rounded-md border border-edge border-l-2 border-l-danger bg-panel-sunken/60 p-2">
              <h4 className={titre}>{t("noir.titre", { nom: comptoir.noir.chez })}</h4>
              {comptoir.noir.offres.length === 0 ? (
                <p className="px-2 text-ink-soft">{t("noir.rien")}</p>
              ) : (
                <ul className="flex flex-col">
                  {comptoir.noir.offres.map((o) => (
                    <li key={o.id}>
                      <button type="button" disabled={occupe} onClick={() => proposer(o.phrase)} title={t("acheter", { lot: o.label })} className={ligne}>
                        <span className="min-w-0 flex-1 text-ink">{o.label}</span>
                        {o.poidsLb !== null && <span className="shrink-0 whitespace-nowrap text-xs text-ink-muted">{t("poids", { kg: kg(o.poidsLb) })}</span>}
                        <span className="min-w-24 shrink-0 whitespace-nowrap text-right font-mech text-ink">{formatCpFr(o.priceCp)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="px-2 text-xs text-ink-muted">{t(`noir.risque.${comptoir.noir.risque}`)}</p>
            </div>
          )}
          {comptoir.phraseNoir && (
            <button type="button" disabled={occupe} onClick={() => proposer(comptoir.phraseNoir!)} title={t("noir.ecrire")} className={`${ligne} text-ink-soft`}>
              {comptoir.phraseNoir}
            </button>
          )}
          {comptoir.manque.length > 0 && <p className="text-xs text-ink-muted">{t("manque", { denrees: comptoir.manque.join(", ") })}</p>}
          {comptoir.regles.length > 0 && (
            <div className="flex flex-col gap-1">
              <h4 className={titre}>{t("regles")}</h4>
              <ul className="flex flex-col gap-0.5">
                {comptoir.regles.map((r) => (
                  <li key={r} className="px-2 text-ink-soft">
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {comptoir.ventes.length > 0 && (
            <div className="flex flex-col gap-1">
              <h4 className={titre}>{t("sac")}</h4>
              <ul className="flex flex-col">
                {comptoir.ventes.map((v) => (
                  <li key={v.id}>
                    <button type="button" disabled={occupe} onClick={() => proposer(v.phrase)} title={t("vendre", { lot: v.label })} className={ligne}>
                      <span className="min-w-0 flex-1 text-ink">
                        {v.qty > 1 ? `${v.label} × ${v.qty}` : v.label}
                        {v.noir && <span className="ml-1.5 text-xs text-ink-muted">{t("noir.reprise")}</span>}
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-right font-mech text-ink">
                        {v.qty > 1 && v.suivantCp !== v.premierCp ? t("puis", { premier: formatCpFr(v.premierCp), suivant: formatCpFr(v.suivantCp) }) : formatCpFr(v.premierCp)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {comptoir.ailleurs.length > 0 && (
            <div className="flex flex-col gap-1">
              <h4 className={titre}>{t("ailleurs")}</h4>
              <ul className="flex flex-col gap-0.5">
                {comptoir.ailleurs.map((a) => (
                  <li key={a.id} className="px-2 text-ink-soft">
                    {a.phrase}
                    {a.prixCp !== null && <span className="ml-1.5 font-mech text-ink">{formatCpFr(a.prixCp)}</span>}
                    {a.date && <span className="ml-1.5 text-xs text-ink-muted">({a.date})</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {comptoir.charge && (
            <p className={`text-xs ${tropCharge ? "text-danger" : "text-ink-muted"}`}>
              {t(tropCharge ? "tropCharge" : "charge", { portee: kg(comptoir.charge.porteeLb), capacite: kg(comptoir.charge.capaciteLb) })}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
