"use client";

import { useTranslations } from "next-intl";
import type { VueDuLogis } from "@/src/i18n/logementFr";
import { proposerUnePhrase } from "@/components/solo/phraseProposee";

const BOUTON = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised";
const COLONNES = ["rent", "lodger", "own"] as const;

/**
 * V4-351 — « Te loger », après « Ta maison » : le toit du personnage et son
 * terme, ce qu'il doit, puis un quartier par ligne et le prix de chaque façon
 * d'y loger. Un prix s'écrit dans « Que fais-tu ? », à relire avant d'envoyer :
 * rien ne se paie d'ici. Une façon qui n'existe nulle part ici n'a pas de colonne.
 */
export default function TonLogis({ logis }: { logis: VueDuLogis }) {
  const t = useTranslations("solo.logis");
  const colonnes = COLONNES.filter((c) => logis.quartiers.some((q) => q.cases.some((x) => x.toit === c)));
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-edge bg-panel p-3 text-sm text-ink-soft" aria-label={t("titre")}>
      <h3 className="text-sm font-semibold text-ink">{t("titre")}</h3>
      {logis.actuel && (
        <div className="flex flex-col gap-1.5">
          <span className="text-ink">{logis.actuel}</span>
          {logis.quitter && (
            <span>
              <button type="button" onClick={() => proposerUnePhrase(logis.quitter!)} className={BOUTON}>
                {t("partir")}
              </button>
            </span>
          )}
        </div>
      )}
      {logis.du && (
        <div className="flex flex-col gap-1.5">
          <span className="text-ink">{logis.du.texte}</span>
          <span>
            <button type="button" onClick={() => proposerUnePhrase(logis.du!.phrase)} className={BOUTON}>
              {t("regler")}
            </button>
          </span>
        </div>
      )}
      {logis.ville.map((v) => (
        <p key={v}>{v}</p>
      ))}
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-edge text-xs text-ink-muted">
            <th scope="col" className="py-1 pr-2 font-semibold">{t("quartier")}</th>
            {colonnes.map((c) => (
              <th key={c} scope="col" className="px-1 py-1 text-right font-semibold">{t(c)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {logis.quartiers.map((q) => (
            <tr key={q.nom} className="border-b border-edge last:border-b-0">
              <th scope="row" className="py-1.5 pr-2 font-normal text-ink">{q.nom}</th>
              {colonnes.map((c) => {
                const x = q.cases.find((y) => y.toit === c);
                return (
                  <td key={c} className="px-1 py-1.5 text-right">
                    {x && (
                      <button type="button" onClick={() => proposerUnePhrase(x.phrase)} title={t("ecrire", { phrase: x.phrase })} className="whitespace-nowrap rounded-full border border-edge px-2 py-0.5 text-xs tabular-nums text-ink transition-colors hover:bg-panel-raised">
                        {x.prix}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
