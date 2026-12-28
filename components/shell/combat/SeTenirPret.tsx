"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { seTenirPret, type ActionPrete, type DeclencheurPret } from "@/lib/ui/initiativeApi";
import RangeeDAction, { BOUTON_DE_VALIDATION, type FicheDeRangee } from "@/components/shell/initiative/RangeeDAction";
import { ACTIONS_PRETES, DECLENCHEURS_PRETS } from "@/lib/ui/pretsTable";

/**
 * V4-67 (esquisse A, choix de l'auteur) — la rangée « Se tenir prêt » : elle
 * déplie deux listes fermées, quoi (une attaque, un déplacement, un sort) et
 * quand (un ennemi arrive à portée, attaque, lance un sort, sort ou s'enfuit),
 * puis « Préparer » paie l'action du tour et pose la préparation sur la ligne.
 * Parmi les actions de base du volet et sous la ligne d'un participant dans
 * le suivi du MJ, sur la rangée d'action commune (V4-206). Un geste, jamais un sondage.
 */
export default function SeTenirPret({
  campaignId,
  combatId,
  participantId,
  nom,
  detail,
  fiche,
  onPrepare,
}: {
  campaignId: string;
  combatId: string;
  participantId: string;
  /** Le nom de qui se prépare (lu par les lecteurs d'écran). */
  nom: string;
  /** La phrase de la règle, parmi les actions de base du volet. */
  detail?: string;
  fiche?: FicheDeRangee;
  onPrepare?: () => void;
}) {
  const t = useTranslations("pret");
  const [ouvert, setOuvert] = useState(false);
  const [action, setAction] = useState<ActionPrete>("attaque");
  const [declencheur, setDeclencheur] = useState<DeclencheurPret>("approche");
  const [busy, setBusy] = useState(false);
  const [resultat, setResultat] = useState<{ faits: string[]; erreur: boolean } | null>(null);

  async function preparer() {
    setBusy(true);
    setResultat(null);
    try {
      const r = await seTenirPret(campaignId, combatId, { participantId, declencheur, action }, t("erreur"));
      setResultat({ faits: [r.interdit ? t("interdit", { etat: r.interdit }) : t(r.over ? "prepareHorsBudget" : "prepare", { action: t(`action.${action}`), declencheur: t(`declencheur.${declencheur}`) })], erreur: r.interdit !== null });
      setOuvert(false);
      onPrepare?.();
    } catch (e) {
      console.error("Se tenir prêt en échec", e);
      setResultat({ faits: [e instanceof Error ? e.message : t("erreur")], erreur: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <RangeeDAction
      nom={t("nom")}
      {...(detail ? { detail, detailEntier: true } : {})}
      {...(fiche ? { fiche } : {})}
      boutons={[{ libelle: <>{t("preparer")} ▸</>, onClick: () => setOuvert((v) => !v), inactif: busy, deplie: ouvert, aria: t("boutonPour", { nom }) }]}
      titreDuChoix={t("formulaire", { nom })}
      resultat={resultat}
    >
      {ouvert && (
        <div className="flex flex-wrap items-center gap-2">
          <Dropdown value={action} size="sm" onChange={(v) => setAction(v as ActionPrete)} aria-label={t("quoi")} options={ACTIONS_PRETES.map((a) => ({ value: a, label: t(`action.${a}`) }))} />
          <Dropdown
            value={declencheur}
            size="sm"
            onChange={(v) => setDeclencheur(v as DeclencheurPret)}
            aria-label={t("quand")}
            options={DECLENCHEURS_PRETS.map((d) => ({ value: d, label: t(`declencheur.${d}`) }))}
          />
          <button type="button" disabled={busy} onClick={() => void preparer()} className={BOUTON_DE_VALIDATION}>
            {t("preparer")}
          </button>
        </div>
      )}
    </RangeeDAction>
  );
}
