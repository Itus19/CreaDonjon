"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { DangerDuMilieu } from "@/src/core/rules/milieu";
import type { VueDuMilieu } from "@/src/server/services/milieuALaTable";

/**
 * V4-92 (esquisse A, recommandée) — la page « Milieu » des Outils du MJ : les
 * dangers de la scène en pastilles (pointillés : lus dans la météo ; plein :
 * en jeu), qu'un geste allume ou éteint ; qui est exposé et ce qui le
 * protège ; « Une heure passe » lance les sauvegardes. Même allure que la
 * page « Afflictions » (pastilles, cases à cocher, journal). La vue arrive
 * avec la page (CABLAGE C1) ; elle se relit seulement après un geste (C5).
 */
export default function PanneauDuMilieu({ campaignId, vueInitiale }: { campaignId: string; vueInitiale: VueDuMilieu }) {
  const t = useTranslations("milieu");
  const [vue, setVue] = useState(vueInitiale);
  const [choisis, setChoisis] = useState<string[]>([]);
  const [journal, setJournal] = useState<string[]>([]);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function jouer(geste: { kind: "basculer"; danger: DangerDuMilieu; actif: boolean } | { kind: "heure"; cibles: string[] }) {
    setOccupe(true);
    setErreur(null);
    try {
      const r = await fetch(`/api/campaigns/${campaignId}/milieu`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ geste }) });
      const corps = (await r.json().catch(() => null)) as { faits?: string[]; error?: string } | null;
      if (!r.ok) {
        setErreur(corps?.error ?? t("erreur"));
        return;
      }
      setJournal(corps?.faits ?? []);
      const relue = await fetch(`/api/campaigns/${campaignId}/milieu`);
      if (relue.ok) setVue((await relue.json()) as VueDuMilieu);
      else setErreur(t("erreur"));
    } catch (e) {
      setErreur(`${t("erreur")} ${e instanceof Error ? e.message : ""}`.trim());
    } finally {
      setOccupe(false);
    }
  }

  const tous = vue.personnes.map((p) => p.cle);
  const toutLaTable = tous.length > 0 && tous.every((c) => choisis.includes(c));

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-edge bg-panel p-2.5">
        <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">{vue.lieu ? t("dangersDe", { lieu: vue.lieu }) : t("dangers")}</p>
        <p className="mt-0.5 text-xs text-ink-muted">
          {vue.meteo
            ? t("meteo", { temperature: vue.meteo.temperatureC, precipitation: t(`precipitations.${vue.meteo.precipitation}`), vent: t(`vents.${vue.meteo.wind}`) }) + (vue.meteo.elevationM !== null ? ` · ${t("altitude", { metres: vue.meteo.elevationM })}` : "")
            : t("sansLieu")}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {vue.dangers.map((d) => (
            <button
              key={d.danger}
              type="button"
              disabled={occupe}
              aria-pressed={d.enJeu}
              onClick={() => void jouer({ kind: "basculer", danger: d.danger, actif: !d.enJeu })}
              className={`rounded-full border px-2 py-0.5 text-xs disabled:opacity-50 ${d.lu ? "border-dashed" : ""} ${d.enJeu ? "border-gm bg-panel-raised text-gm" : "border-edge text-ink-soft hover:bg-panel-raised"}`}
            >
              {t(`noms.${d.danger}`)}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-ink-muted">{t("legende")}</p>
      </div>

      {vue.personnes.length === 0 ? (
        <p className="text-sm italic text-ink-muted">{t("aucunePersonne")}</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink-muted">
            <input type="checkbox" checked={toutLaTable} onChange={(e) => setChoisis(e.target.checked ? tous : [])} />
            {t("toutLaTable")}
          </label>
          <ul className="flex flex-col gap-1">
            {vue.personnes.map((p) => (
              <li key={p.cle} className="rounded-xl border border-edge bg-panel p-2">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={choisis.includes(p.cle)} onChange={(e) => setChoisis((l) => (e.target.checked ? [...l, p.cle] : l.filter((c) => c !== p.cle)))} />
                  <span className="min-w-0 truncate text-sm font-semibold text-ink">{p.nom}</span>
                </label>
                <div className="mt-1 flex flex-wrap gap-1.5 pl-6">
                  {p.protections.length === 0 ? (
                    <span className="rounded-full border border-danger px-1.5 text-xs text-danger">{t("sansProtection")}</span>
                  ) : (
                    p.protections.map((x) => (
                      <span key={x} className="rounded-full border border-edge px-1.5 text-xs text-ink-soft">
                        {x}
                      </span>
                    ))
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="rounded-full border border-gm px-2 py-0.5 text-xs text-gm hover:bg-panel-raised disabled:opacity-50" disabled={occupe || !vue.horloge || choisis.length === 0} onClick={() => void jouer({ kind: "heure", cibles: choisis })}>
              {t("uneHeurePasse")}
            </button>
            <span className="text-xs text-ink-muted">{t("uneHeurePasseAide")}</span>
          </div>
        </div>
      )}

      {erreur && <p className="text-xs text-danger">{erreur}</p>}
      {journal.length > 0 && (
        <div className="rounded-xl border border-edge bg-panel-sunken p-2.5">
          <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t("journal")}</p>
          <ul className="mt-1 list-disc pl-4 text-sm text-ink">
            {journal.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
