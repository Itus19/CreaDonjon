"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Checkbox from "@/components/shared/Checkbox";
import Dropdown from "@/components/shared/Dropdown";
import { EVENEMENTS_DE_VIE, type EvenementDeVie } from "@/src/core/worldgen/filDeVieEtat";
import type { ViesDuMj } from "@/src/server/services/mainSurLesVies";

/**
 * V4-361 (`specs/vie-du-monde.md` §20.9) — Les fils de vie, à la main du MJ :
 * écrire ce qui arrive à une personne que la partie suit. Le fait l'emporte sur
 * ce que le moteur aurait tiré. Lu à l'ouverture du panneau de scène seulement
 * (une requête), comme l'agenda ; absent quand les vies du monde sont figées.
 */

const BTN_SECONDARY = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";
const CHAMP = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none focus:border-accent";

export default function ViesMj({ campaignId }: { campaignId: string }) {
  const t = useTranslations("solo.vies");
  const [gens, setGens] = useState<ViesDuMj | null>(null);
  const [qui, setQui] = useState("");
  const [quoi, setQuoi] = useState<EvenementDeVie>("bereavement");
  const [texte, setTexte] = useState("");
  const [dit, setDit] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let annule = false;
    fetch(`/api/solo/vies?campaignId=${encodeURIComponent(campaignId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Réponse ${res.status}`);
        const body = (await res.json()) as { gens: ViesDuMj | null };
        if (annule) return;
        setGens(body.gens);
        setQui(body.gens?.[0]?.id ?? "");
      })
      .catch(() => {
        if (!annule) setError(t("illisible"));
      });
    return () => {
      annule = true;
    };
  }, [campaignId, t]);

  async function envoyer(method: "POST" | "DELETE", corps: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/solo/vies", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId, ...corps }) });
      const body = (await res.json().catch(() => null)) as { gens?: ViesDuMj; error?: string } | null;
      if (!res.ok || !body?.gens) {
        setError(body?.error ?? t("echec"));
        return;
      }
      setGens(body.gens);
      if (method === "POST") setTexte("");
    } catch {
      setError(t("sansReponse"));
    } finally {
      setBusy(false);
    }
  }

  // Vies figées : l'outil n'a rien à écrire.
  if (gens === null && error === null) return null;
  const faits = (gens ?? []).flatMap((g) => g.faits.map((f) => ({ ...f, id: g.id, nom: g.nom })));

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("mjTitre")}</span>
      {gens?.length === 0 && <p className="text-sm text-ink-muted">{t("personne")}</p>}
      {faits.length > 0 && (
        <ul className="flex flex-col gap-1">
          {faits.map((f) => (
            <li key={`${f.id}-${f.saison}-${f.quoi}`} className="flex flex-wrap items-baseline gap-2 text-sm text-ink-soft">
              <span>
                <span className="text-ink">{f.nom}</span> · {f.quand} · {f.texte}
                {!f.dit && ` (${t("cache")})`}
              </span>
              {f.mj && (
                <button type="button" className={BTN_SECONDARY} onClick={() => void envoyer("DELETE", { id: f.id, saison: f.saison, quoi: f.quoi })} disabled={busy}>
                  {t("retirer")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {gens !== null && gens.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <Dropdown aria-label={t("qui")} size="sm" className="w-44" value={qui} options={gens.map((g) => ({ value: g.id, label: g.nom }))} onChange={setQui} />
          <Dropdown aria-label={t("quoi")} size="sm" className="w-44" value={quoi} options={EVENEMENTS_DE_VIE.map((x) => ({ value: x, label: t(`faits.${x}`) }))} onChange={(x) => setQuoi(x as EvenementDeVie)} />
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs text-ink-soft">
            {t("texte")}
            <input type="text" maxLength={200} value={texte} onChange={(e) => setTexte(e.target.value)} className={CHAMP} />
          </label>
          <Checkbox className="self-center text-sm text-ink-soft" label={t("dit")} checked={dit} onChange={() => setDit((d) => !d)} />
          <button type="button" className={BTN_SECONDARY} onClick={() => void envoyer("POST", { id: qui, quoi, texte, dit })} disabled={busy || qui === ""}>
            {t("noter")}
          </button>
        </div>
      )}
      {error !== null && <span className="text-sm text-danger">{error}</span>}
    </div>
  );
}
