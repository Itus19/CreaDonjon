"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ObjetsRaresVue } from "@/src/core/economie/connaisseurs";
import { formatCpFr } from "@/src/i18n/fr";

type Objet = ObjetsRaresVue["objets"][number];

/**
 * V4-102 (esquisse A) — une pastille « Objets rares » à côté des Denrées : ce que valent les objets magiques du sac
 * (seulement si le personnage le sait), ce qu'on en donne ici, qui s'y connaît, ce qu'on peut acheter ou faire
 * chercher. Toucher une ligne écrit la phrase dans le champ. Tout vient du serveur avec la barre : une valeur que le
 * personnage ignore n'arrive jamais jusqu'ici.
 */
export default function ObjetsRares({ vue, occupe, onProposer }: { vue: ObjetsRaresVue | undefined; occupe: boolean; onProposer: (phrase: string) => void }) {
  const t = useTranslations("solo.objetsRares");
  const [ouvert, setOuvert] = useState(false);
  if (!vue) return null;

  const proposer = (phrase: string) => {
    onProposer(phrase);
    setOuvert(false);
  };
  const titre = "text-xs font-semibold uppercase tracking-wide text-ink-muted";
  const bouton = "inline-flex min-h-11 shrink-0 items-center rounded-full border border-edge px-3 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50 md:min-h-8";
  const valeur = (o: Objet) => {
    if (o.estimation === "a_chercher") return t("inconnue");
    if (o.estimation === "ignoree") return t("introuvable");
    return o.estimation === "inestimable" ? t("inestimable") : t("vaut", { prix: formatCpFr(o.estimation) });
  };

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
          {vue.objets.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className={titre}>{t("sac")}</h3>
              <ul className="flex flex-col">
                {vue.objets.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-2 py-1.5 odd:bg-panel-sunken/60">
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="text-ink">{o.qty > 1 ? `${o.label} × ${o.qty}` : o.label}</p>
                      <p className="text-xs text-ink-muted">
                        {valeur(o)}
                        {o.raison && <span className="block">{o.raison}</span>}
                      </p>
                    </div>
                    {o.phraseEstimer && (
                      <button type="button" disabled={occupe} onClick={() => proposer(o.phraseEstimer!)} aria-label={t("estimerObjet", { objet: o.label })} className={bouton}>
                        {t("estimer")}
                      </button>
                    )}
                    {o.phraseVendre && o.offreCp !== null && (
                      <button type="button" disabled={occupe} onClick={() => proposer(o.phraseVendre!)} aria-label={t("vendreObjet", { objet: o.label, prix: formatCpFr(o.offreCp) })} className={bouton}>
                        {t("vendre")}
                        <span className="ml-1.5 whitespace-nowrap font-mech">{formatCpFr(o.offreCp)}</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {vue.connaisseurs.map((c) => (
            <div key={c.cle} className="flex flex-col gap-1.5 rounded-md border border-edge p-2">
              <div>
                <h3 className="font-semibold text-ink">{c.nom}</h3>
                <p className="text-xs text-ink-muted">{c.portrait}</p>
              </div>
              {c.piece && (
                <div className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 text-ink">{t("aVendre", { piece: c.piece.label })}</span>
                  <button type="button" disabled={occupe} onClick={() => proposer(c.piece!.phrase)} aria-label={t("acheterPiece", { piece: c.piece.label, prix: formatCpFr(c.piece.prixCp) })} className={bouton}>
                    {t("acheter")}
                    <span className="ml-1.5 whitespace-nowrap font-mech">{formatCpFr(c.piece.prixCp)}</span>
                  </button>
                </div>
              )}
              {c.commande && (
                <div className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 text-ink">{t(`commande.${c.commande.etat}`, { piece: c.commande.label })}</span>
                  {c.commande.phrase && c.commande.prixCp !== null && (
                    <button type="button" disabled={occupe} onClick={() => proposer(c.commande!.phrase!)} aria-label={t("acheterPiece", { piece: c.commande.label, prix: formatCpFr(c.commande.prixCp) })} className={bouton}>
                      {t("acheter")}
                      <span className="ml-1.5 whitespace-nowrap font-mech">{formatCpFr(c.commande.prixCp)}</span>
                    </button>
                  )}
                </div>
              )}
              {c.phraseCommander && (
                <button type="button" disabled={occupe} onClick={() => proposer(c.phraseCommander!)} className={`${bouton} self-start`}>
                  {t("commander")}
                </button>
              )}
            </div>
          ))}
          {(vue.phraseChercher || vue.aRevoir.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {vue.aRevoir.map((c) => (
                <button key={c.nom} type="button" disabled={occupe} onClick={() => proposer(c.phrase)} className={bouton}>
                  {t("retourner", { nom: c.nom })}
                </button>
              ))}
              {vue.phraseChercher && (
                <button type="button" disabled={occupe} onClick={() => proposer(vue.phraseChercher!)} className={bouton}>
                  {t("chercher")}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
