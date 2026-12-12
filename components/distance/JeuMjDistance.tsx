"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import FilADistance from "./FilADistance";
import SaisieMjDistance from "./SaisieMjDistance";
import { useTableADistanceContexte } from "./TableADistanceContexte";

/**
 * Le jeu à distance, côté MJ (option A avec la saisie centrale de l'option B,
 * choisie le 23 nov.) : en tête, qui attend et qui doit lancer ; le fil ; puis
 * une saisie avec « + » qui ouvre les outils et un sélecteur « Pour : ».
 *
 * V4-165 : la saisie (le « + », « Pour : ») vit dans `SaisieMjDistance`, que la vue « Bataille »
 * reprend en dernière ligne de son onglet « Fil ».
 *
 * Outils de cette première partie : demander un jet, choisir les
 * destinataires (secret), dire de qui on attend la réponse. Les autres
 * (faire parler, montrer, texte préparé) viendront avec leurs tickets.
 */

export default function JeuMjDistance() {
  const t = useTranslations("distance");
  const { view, envoyer } = useTableADistanceContexte();
  const [dernierLu] = useState(view.lastReadSeq);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {view.waiting.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label={t("quiDoitRepondre")}>
          {view.waiting.map((w) => (
            <span
              key={w.userId}
              className={`rounded-full border px-3 py-1 text-xs ${w.reason === "waits_for_gm" ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink-soft"}`}
            >
              {w.reason === "waits_for_gm" ? t("attendLeMj", { nom: w.name }) : w.reason === "must_roll" ? t("doitLancer", { nom: w.name }) : t("doitRepondre", { nom: w.name })}
            </span>
          ))}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <FilADistance
          feed={view.feed}
          requests={view.requests}
          viewerId={view.viewerId}
          estMj
          dernierLuAuChargement={dernierLu}
          onRepondre={async () => null}
          onAnnuler={(id) => envoyer(`demandes/${id}/annuler`, {})}
        />
      </div>

      <SaisieMjDistance />
    </div>
  );
}
