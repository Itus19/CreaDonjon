"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Checkbox from "@/components/shared/Checkbox";
import { signalerGeste } from "@/lib/ui/signalGeste";
import type { QuestColumnEntry } from "@/lib/solo/types";

/**
 * V4-24 — Les étapes d'une quête, dans le volet du Monde comme dans la feuille
 * du téléphone. Une étape que le moteur vérifie (un objet remis, une personne à
 * qui parler) garde sa pastille : elle se coche toute seule. Celle qu'il ne
 * sait pas vérifier porte une case, sur l'écran solo seulement (`campaignId`) ;
 * « Annuler ce tour » la décoche.
 */
export default function EtapesDeQuete({ quete, campaignId }: { quete: QuestColumnEntry; campaignId?: string }) {
  const t = useTranslations("solo");
  // docs/CABLAGE.md C5 : la case change ici, et le signal fait relire la fiche et le fil (la récompense), pas la page.
  const [cochees, setCochees] = useState<ReadonlySet<string>>(new Set());
  const [enCours, setEnCours] = useState(false);
  const [fait, setFait] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function cocher(objectiveId: string) {
    setEnCours(true);
    setErreur(null);
    try {
      const res = await fetch("/api/solo/quetes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, blockId: quete.id, objectiveId }),
      });
      const corps = (await res.json().catch(() => null)) as { error?: unknown; fait?: unknown } | null;
      if (res.ok) {
        setCochees((avant) => new Set([...avant, objectiveId]));
        setFait(typeof corps?.fait === "string" ? corps.fait : null);
        signalerGeste();
      } else {
        setErreur(typeof corps?.error === "string" ? corps.error : t("queteCocheImpossible"));
      }
    } catch (cause) {
      console.error("Étape de quête non cochée", cause);
      setErreur(t("queteCocheImpossible"));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <ul className="mt-1 flex flex-col gap-0.5">
        {quete.objectives.map((o) => {
          const faite = o.done || cochees.has(o.id);
          return (
            <li key={o.id} className={`text-sm ${faite ? "text-ink-muted line-through" : "text-ink-soft"}`}>
              {!faite && o.aLaMain && campaignId ? (
                <Checkbox checked={false} disabled={enCours} onChange={() => void cocher(o.id)} label={o.text} ecritAilleurs />
              ) : (
                <>
                  {faite ? "✓" : "○"} {o.text}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {fait && (
        <p role="status" className="text-xs text-ink-soft">
          {fait}
        </p>
      )}
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </>
  );
}
