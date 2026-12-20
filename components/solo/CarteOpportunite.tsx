"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { FilItem } from "@/lib/solo/types";

type Offre = Extract<FilItem, { kind: "opportunity_offer" }>;

/**
 * V4-65 (esquisse B, choix de l'auteur) — l'attaque d'opportunité offerte au
 * personnage, dans le fil : un PNJ fuit son allonge et le tour des PNJ
 * attend. Deux boutons sur la ligne : « Frapper au passage » (le serveur lance
 * l'attaque et ses dégâts, règle 8) ou « Le laisser partir ». Écrire une autre
 * phrase vaut « Le laisser partir ». Une fois répondue, la ligne garde sa
 * réponse en pastille. Un geste, jamais un sondage ; l'écran relit ensuite le
 * fil (docs/CABLAGE.md C5).
 *
 * V4-197 (Vengeur implacable, esquisse A) : un coup qui arrête le PNJ ouvre,
 * sous la carte, la rangée des places du demi-déplacement que le moteur a
 * calculées sur le plan (« Rester au contact » d'abord) ; un choix joue le pas
 * et le tour des PNJ reprend.
 */
type Place = { cle: string; label: string; metres: number };
export default function CarteOpportunite({ item, campaignId, onRepondu }: { item: Offre; campaignId: string | null; onRepondu: () => void }) {
  const t = useTranslations("solo.opportunite");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [apresLeCoup, setApresLeCoup] = useState<{ faits: string[]; places: Place[] } | null>(null);

  async function repondre(frapper: boolean, place?: string) {
    if (!campaignId) return;
    setBusy(true);
    setErreur(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/solo/opportunite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pnjParticipantId: item.pnjParticipantId, frapper, ...(place ? { place } : {}) }),
      });
      if (!res.ok) {
        const corps: unknown = await res.json().catch(() => null);
        setErreur(corps && typeof corps === "object" && typeof (corps as { error?: unknown }).error === "string" ? (corps as { error: string }).error : t("erreur"));
        return;
      }
      const corps: unknown = await res.json().catch(() => null);
      const lu = lirePlaces(corps);
      if (lu && place === undefined) {
        setApresLeCoup(lu);
        return;
      }
      setApresLeCoup(null);
      onRepondu();
    } catch (e) {
      console.error("Réponse à l'attaque d'opportunité en échec", e);
      setErreur(t("erreur"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label={t("aria", { nom: item.pnjLabel })} className="flex flex-col gap-1 self-start border-l-2 border-accent py-0.5 pl-2">
      <p className="text-sm text-ink-soft">{t("question", { nom: item.pnjLabel })}</p>
      {item.etat === "en_attente" && campaignId && apresLeCoup ? (
        <div className="flex flex-col gap-1">
          {apresLeCoup.faits.map((f, i) => (
            <p key={i} className="text-sm text-ink-soft">
              {f}
            </p>
          ))}
          <p className="text-xs text-ink-soft">{t("place")}</p>
          <div className="flex flex-wrap items-center gap-2">
            {apresLeCoup.places.map((pl) => (
              <button
                key={pl.cle}
                type="button"
                onClick={() => void repondre(true, pl.cle)}
                disabled={busy}
                className="min-h-11 rounded-md border border-accent px-3 py-0.5 text-xs font-medium text-accent transition-colors hover:bg-panel-raised disabled:opacity-50 sm:min-h-0"
              >
                {pl.label}
                {pl.metres > 0 ? <span className="ml-1 text-ink-soft">{String(pl.metres).replace(".", ",")} m</span> : null}
              </button>
            ))}
          </div>
        </div>
      ) : item.etat === "en_attente" && campaignId ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void repondre(true)}
            disabled={busy}
            className="min-h-11 rounded-md border border-accent px-3 py-0.5 text-xs font-medium text-accent transition-colors hover:bg-panel-raised disabled:opacity-50 sm:min-h-0"
          >
            {t("frapper")}
          </button>
          <button
            type="button"
            onClick={() => void repondre(false)}
            disabled={busy}
            className="min-h-11 rounded-md border border-accent px-3 py-0.5 text-xs font-medium text-accent transition-colors hover:bg-panel-raised disabled:opacity-50 sm:min-h-0"
          >
            {t("laisser")}
          </button>
        </div>
      ) : item.etat !== "en_attente" ? (
        <span className="self-start rounded-full border border-edge bg-panel-sunken px-2 py-0.5 text-xs text-ink-soft">{item.etat === "frappe" ? t("frappe") : t("laisse")}</span>
      ) : null}
      {erreur && (
        <span role="alert" className="text-xs text-danger">
          {erreur}
        </span>
      )}
    </section>
  );
}

/** La réponse d'un coup qui arrête le PNJ : ses faits et les places du demi-déplacement. `null` : rien à choisir. */
function lirePlaces(corps: unknown): { faits: string[]; places: Place[] } | null {
  if (!corps || typeof corps !== "object") return null;
  const o = corps as { faits?: unknown; places?: unknown };
  if (!Array.isArray(o.places) || o.places.length === 0) return null;
  const places = o.places.flatMap((p): Place[] => {
    const x = p as { cle?: unknown; label?: unknown; metres?: unknown };
    return typeof x.cle === "string" && typeof x.label === "string" ? [{ cle: x.cle, label: x.label, metres: typeof x.metres === "number" ? x.metres : 0 }] : [];
  });
  const faits = Array.isArray(o.faits) ? o.faits.filter((f): f is string => typeof f === "string") : [];
  return places.length > 0 ? { faits, places } : null;
}
