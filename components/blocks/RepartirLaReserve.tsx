"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { aPartsEgales, pas, peutAjouter, peutRetirer, resteARepartir } from "@/lib/ui/reserveDeDegats";
import { infligerLaReserve, type ReserveARepartir } from "@/lib/ui/activationApi";
import { ErreurLancer } from "@/lib/ui/outilDes";

/**
 * V4-118 (H4, esquisse table A) — sous la rangée, après le jet : la réserve
 * lancée, une ligne par cible avec ses pas « − / + », ce qui reste à
 * répartir, « À parts égales », puis « Infliger ». Les parts de départ sont
 * celles que le moteur aurait jouées. Le serveur revérifie tout.
 */
export default function RepartirLaReserve({
  entityId,
  campaignId,
  nom,
  reserve,
  onInflige,
}: {
  entityId: string;
  campaignId: string;
  /** Absent : le nom que le serveur a mis sur la réserve. */
  nom?: string;
  reserve: ReserveARepartir;
  onInflige: (changes: string[]) => void;
}) {
  const t = useTranslations("fiche.activation.reserve");
  const [parts, setParts] = useState<Record<string, number>>(() => Object.fromEntries(reserve.cibles.map((c) => [c.participantId, c.part])));
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const titre = nom ?? reserve.label;
  const etat = { total: reserve.total, plafond: reserve.plafond, parts };
  const reste = resteARepartir(etat);
  const somme = reserve.total - reste;

  async function infliger() {
    setEnvoi(true);
    setErreur(null);
    try {
      const r = await infligerLaReserve(entityId, { campaignId, jeton: reserve.jeton, parts }, t("erreur"));
      onInflige(r.changes);
    } catch (e) {
      if (e instanceof ErreurLancer) setErreur(e.message);
      else {
        console.error("Réserve non infligée", e);
        setErreur(t("erreur"));
      }
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-edge/60 bg-panel-raised px-2.5 py-2.5">
      <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
        {reserve.plafond === null ? t("titre", { nom: titre, total: reserve.total }) : t("titrePlafond", { nom: titre, total: reserve.total, plafond: reserve.plafond })}
      </p>
      {reserve.cibles.map((c) => (
        <div key={c.participantId} className="flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 break-words text-ink">{c.label}</span>
          <button
            type="button"
            className="min-h-11 min-w-11 rounded-md border border-edge text-accent disabled:opacity-35"
            aria-label={t("retirer", { cible: c.label })}
            disabled={envoi || !peutRetirer(etat, c.participantId)}
            onClick={() => setParts(pas(etat, c.participantId, -1))}
          >
            −
          </button>
          <span className="mech w-8 text-center text-accent" aria-live="polite">
            {parts[c.participantId] ?? 0}
          </span>
          <button
            type="button"
            className="min-h-11 min-w-11 rounded-md border border-edge text-accent disabled:opacity-35"
            aria-label={t("ajouter", { cible: c.label })}
            disabled={envoi || !peutAjouter(etat, c.participantId)}
            onClick={() => setParts(pas(etat, c.participantId, 1))}
          >
            +
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-accent">{t("reste", { n: reste })}</span>
        <button
          type="button"
          className="min-h-11 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel disabled:opacity-50"
          disabled={envoi}
          onClick={() => setParts(aPartsEgales(etat, reserve.cibles.map((c) => c.participantId)))}
        >
          {t("partsEgales")}
        </button>
        <button
          type="button"
          className="min-h-11 shrink-0 rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
          disabled={envoi}
          onClick={() => void infliger()}
        >
          {t("infliger", { n: somme })}
        </button>
      </div>
      {erreur !== null && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}
