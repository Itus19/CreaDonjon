"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import FilADistance from "./FilADistance";
import SaisieJoueuseDistance from "./SaisieJoueuseDistance";
import { useTableADistanceContexte } from "./TableADistanceContexte";

/**
 * Le jeu à distance, côté joueur (variante 2, choisie le 23 nov.) : le fil au
 * centre, et une saisie qui reste libre — la demande de jet vit en carte
 * dans le fil, jamais dans la barre. Une puce dit ce qu'on attend de toi.
 * « Pour : MJ seul » envoie un mot que seul le MJ lit (RLS, `visible_to = '{}'`).
 */
export default function JeuJoueurDistance() {
  const t = useTranslations("distance");
  const { view, envoyer } = useTableADistanceContexte();
  const [dernierLu] = useState(view.lastReadSeq);
  const moi = view.waiting.find((w) => w.userId === view.viewerId);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {moi && moi.reason !== "waits_for_gm" && (
        <p className="self-start rounded-full border border-accent bg-accent/10 px-3 py-1 text-xs text-accent">
          {moi.reason === "must_roll" ? t("onAttendTonJet") : t("onAttendTaReponse")}
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <FilADistance
          feed={view.feed}
          requests={view.requests}
          viewerId={view.viewerId}
          estMj={false}
          dernierLuAuChargement={dernierLu}
          onRepondre={(id, corps) => envoyer(`demandes/${id}/reponse`, corps)}
          onAnnuler={async () => null}
        />
      </div>
      <SaisieJoueuseDistance />
    </div>
  );
}
