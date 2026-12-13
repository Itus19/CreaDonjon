"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import SaisieDeLaTable from "@/components/shell/SaisieDeLaTable";
import type { DeSaisiUi } from "@/lib/ui/deDeLaTable";
import { ErreurDeReponse, estUnRefusDejaRepondu } from "@/lib/ui/demandesDeReponse";
import { repondreOpportuniteTable } from "@/lib/ui/opportuniteTableApi";

/**
 * V4-65 (esquisse A, choix de l'auteur) — l'attaque d'opportunité offerte à
 * la table, sous la ligne de qui peut frapper : dans le suivi d'initiative du
 * MJ (`vue="mj"`), dans l'écran de combat de la joueuse pour son personnage
 * (`vue="joueuse"`). Deux boutons : « Frapper au passage » (le serveur lance
 * l'attaque et ses dégâts, règle 8) ou « Laisser partir ». L'offre ne vaut
 * que le tour du pas ; la réponse la retire, et l'écran se relit par son canal
 * temps réel (aucune lecture ici). Après la frappe, le résultat reste lisible.
 */
export default function OffreOpportunite({
  campaignId,
  combatId,
  reactorId,
  moverId,
  attaquant,
  partant,
  vue,
  onRepondu,
  onDejaRepondu,
  deDeLaTable = false,
}: {
  campaignId: string;
  combatId: string;
  reactorId: string;
  moverId: string;
  attaquant: string;
  partant: string;
  vue: "mj" | "joueuse";
  onRepondu?: () => void;
  /** V4-162 : la première réponse a gagné, l'autre côté a déjà répondu (409). La fenêtre qui porte l'offre affiche le refus et se ferme. */
  onDejaRepondu?: () => void;
  /** V4-162 : ajoute « Dé de la table » (un d20 saisi seul ; le serveur lance les dés de l'arme). */
  deDeLaTable?: boolean;
}) {
  const t = useTranslations("opportunite");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function repondre(frapper: boolean, tableDice?: readonly DeSaisiUi[]) {
    setBusy(true);
    setErreur(null);
    try {
      await repondreOpportuniteTable(campaignId, combatId, { reactorId, moverId, frapper, ...(tableDice ? { tableDice } : {}) }, t("erreur"));
      onRepondu?.();
    } catch (e) {
      if (e instanceof ErreurDeReponse && estUnRefusDejaRepondu(e.statut) && onDejaRepondu) {
        onDejaRepondu();
        return;
      }
      console.error("Réponse à l'attaque d'opportunité en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreur"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="group" aria-label={t("aria", { partant })} className="flex flex-col gap-1.5 rounded-r-lg border-l-2 border-accent bg-panel-raised/60 px-2.5 py-2" data-testid="offre-opportunite">
      {vue === "mj" ? (
        <p className="text-sm text-ink">{t("questionMj", { partant, attaquant })}</p>
      ) : (
        <>
          <p className="text-sm font-semibold text-accent">{t("questionJoueuse", { partant })}</p>
          <p className="text-xs text-ink-muted">{t("detailJoueuse")}</p>
        </>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => void repondre(true)}
          disabled={busy}
          className="min-h-11 rounded-lg bg-accent px-3 py-1 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {t("frapper")}
        </button>
        <button
          type="button"
          onClick={() => void repondre(false)}
          disabled={busy}
          className="min-h-11 rounded-lg border border-edge px-3 py-1 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50"
        >
          {t(vue === "mj" ? "laisser" : "laisserJoueuse")}
        </button>
      </div>
      {deDeLaTable && <SaisieDeLaTable saisie={{ faces: 20, nombre: 1, d20: true }} avantage="normal" desactive={busy} onValider={(des) => void repondre(true, des)} />}
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}
