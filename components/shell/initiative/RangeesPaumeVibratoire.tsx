"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { posterActionFiche } from "@/lib/ui/ficheDesApi";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { Vibration } from "@/src/server/services/paumeVibratoireALaTable";

const BOUTON = "rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink";

/**
 * V4-172 (esquisse 3A, choix de l'auteur du 12 décembre 2026) — tant qu'une créature vibre des coups de ce
 * moine, une rangée « Paume vibratoire · Bandit » parmi ses actions : « Achever ▸ » (une attaque de l'action
 * Attaque ; le serveur lance la sauvegarde de Constitution) ou « Laisser ». Le résultat s'affiche sous la
 * rangée.
 *
 * Coût (docs/QUOTAS.md) : une lecture (quatre requêtes côté serveur) au dépliage d'un moine de la Paume de
 * niveau 17, relue quand son compte du tour change ; aucun sondage.
 */
export default function RangeesPaumeVibratoire({
  entityId,
  contexte,
}: {
  entityId: string;
  contexte: { acteur: CombatParticipantRow; campaignId: string; enCours: boolean; apresJet: () => void };
}) {
  const t = useTranslations("initiative");
  const [vibrations, setVibrations] = useState<Vibration[]>([]);
  const [busy, setBusy] = useState(false);
  const [resultat, setResultat] = useState<{ faits: string[]; erreur: boolean } | null>(null);
  const [relecture, setRelecture] = useState(0);
  const { campaignId } = contexte;
  // Relu quand le compte du tour du moine change (une frappe vient d'être jouée), jamais à chaque rafraîchissement.
  const compteDuTour = JSON.stringify(contexte.acteur.turn_usage ?? null);

  useEffect(() => {
    let vivant = true;
    posterActionFiche<{ vibrations: Vibration[] }>(entityId, "quivering-palm", { geste: "lire", campaignId }, t("erreurActions"))
      .then((r) => vivant && setVibrations(r.vibrations))
      .catch((e: unknown) => {
        console.warn("Paume vibratoire non lue (pas de droit sur la fiche ?)", e);
        if (vivant) setVibrations([]);
      });
    return () => {
      vivant = false;
    };
  }, [entityId, campaignId, compteDuTour, relecture, t]);

  async function finir(v: Vibration, geste: "achever" | "laisser") {
    setBusy(true);
    try {
      const r = await posterActionFiche<{ faits: string[] }>(entityId, "quivering-palm", { geste, campaignId, participantId: v.participantId }, t("erreurActions"));
      setResultat({ faits: r.faits, erreur: false });
      contexte.apresJet();
    } catch (e) {
      console.error("Paume vibratoire en échec", e);
      setResultat({ faits: [e instanceof Error ? e.message : t("erreurActions")], erreur: true });
    } finally {
      setBusy(false);
      setRelecture((n) => n + 1);
    }
  }

  if (vibrations.length === 0 && !resultat) return null;
  return (
    <>
      {vibrations.map((v) => (
        <li key={v.effectInstanceId} className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5">
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="truncate text-sm font-semibold text-ink">{t("paumeVibratoire", { cible: v.label })}</b>
            <small className="truncate text-xs text-ink-muted">{t("paumeVibratoireDetail")}</small>
          </span>
          <button type="button" disabled={!contexte.enCours || busy} title={contexte.enCours ? undefined : t("jetsApresDebut")} onClick={() => void finir(v, "achever")} className={BOUTON}>
            {t("achever")} ▸
          </button>
          <button type="button" disabled={busy} onClick={() => void finir(v, "laisser")} className={BOUTON}>
            {t("laisser")}
          </button>
        </li>
      ))}
      {resultat && (
        <li className={`px-2.5 text-xs ${resultat.erreur ? "text-danger" : "text-ink-muted"}`}>
          {resultat.faits.map((f, i) => (
            <p key={i}>{f}</p>
          ))}
        </li>
      )}
    </>
  );
}
