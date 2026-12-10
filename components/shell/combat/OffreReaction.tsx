"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { repondreReactionTable } from "@/lib/ui/reactionTableApi";

/**
 * V4-109 (esquisse A, choix de l'auteur) — une réaction à un événement offerte
 * à la table (Représailles : un monstre vient de toucher le personnage au
 * contact), sous la ligne de qui peut réagir : dans le suivi d'initiative du
 * MJ (`vue="mj"`), dans l'écran de combat de la joueuse (`vue="joueuse"`).
 * Deux boutons : « Frapper … » (le serveur lance l'attaque et ses dégâts,
 * règle 8) ou « Pas cette fois ». L'offre ne vaut que le tour du coup ; la
 * réponse la retire, et l'écran se relit par son canal habituel.
 */
export default function OffreReaction({
  campaignId,
  combatId,
  reactorId,
  sourceId,
  regle,
  reacteur,
  source,
  vue,
  onRepondu,
}: {
  campaignId: string;
  combatId: string;
  reactorId: string;
  sourceId: string;
  regle: string;
  reacteur: string;
  source: string;
  vue: "mj" | "joueuse";
  onRepondu?: () => void;
}) {
  const t = useTranslations("reactionTable");
  // V4-109 : Contresort d'un monstre sur le sort suspendu d'un personnage (MJ seul), ou Représailles.
  const contresort = regle === "counterspell";
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function repondre(reagir: boolean) {
    setBusy(true);
    setErreur(null);
    try {
      await repondreReactionTable(campaignId, combatId, { reactorId, sourceId, regle, reagir }, t("erreur"));
      onRepondu?.();
    } catch (e) {
      console.error("Réponse à la réaction en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreur"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="group" aria-label={t("aria", { source })} className="flex flex-col gap-1.5 rounded-r-lg border-l-2 border-accent bg-panel-raised/60 px-2.5 py-2" data-testid="offre-reaction">
      {vue === "joueuse" && contresort ? (
        // V4-127 : à la table, le MJ tranche le Contresort ; la joueuse voit l'offre et le lui dit.
        <>
          <p className="text-sm font-semibold text-accent">{t("questionJoueuseContresort", { source })}</p>
          <p className="text-xs text-ink-muted">{t("detailJoueuseContresort")}</p>
        </>
      ) : vue === "mj" ? (
        <p className="text-sm text-ink">{t(contresort ? "questionContresort" : "questionMj", { source, reacteur })}</p>
      ) : (
        <>
          <p className="text-sm font-semibold text-accent">{t("questionJoueuse", { source })}</p>
          <p className="text-xs text-ink-muted">{t("detailJoueuse")}</p>
        </>
      )}
      {!(vue === "joueuse" && contresort) && (
        <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => void repondre(true)}
          disabled={busy}
          className="min-h-11 rounded-lg bg-accent px-3 py-1 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {contresort ? t("contrer") : t("frapper", { source })}
        </button>
        <button
          type="button"
          onClick={() => void repondre(false)}
          disabled={busy}
          className="min-h-11 rounded-lg border border-edge px-3 py-1 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50"
        >
          {t("laisser")}
        </button>
        </div>
      )}
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}
