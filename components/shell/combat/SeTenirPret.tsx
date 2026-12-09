"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { seTenirPret, type ActionPrete, type DeclencheurPret } from "@/lib/ui/initiativeApi";
import { ACTIONS_PRETES, DECLENCHEURS_PRETS } from "@/lib/ui/pretsTable";

/**
 * V4-67 (esquisse A, choix de l'auteur) — le bouton « Se tenir prêt… » : il
 * ouvre deux listes fermées, quoi (une attaque, un déplacement, un sort) et
 * quand (un ennemi arrive à portée, attaque, lance un sort, sort ou s'enfuit),
 * puis « Préparer » paie l'action du tour et pose la préparation sur la ligne.
 * Dans la rangée des gestes de la joueuse (son PJ) et sur la ligne d'un
 * participant dans le suivi du MJ. Un geste, jamais un sondage.
 */
export default function SeTenirPret({
  campaignId,
  combatId,
  participantId,
  nom,
  taille,
  classeBouton,
  onPrepare,
}: {
  campaignId: string;
  combatId: string;
  participantId: string;
  /** Le nom de qui se prépare (lu par les lecteurs d'écran). */
  nom: string;
  taille: "sm" | "md";
  classeBouton: string;
  onPrepare?: () => void;
}) {
  const t = useTranslations("pret");
  const [ouvert, setOuvert] = useState(false);
  const [action, setAction] = useState<ActionPrete>("attaque");
  const [declencheur, setDeclencheur] = useState<DeclencheurPret>("approche");
  const [busy, setBusy] = useState(false);
  const [statut, setStatut] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function preparer() {
    setBusy(true);
    setErreur(null);
    try {
      const r = await seTenirPret(campaignId, combatId, { participantId, declencheur, action }, t("erreur"));
      setStatut(r.interdit ? t("interdit", { etat: r.interdit }) : t(r.over ? "prepareHorsBudget" : "prepare", { action: t(`action.${action}`), declencheur: t(`declencheur.${declencheur}`) }));
      setOuvert(false);
      onPrepare?.();
    } catch (e) {
      console.error("Se tenir prêt en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreur"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" disabled={busy} aria-expanded={ouvert} aria-label={t("boutonPour", { nom })} onClick={() => setOuvert((v) => !v)} className={classeBouton}>
        {t("bouton")}
      </button>
      {ouvert && (
        <span role="group" aria-label={t("formulaire", { nom })} className="flex flex-wrap items-center gap-2">
          <Dropdown value={action} size={taille} onChange={(v) => setAction(v as ActionPrete)} aria-label={t("quoi")} options={ACTIONS_PRETES.map((a) => ({ value: a, label: t(`action.${a}`) }))} />
          <Dropdown
            value={declencheur}
            size={taille}
            onChange={(v) => setDeclencheur(v as DeclencheurPret)}
            aria-label={t("quand")}
            options={DECLENCHEURS_PRETS.map((d) => ({ value: d, label: t(`declencheur.${d}`) }))}
          />
          <button type="button" disabled={busy} onClick={() => void preparer()} className={classeBouton}>
            {t("preparer")}
          </button>
        </span>
      )}
      {statut && (
        <span role="status" className="text-xs text-ink-soft">
          {statut}
        </span>
      )}
      {erreur && (
        <span role="alert" className="text-xs text-danger">
          {erreur}
        </span>
      )}
    </>
  );
}
