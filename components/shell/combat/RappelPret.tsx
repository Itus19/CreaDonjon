"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { declencherPret, type ActionPrete, type DeclencheurPret } from "@/lib/ui/initiativeApi";

/**
 * V4-67 (esquisse A, choix de l'auteur) — le rappel au MJ, sous la ligne de
 * qui se tient prêt, pendant le tour d'un ennemi : ce qu'il tient prêt, et
 * deux boutons. « … frappe » (ou « se déplace », « libère son sort ») joue
 * l'action avec sa réaction contre celui dont c'est le tour (le serveur lance
 * les dés, règle 8) ; « Pas encore » range le rappel pour ce tour, sans rien
 * écrire. Au début du tour de qui la tient, elle tombe d'elle-même.
 */
export default function RappelPret({
  campaignId,
  combatId,
  holderId,
  holder,
  cibleId,
  cible,
  declencheur,
  action,
  onJoue,
  onPasEncore,
}: {
  campaignId: string;
  combatId: string;
  holderId: string;
  holder: string;
  cibleId: string;
  cible: string;
  declencheur: DeclencheurPret;
  action: ActionPrete;
  onJoue?: () => void;
  /** V4-166 : « Pas encore » dit aussi au bandeau de l'écran de bataille de ne plus le proposer ce tour-ci. */
  onPasEncore?: () => void;
}) {
  const t = useTranslations("pret");
  const [busy, setBusy] = useState(false);
  const [range, setRange] = useState(false);
  const [faits, setFaits] = useState<string[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  if (range) return null;

  async function jouer() {
    setBusy(true);
    setErreur(null);
    try {
      const r = await declencherPret(campaignId, combatId, { participantId: holderId, cibleId }, t("erreur"));
      setFaits(r.faits);
      onJoue?.();
    } catch (e) {
      console.error("Déclencher une action préparée en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreur"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="group" aria-label={t("rappelAria", { nom: holder })} className="flex flex-col gap-1.5 rounded-r-lg border-l-2 border-accent bg-panel-raised/60 px-2.5 py-2" data-testid="rappel-pret">
      <p className="text-sm text-ink">{t("rappel", { nom: holder, action: t(`action.${action}`), declencheur: t(`declencheur.${declencheur}`) })}</p>
      {faits ? (
        <p role="status" className="text-xs text-ink-soft">
          {faits.join(" ")}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => void jouer()}
            disabled={busy}
            className="min-h-11 rounded-lg bg-accent px-3 py-1 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            {t(`jouer.${action}`, { nom: holder, cible })}
          </button>
          <button type="button" onClick={() => { setRange(true); onPasEncore?.(); }} disabled={busy} className="min-h-11 rounded-lg border border-edge px-3 py-1 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50">
            {t("pasEncore")}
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
