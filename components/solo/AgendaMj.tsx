"use client";

import { useEffect, useState } from "react";
import Dropdown from "@/components/shared/Dropdown";

/**
 * V3.2-32 — L'agenda de la partie, à la main du MJ (`specs/vie-du-monde.md`
 * §5.1) : les rendez-vous et les états qui écrasent la routine des gens. Lu
 * à l'ouverture du panneau de scène seulement (une requête), écrit par
 * `/api/solo/agenda`. Un rendez-vous proposé par la narration s'y retrouve
 * aussi, une fois validé par le moteur.
 */

const BTN_SECONDARY =
  "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";
const CHAMP = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none focus:border-accent";

type Kind = "agenda" | "prison" | "injured" | "fled";
const KIND_LABELS: Record<Kind, string> = { agenda: "rendez-vous", prison: "en prison", injured: "blessé·e", fled: "en fuite" };

interface Ligne {
  id: string;
  who: { entityId: string } | { seed: number };
  kind: Kind;
  placeId: string | null;
  startsAt: number;
  endsAt: number | null;
  reason: string;
  source: "ai" | "gm" | "event";
}

const quand = (heures: number) => `jour ${Math.floor(heures / 24)}, ${String(heures % 24).padStart(2, "0")}h`;

export default function AgendaMj({
  campaignId,
  now,
  people,
  locations,
}: {
  campaignId: string;
  /** L'heure de la scène, en heures absolues (jour × 24 + heure). */
  now: number;
  people: { id: string; name: string }[];
  locations: { id: string; name: string }[];
}) {
  const [lignes, setLignes] = useState<Ligne[] | null>(null);
  const [who, setWho] = useState(people[0]?.id ?? "");
  const [kind, setKind] = useState<Kind>("agenda");
  const [placeId, setPlaceId] = useState(locations[0]?.id ?? "");
  const [dayOffset, setDayOffset] = useState(1);
  const [hour, setHour] = useState(8);
  const [hours, setHours] = useState<string>("2");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let annule = false;
    fetch(`/api/solo/agenda?campaignId=${encodeURIComponent(campaignId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const body = (await res.json()) as { lignes: Ligne[] };
        if (!annule) setLignes(body.lignes);
      })
      .catch(() => {
        if (!annule) setError("L'agenda n'a pas pu être lu.");
      });
    return () => {
      annule = true;
    };
  }, [campaignId]);

  const nom = (id: string | null) => people.find((p) => p.id === id)?.name ?? locations.find((l) => l.id === id)?.name ?? "quelqu'un";

  async function noter() {
    setBusy(true);
    setError(null);
    const startsAt = (Math.floor(now / 24) + dayOffset) * 24 + hour;
    const duree = hours.trim() === "" ? null : Number(hours);
    try {
      const res = await fetch("/api/solo/agenda", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, whoEntityId: who, kind, placeId: kind === "agenda" ? placeId : null, startsAt, hours: duree, reason }),
      });
      const body = (await res.json().catch(() => null)) as { ligne?: Ligne; error?: string } | null;
      if (!res.ok || !body?.ligne) {
        setError(body?.error ?? "La ligne n'a pas pu être notée.");
        return;
      }
      setLignes((avant) => [...(avant ?? []), body.ligne!].sort((a, b) => a.startsAt - b.startsAt));
      setReason("");
    } catch {
      setError("Le serveur n'a pas répondu.");
    } finally {
      setBusy(false);
    }
  }

  async function retirer(id: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/solo/agenda", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId, id }) });
      if (!res.ok) {
        setError("La ligne n'a pas pu être retirée.");
        return;
      }
      setLignes((avant) => (avant ?? []).filter((l) => l.id !== id));
    } catch {
      setError("Le serveur n'a pas répondu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Agenda (MJ)</span>
      {lignes === null && error === null && <p className="text-sm text-ink-muted">…</p>}
      {lignes !== null && lignes.length === 0 && <p className="text-sm text-ink-muted">Personne n&apos;a de rendez-vous ni d&apos;état noté.</p>}
      {lignes !== null && lignes.length > 0 && (
        <ul className="flex flex-col gap-1">
          {lignes.map((l) => (
            <li key={l.id} className="flex flex-wrap items-baseline gap-2 text-sm text-ink-soft">
              <span className="text-ink">{"entityId" in l.who ? nom(l.who.entityId) : "une personne calculée"}</span>
              <span>
                {KIND_LABELS[l.kind]}
                {l.placeId ? ` à ${nom(l.placeId)}` : ""} · {quand(l.startsAt)}
                {l.endsAt !== null ? ` → ${quand(l.endsAt)}` : " · jusqu'à nouvel ordre"} · {l.reason}
                {l.source === "ai" ? " (dit dans le récit)" : ""}
              </span>
              <button type="button" className={BTN_SECONDARY} onClick={() => void retirer(l.id)} disabled={busy}>
                retirer
              </button>
            </li>
          ))}
        </ul>
      )}

      {people.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <Dropdown aria-label="Personne" size="md" className="w-48" value={who} options={people.map((p) => ({ value: p.id, label: p.name }))} onChange={setWho} />
          <Dropdown
            aria-label="Nature"
            size="md"
            className="w-36"
            value={kind}
            options={(Object.keys(KIND_LABELS) as Kind[]).map((k) => ({ value: k, label: KIND_LABELS[k] }))}
            onChange={(v) => setKind(v as Kind)}
          />
          {kind === "agenda" && locations.length > 0 && (
            <Dropdown aria-label="Lieu" size="md" className="w-48" value={placeId} options={locations.map((l) => ({ value: l.id, label: l.name }))} onChange={setPlaceId} />
          )}
          <label className="flex flex-col gap-1 text-xs text-ink-soft">
            dans (jours)
            <input type="number" min={0} max={14} value={dayOffset} onChange={(e) => setDayOffset(Number(e.target.value))} className={`${CHAMP} w-20`} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-soft">
            à (heure)
            <input type="number" min={0} max={23} value={hour} onChange={(e) => setHour(Number(e.target.value))} className={`${CHAMP} w-20`} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-soft">
            durée (heures)
            <input
              type="number"
              min={1}
              max={kind === "agenda" ? 24 : 1440}
              value={hours}
              placeholder={kind === "agenda" ? "" : "sans fin"}
              onChange={(e) => setHours(e.target.value)}
              className={`${CHAMP} w-24`}
            />
          </label>
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs text-ink-soft">
            pourquoi
            <input type="text" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} className={CHAMP} />
          </label>
          <button type="button" className={BTN_SECONDARY} onClick={() => void noter()} disabled={busy || who === "" || reason.trim() === ""}>
            noter
          </button>
        </div>
      )}
      {error !== null && <span className="text-sm text-danger">{error}</span>}
    </div>
  );
}
