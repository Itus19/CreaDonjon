"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { posterActionFiche } from "@/lib/ui/ficheDesApi";
import type { Vibration } from "@/src/server/services/paumeVibratoireALaTable";
import RangeeDAction from "./RangeeDAction";

/**
 * V4-172 (esquisse 3A, choix de l'auteur du 12 décembre 2026) — tant qu'une créature vibre des coups de ce
 * moine, une rangée « Paume vibratoire · Bandit » parmi ses actions : « Achever ▸ » (une attaque de l'action
 * Attaque ; le serveur lance la sauvegarde de Constitution) ou « Laisser ». Le résultat s'affiche sous la
 * rangée.
 *
 * Coût (docs/QUOTAS.md) : une lecture (quatre requêtes côté serveur) au dépliage d'un moine de la Paume de
 * niveau 17, relue quand `compte` change ; aucun sondage. V4-166 : la même rangée sert au volet de la joueuse
 * (`ActivationsPanel`), qui n'avait que « Paume vibratoire : achever », sans dire qui vibre.
 */
export default function RangeesPaumeVibratoire({
  entityId,
  campaignId,
  enCours,
  compte,
  apresJet,
}: {
  entityId: string;
  campaignId: string;
  enCours: boolean;
  /** Ce qui bouge quand une frappe vient d'être jouée (le compte du tour chez le MJ, les points de Credo sur la fiche). */
  compte: string;
  apresJet: () => void;
}) {
  const t = useTranslations("initiative");
  const [vibrations, setVibrations] = useState<Vibration[]>([]);
  const [busy, setBusy] = useState(false);
  const [resultat, setResultat] = useState<{ faits: string[]; erreur: boolean } | null>(null);
  const [relecture, setRelecture] = useState(0);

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
  }, [entityId, campaignId, compte, relecture, t]);

  async function finir(v: Vibration, geste: "achever" | "laisser") {
    setBusy(true);
    try {
      const r = await posterActionFiche<{ faits: string[] }>(entityId, "quivering-palm", { geste, campaignId, participantId: v.participantId }, t("erreurActions"));
      setResultat({ faits: r.faits, erreur: false });
      apresJet();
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
        <RangeeDAction
          key={v.effectInstanceId}
          nom={t("paumeVibratoire", { cible: v.label })}
          detail={t("paumeVibratoireDetail")}
          boutons={[
            { libelle: <>{t("achever")} ▸</>, onClick: () => void finir(v, "achever"), inactif: !enCours || busy, raison: enCours ? undefined : t("jetsApresDebut") },
            { libelle: t("laisser"), onClick: () => void finir(v, "laisser"), inactif: busy },
          ]}
        />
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
