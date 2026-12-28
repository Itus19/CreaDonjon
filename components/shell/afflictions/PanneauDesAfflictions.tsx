"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { VueDesAfflictions } from "@/src/server/services/afflictionsDuMj";
import ExposerAUneAffliction from "./ExposerAUneAffliction";

/**
 * V4-94 (option C de Gab) — la page « Afflictions » des Outils du MJ : qui
 * porte quoi, plusieurs personnes à la fois, hors combat, et « Un jour passe »
 * pour les contagions. La vue arrive avec la page (CABLAGE C1) ; elle se relit
 * seulement après un geste (une lecture, C5).
 */
export default function PanneauDesAfflictions({ campaignId, vueInitiale }: { campaignId: string; vueInitiale: VueDesAfflictions }) {
  const t = useTranslations("afflictions");
  const tm = useTranslations("maledictions");
  const [vue, setVue] = useState(vueInitiale);
  const [choisis, setChoisis] = useState<string[]>([]);
  const [journal, setJournal] = useState<string[]>([]);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function relire(faits: string[]) {
    setJournal(faits);
    const r = await fetch(`/api/campaigns/${campaignId}/afflictions`);
    if (r.ok) setVue((await r.json()) as VueDesAfflictions);
    else setErreur(t("erreur"));
  }

  async function unJourPasse() {
    await geste([], { kind: "jour" });
  }

  /** V4-95 : le MJ lève une malédiction (fin de récit). */
  async function lever(porteur: string, instanceId: string) {
    await geste([porteur], { kind: "lever_malediction", instanceId });
  }

  async function geste(cibles: string[], g: Record<string, unknown>) {
    if (occupe) return;
    setOccupe(true);
    setErreur(null);
    try {
      const r = await fetch(`/api/campaigns/${campaignId}/afflictions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cibles, geste: g }) });
      const corps = (await r.json().catch(() => null)) as { faits?: string[]; error?: string } | null;
      if (!r.ok) {
        setErreur(corps?.error ?? t("erreur"));
        return;
      }
      await relire(corps?.faits ?? []);
    } catch (e) {
      setErreur(`${t("erreur")} ${e instanceof Error ? e.message : ""}`.trim());
    } finally {
      setOccupe(false);
    }
  }

  const tous = vue.porteurs.map((p) => p.cle);
  const toutLaTable = tous.length > 0 && tous.every((c) => choisis.includes(c));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="rounded-full border border-gm px-2 py-0.5 text-xs text-gm hover:bg-panel-raised disabled:opacity-50" disabled={occupe || vue.maintenant === null} onClick={() => void unJourPasse()} title={t("unJourPasseAide")}>
          {t("unJourPasse")}
        </button>
        <span className="text-xs text-ink-muted">{t("unJourPasseAide")}</span>
      </div>

      {vue.porteurs.length === 0 ? (
        <p className="text-sm italic text-ink-muted">{t("aucunPorteur")}</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink-muted">
            <input type="checkbox" checked={toutLaTable} onChange={(e) => setChoisis(e.target.checked ? tous : [])} />
            {t("toutLaTable")}
          </label>
          <ul className="flex flex-col gap-1">
            {vue.porteurs.map((p) => (
              <li key={p.cle} className="rounded-xl border border-edge bg-panel p-2">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={choisis.includes(p.cle)} onChange={(e) => setChoisis((l) => (e.target.checked ? [...l, p.cle] : l.filter((c) => c !== p.cle)))} />
                  <span className="min-w-0 truncate text-sm font-semibold text-ink">{p.nom}</span>
                  {p.enCombat && <span className="rounded-full border border-edge px-1.5 text-xs text-ink-soft">{t("enCombat")}</span>}
                </label>
                <div className="mt-1 flex flex-wrap gap-1.5 pl-6">
                  {p.afflictions.length === 0 ? (
                    <span className="text-xs text-ink-muted">{t("aucune")}</span>
                  ) : (
                    p.afflictions.map((a) =>
                      a.famille === "malediction" ? (
                        // V4-95 : une malédiction se lève à la main (fin de récit : la faute réparée).
                        <span key={a.instanceId} className="inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full border border-danger/60 px-1.5 text-xs text-danger">
                          <span className="truncate">{a.nom}</span>
                          <button type="button" className="underline-offset-2 hover:underline" onClick={() => void lever(p.cle, a.instanceId)}>
                            {tm("lever")}
                          </button>
                        </span>
                      ) : (
                        <span key={a.instanceId} className={`max-w-full truncate whitespace-nowrap rounded-full border px-1.5 text-xs ${a.aSonInsu ? "border-dashed border-gm text-gm" : "border-edge text-ink-soft"}`}>
                          {a.nom}
                          {a.dormante && ` · ${t(a.famille === "dependance" ? "prisesRecentes" : "dormante")}`}
                          {a.pourFinir !== null && ` · ${t("reussites", { n: a.reussites ?? 0, total: a.pourFinir })}`}
                          {a.epuisement !== null && a.epuisement > 0 && ` · ${t("epuisement", { n: a.epuisement })}`}
                        </span>
                      ),
                    )
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ExposerAUneAffliction campaignId={campaignId} cibles={choisis} onJoue={(faits) => void relire(faits)} />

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
