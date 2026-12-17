"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { QuestionVigilantSolo, ReponseVigilantSolo } from "@/lib/solo/types";
import { repondreVigilantSolo } from "@/lib/ui/vigilantApi";

/**
 * V4-191 (esquisse 1, version retenue le 17 décembre) — la question de Vigilant
 * en solo, posée juste après le jet d'Initiative : échanger son rang avec un
 * allié présent (quel que soit son rang), ou le garder. Un allié Neutralisé est
 * grisé. Le serveur échange et joue les plus rapides (règle 8 : aucun calcul
 * ici) ; la carte ne fait qu'envoyer le choix. Un appel par clic, aucune lecture.
 */
export default function QuestionVigilant({
  campaignId,
  question,
  onRepondu,
}: {
  campaignId: string;
  question: QuestionVigilantSolo;
  /** Le choix est fait : le parent ferme la carte, montre les faits et pose la demande chaînée. */
  onRepondu: (reponse: ReponseVigilantSolo) => void;
}) {
  const t = useTranslations("solo.vigilant");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function repondre(allieId: string | null) {
    if (busy) return;
    setBusy(true);
    setErreur(null);
    try {
      onRepondu(await repondreVigilantSolo(campaignId, allieId, t("echec")));
    } catch (e) {
      console.error("Réponse à la question de Vigilant en échec", e);
      setErreur(e instanceof Error ? e.message : t("echec"));
      setBusy(false);
    }
  }

  return (
    <div role="group" aria-label={t("titre")} className="flex max-w-[85%] flex-col gap-1.5 rounded-lg border border-accent bg-panel-raised px-3 py-2" data-testid="question-vigilant">
      <p className="text-sm font-semibold text-accent">{t("titre")}</p>
      <ul className="flex flex-col gap-1">
        {question.partenaires.map((p) => (
          <li key={p.id} className={`flex items-center justify-between gap-2 rounded-lg border border-edge px-2 py-1 text-sm text-ink ${p.neutralise ? "opacity-50" : ""}`}>
            <span>
              {p.label} · {p.initiative}
              {p.neutralise && ` · ${t("neutralise")}`}
            </span>
            {!p.neutralise && (
              <button
                type="button"
                onClick={() => void repondre(p.id)}
                disabled={busy}
                aria-label={t("echangerAvec", { nom: p.label, rang: p.initiative })}
                className="min-h-11 rounded-full border border-accent px-3 py-1 text-xs text-accent transition-colors hover:bg-panel disabled:opacity-50"
              >
                {t("echanger")}
              </button>
            )}
          </li>
        ))}
      </ul>
      <div>
        <button type="button" onClick={() => void repondre(null)} disabled={busy} className="min-h-11 rounded-full border border-edge px-4 py-1 text-sm text-ink transition-colors hover:bg-panel disabled:opacity-50">
          {question.monInitiative === null ? t("garderSans") : t("garder", { rang: question.monInitiative })}
        </button>
      </div>
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}
