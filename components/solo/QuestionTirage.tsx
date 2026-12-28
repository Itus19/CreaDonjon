"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ReponseTirageSolo } from "@/lib/solo/types";
import type { RuntimeState } from "@/src/core/schemas/runtimeState";
import { garderLeTirageSoloApi } from "@/lib/ui/vigilantApi";

/**
 * V4-197 (Chaos maîtrisé, esquisse solo A) — la demande dans le fil : deux tirages d'une table, l'un à garder. Le tour
 * des PNJ attend la réponse ; écrire une autre phrase garde le premier (le serveur le fait). Les dés viennent de l'état
 * de jeu de la fiche (règle 8 : aucun dé ici) ; un appel par clic, aucune lecture.
 */
export default function QuestionTirage({
  campaignId,
  choix,
  onRepondu,
}: {
  campaignId: string;
  choix: NonNullable<RuntimeState["table_choice"]>;
  onRepondu: (reponse: ReponseTirageSolo) => void;
}) {
  const t = useTranslations("solo.tirageAuChoix");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function garder(valeur: number) {
    if (busy) return;
    setBusy(true);
    setErreur(null);
    try {
      onRepondu(await garderLeTirageSoloApi(campaignId, valeur, t("echec")));
    } catch (e) {
      console.error("Tirage gardé en échec", e);
      setErreur(e instanceof Error ? e.message : t("echec"));
      setBusy(false);
    }
  }

  return (
    <div role="group" aria-label={t("titre", { table: choix.label })} className="flex max-w-[85%] flex-col gap-1.5 rounded-lg border border-accent bg-panel-raised px-3 py-2" data-testid="question-tirage">
      <p className="text-sm font-semibold text-accent">{t("titre", { table: choix.label })}</p>
      <ul className="flex flex-col gap-1">
        {choix.tirages.map((tirage, i) => (
          <li key={`${i}:${tirage.valeur}`} className="flex items-center justify-between gap-2 rounded-lg border border-edge px-2 py-1 text-sm text-ink">
            <span>
              <span className="tabular-nums text-accent">{tirage.valeur}</span> · {tirage.entree ?? t("rien")}
            </span>
            <button
              type="button"
              onClick={() => void garder(tirage.valeur)}
              disabled={busy}
              className="min-h-11 rounded-full border border-accent px-3 py-1 text-xs text-accent transition-colors hover:bg-panel disabled:opacity-50"
            >
              {t("garder")}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-muted">{t("note")}</p>
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}
