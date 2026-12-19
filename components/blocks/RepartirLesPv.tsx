"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ajusterLaPart, resteARepartir } from "@/lib/ui/repartirLesPv";

/**
 * V4-197 (Châtiment d'exaltation, esquisse A) — sous la rangée d'action, après « Lancer » : le total tiré par le
 * serveur, un compteur − / + par cible (au départ, parts égales), et « Répartir les N », qui joue l'activation avec
 * ces parts. Rien n'est dépensé avant ce bouton ; le serveur revérifie le total (gardé pour ce tour) et les cibles.
 */
export function RepartirLesPv(p: {
  total: number;
  partsInitiales: Readonly<Record<string, number>>;
  noms: Readonly<Record<string, string>>;
  busy: boolean;
  onRepartir: (parts: Record<string, number>) => void;
}) {
  const t = useTranslations("fiche.activation");
  const [parts, setParts] = useState<Record<string, number>>({ ...p.partsInitiales });
  const reste = resteARepartir(p.total, parts);
  const bouton = "rounded-md border border-border px-2 text-sm text-ink hover:border-accent disabled:opacity-40";
  return (
    <div className="flex flex-col gap-1.5 rounded-md bg-panel p-2.5">
      <p className="text-xs text-ink-muted">{t("partageTotal", { total: p.total, reste })}</p>
      {Object.keys(parts).map((id) => (
        <div key={id} className="flex items-center justify-between gap-2 text-sm">
          <span className="min-w-0 flex-1 break-words text-ink">{p.noms[id] ?? id}</span>
          <button type="button" className={bouton} disabled={p.busy || (parts[id] ?? 0) <= 0} onClick={() => setParts(ajusterLaPart(parts, id, -1, p.total))} aria-label={t("partageMoins", { nom: p.noms[id] ?? id })}>
            −
          </button>
          <span className="mech w-8 text-center text-accent">{parts[id] ?? 0}</span>
          <button type="button" className={bouton} disabled={p.busy || reste <= 0} onClick={() => setParts(ajusterLaPart(parts, id, 1, p.total))} aria-label={t("partagePlus", { nom: p.noms[id] ?? id })}>
            +
          </button>
        </div>
      ))}
      <div>
        <button type="button" disabled={p.busy} onClick={() => p.onRepartir(parts)} className="rounded-md border border-accent px-3 py-1 text-sm text-accent hover:bg-accent/10 disabled:opacity-40">
          {t("partageRepartir", { total: p.total - reste })}
        </button>
      </div>
    </div>
  );
}
