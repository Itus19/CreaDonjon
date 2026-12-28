"use client";

import { useState, type ComponentProps } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import RangeeDAction, { BOUTON_DE_RANGEE, type ResultatDeRangee } from "@/components/shell/initiative/RangeeDAction";
import { seTenirPret, type ActionPrete, type DeclencheurPret } from "@/lib/ui/initiativeApi";
import { ACTIONS_PRETES, DECLENCHEURS_PRETS } from "@/lib/ui/pretsTable";

/**
 * V4-67, sur la rangée commune depuis V4-206 — « Se tenir prêt » : « Préparer ▸ » ouvre deux listes fermées, quoi
 * (une attaque, un déplacement, un sort) et quand (un ennemi arrive à portée, attaque, lance un sort, sort ou
 * s'enfuit), puis « Préparer » paie l'action du tour et pose la préparation sur la ligne. Parmi les actions de base
 * du volet, et dans le suivi du MJ. Un geste, jamais un sondage.
 */
export default function SeTenirPret({
  campaignId,
  combatId,
  participantId,
  onPrepare,
  ...rangee
}: {
  campaignId: string;
  combatId: string;
  participantId: string;
  onPrepare?: () => void;
} & Pick<ComponentProps<typeof RangeeDAction>, "nom" | "texte" | "info" | "appui">) {
  const t = useTranslations("pret");
  const [ouvert, setOuvert] = useState(false);
  const [action, setAction] = useState<ActionPrete>("attaque");
  const [declencheur, setDeclencheur] = useState<DeclencheurPret>("approche");
  const [busy, setBusy] = useState(false);
  const [resultat, setResultat] = useState<ResultatDeRangee | null>(null);

  async function preparer() {
    setBusy(true);
    try {
      const r = await seTenirPret(campaignId, combatId, { participantId, declencheur, action }, t("erreur"));
      const fait = r.interdit ? t("interdit", { etat: r.interdit }) : t(r.over ? "prepareHorsBudget" : "prepare", { action: t(`action.${action}`), declencheur: t(`declencheur.${declencheur}`) });
      setResultat({ faits: [fait], erreur: false });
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
    <RangeeDAction {...rangee} boutons={[{ libelle: <>{t("preparer")} ▸</>, onClick: () => setOuvert((v) => !v), inactif: busy, deplie: ouvert }]} titreDuChoix={t("formulaire")} resultat={resultat}>
      {ouvert && (
        <div className="flex flex-wrap items-center gap-2">
          <Dropdown value={action} size="sm" onChange={(v) => setAction(v as ActionPrete)} aria-label={t("quoi")} options={ACTIONS_PRETES.map((a) => ({ value: a, label: t(`action.${a}`) }))} />
          <Dropdown value={declencheur} size="sm" onChange={(v) => setDeclencheur(v as DeclencheurPret)} aria-label={t("quand")} options={DECLENCHEURS_PRETS.map((d) => ({ value: d, label: t(`declencheur.${d}`) }))} />
          <button type="button" disabled={busy} onClick={() => void preparer()} className={BOUTON_DE_RANGEE}>
            {t("preparer")}
          </button>
        </div>
      )}
    </RangeeDAction>
  );
}
