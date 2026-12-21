"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { FilItem } from "@/lib/solo/types";

type Offre = Extract<FilItem, { kind: "event_reaction_offer" }>;

/**
 * V4-109 (esquisse A, choix de l'auteur) — la réaction offerte au personnage,
 * dans le fil, sur le modèle de l'attaque d'opportunité (`CarteOpportunite`) :
 * un PNJ lance un sort (Contresort) ou vient de le frapper au contact
 * (Représailles), ou un compagnon vient de tomber à 0 PV (V4-197, le rattraper), ou un
 * ennemi commence son tour (V4-197, l'attirer),
 * et le tour des PNJ attend. Deux boutons sur la ligne :
 * réagir (le serveur lance tout, règle 8) ou laisser. Écrire une autre phrase
 * vaut « laisser ». Une fois répondue, la ligne garde sa réponse en pastille.
 * Un geste, jamais un sondage ; l'écran relit ensuite le fil (docs/CABLAGE.md C5).
 */
export default function CarteReaction({ item, campaignId, onRepondu }: { item: Offre; campaignId: string | null; onRepondu: () => void }) {
  const t = useTranslations("solo.reaction");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function repondre(reagir: boolean) {
    if (!campaignId) return;
    setBusy(true);
    setErreur(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/solo/reaction`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pnjParticipantId: item.pnjParticipantId, reagir }),
      });
      if (!res.ok) {
        const corps: unknown = await res.json().catch(() => null);
        setErreur(corps && typeof corps === "object" && typeof (corps as { error?: unknown }).error === "string" ? (corps as { error: string }).error : t("erreur"));
        return;
      }
      onRepondu();
    } catch (e) {
      console.error("Réponse à la réaction offerte en échec", e);
      setErreur(t("erreur"));
    } finally {
      setBusy(false);
    }
  }

  const contresort = item.reaction === "contresort";
  // V4-197 (Revitalisation) : rattraper le compagnon qui vient de tomber.
  const rattrapage = item.reaction === "rattrapage";
  // V4-197 (Branches de l'arbre) : attirer l'ennemi qui commence son tour, avant qu'il agisse.
  const branches = item.reaction === "branches";
  const cible = item.cible ?? "";
  const question = contresort
    ? t("contresort", { nom: item.pnjLabel, sort: item.sort ?? t("unSort"), label: item.label })
    : branches
      ? t("branches", { nom: item.pnjLabel, label: item.label })
      : rattrapage
      ? t("rattrapage", { cible, label: item.label })
      : t("represailles", { nom: item.pnjLabel, label: item.label });
  return (
    <section aria-label={t("aria", { nom: item.pnjLabel })} className="flex flex-col gap-1 self-start border-l-2 border-accent py-0.5 pl-2">
      <p className="text-sm text-ink-soft">{question}</p>
      {item.etat === "en_attente" && campaignId ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void repondre(true)}
            disabled={busy}
            className="min-h-11 rounded-md border border-accent px-3 py-0.5 text-xs font-medium text-accent transition-colors hover:bg-panel-raised disabled:opacity-50 sm:min-h-0"
          >
            {contresort ? t("reagirContresort", { label: item.label }) : branches ? t("reagirBranches", { nom: item.pnjLabel }) : rattrapage ? t("reagirRattrapage", { cible }) : t("reagirRepresailles", { nom: item.pnjLabel })}
          </button>
          <button
            type="button"
            onClick={() => void repondre(false)}
            disabled={busy}
            className="min-h-11 rounded-md border border-accent px-3 py-0.5 text-xs font-medium text-accent transition-colors hover:bg-panel-raised disabled:opacity-50 sm:min-h-0"
          >
            {contresort ? t("laisserContresort") : branches ? t("laisserBranches") : rattrapage ? t("laisserRattrapage") : t("laisserRepresailles")}
          </button>
        </div>
      ) : item.etat !== "en_attente" ? (
        <span className="self-start rounded-full border border-edge bg-panel-sunken px-2 py-0.5 text-xs text-ink-soft">{item.etat === "reagi" ? t("reagi") : t("laisse")}</span>
      ) : null}
      {erreur && (
        <span role="alert" className="text-xs text-danger">
          {erreur}
        </span>
      )}
    </section>
  );
}
