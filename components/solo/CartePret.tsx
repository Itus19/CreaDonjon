"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { FilItem } from "@/lib/solo/types";

type Offre = Extract<FilItem, { kind: "ready_offer" }>;

const BOUTON = "min-h-11 rounded-md border border-accent px-3 py-0.5 text-xs font-medium text-accent transition-colors hover:bg-panel-raised disabled:opacity-50 sm:min-h-0";
const BOUTON_DISCRET = "min-h-11 rounded-md border border-edge px-3 py-0.5 text-xs font-medium text-ink-soft transition-colors hover:bg-panel-raised disabled:opacity-50 sm:min-h-0";

/**
 * V4-67 (esquisse B, choix de l'auteur) — l'action que le personnage tenait
 * prête vient de se déclencher, dans le fil : le tour des PNJ attend. Un
 * bouton par cible que l'action atteint à cet instant (pas seulement celle qui
 * a déclenché), « Reculer » pour un recul préparé, et « Pas encore », qui
 * garde l'action pour un autre déclencheur. Écrire une autre phrase vaut
 * « Pas encore ». Le serveur joue l'action et ses dés (règle 8). Une fois
 * répondue, la ligne garde sa réponse en pastille, comme « Frapper au
 * passage » (`CarteOpportunite`). Un geste, jamais un sondage.
 */
export default function CartePret({ item, campaignId, onRepondu }: { item: Offre; campaignId: string | null; onRepondu: () => void }) {
  const t = useTranslations("solo.pretOffre");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function repondre(cibleId: string | null) {
    if (!campaignId) return;
    setBusy(true);
    setErreur(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/solo/pret`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pnjParticipantId: item.pnjParticipantId, cibleId }),
      });
      if (!res.ok) {
        const corps: unknown = await res.json().catch(() => null);
        setErreur(corps && typeof corps === "object" && typeof (corps as { error?: unknown }).error === "string" ? (corps as { error: string }).error : t("erreur"));
        return;
      }
      onRepondu();
    } catch (e) {
      console.error("Réponse à l'action prête en échec", e);
      setErreur(t("erreur"));
    } finally {
      setBusy(false);
    }
  }

  const question =
    item.action === "recul" ? t("questionRecul", { nom: item.pnjLabel }) : item.action === "sort" && item.sort ? t("questionSort", { nom: item.pnjLabel, sort: item.sort }) : t("question", { nom: item.pnjLabel });
  const reponse = item.etat === "garde" ? t("garde") : item.action === "recul" ? t("recule") : t("joue", { nom: item.cibleLabel ?? "" });

  return (
    <section aria-label={t("aria", { nom: item.pnjLabel })} className="flex flex-col gap-1 self-start border-l-2 border-accent py-0.5 pl-2">
      <p className="text-sm text-ink-soft">{question}</p>
      {item.etat === "en_attente" && campaignId ? (
        <div className="flex flex-wrap items-center gap-2">
          {item.action === "recul" ? (
            <button type="button" onClick={() => void repondre(item.pnjParticipantId)} disabled={busy} className={BOUTON}>
              {t("reculer")}
            </button>
          ) : (
            item.cibles.map((c) => (
              <button key={c.id} type="button" onClick={() => void repondre(c.id)} disabled={busy} className={BOUTON}>
                {c.label}
              </button>
            ))
          )}
          <button type="button" onClick={() => void repondre(null)} disabled={busy} className={BOUTON_DISCRET}>
            {t("pasEncore")}
          </button>
        </div>
      ) : item.etat !== "en_attente" ? (
        <span className="self-start rounded-full border border-edge bg-panel-sunken px-2 py-0.5 text-xs text-ink-soft">{reponse}</span>
      ) : null}
      {erreur && (
        <span role="alert" className="text-xs text-danger">
          {erreur}
        </span>
      )}
    </section>
  );
}
