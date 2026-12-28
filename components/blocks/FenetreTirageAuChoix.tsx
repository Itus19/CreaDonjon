"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import FenetreDeDemande from "@/components/shell/combat/FenetreDeDemande";
import { activerRegle } from "@/lib/ui/activationApi";
import type { RuntimeState } from "@/src/core/schemas/runtimeState";

const GARDER = "min-h-11 rounded-full border border-accent px-4 py-1 text-sm text-accent transition-colors hover:bg-panel-raised disabled:opacity-50";

/**
 * V4-197 (Chaos maîtrisé, esquisse A) — un double tirage de table en attente : la forme « demande » de la grammaire,
 * deux réponses (« Garder »). Sur la fiche du personnage, chez la personne qui joue (feuille) comme chez le MJ (modale) :
 * le premier qui garde l'emporte, l'autre lit « déjà gardé ». Rien n'est lu ici : l'attente vient de l'état de jeu de la
 * fiche (`table_choice`) ; le serveur vérifie que le dé gardé est l'un des deux qu'il a lancés (règle 8).
 */
export default function FenetreTirageAuChoix({
  entityId,
  campaignId,
  choix,
  estMj,
  onGarde,
}: {
  entityId: string;
  campaignId: string;
  choix: NonNullable<RuntimeState["table_choice"]>;
  estMj: boolean;
  onGarde: () => void;
}) {
  const t = useTranslations("fiche.tirageAuChoix");
  const [occupe, setOccupe] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const cle = `${choix.rule_key}:${choix.activation_id}:${choix.tirages.map((x) => x.valeur).join("-")}`;
  const [ecartee, setEcartee] = useState<string | null>(null);
  if (ecartee === cle) return null;

  async function garder(valeur: number) {
    setOccupe(true);
    try {
      await activerRegle(entityId, { campaignId, ruleKey: choix.rule_key, activationId: choix.activation_id, variantId: null, targetParticipantIds: [], tirageGarde: valeur }, t("erreur"));
      onGarde();
    } catch (e) {
      // Le refus le plus courant : l'autre côté a déjà gardé l'un des deux.
      console.error("Tirage gardé en échec", e);
      setRefus(t("dejaGarde"));
    } finally {
      setOccupe(false);
    }
  }

  return (
    <FenetreDeDemande
      variante={estMj ? "modale" : "feuille"}
      titre={t("titre", { table: choix.label })}
      note={t("note")}
      onPlusTard={() => (refus ? onGarde() : setEcartee(cle))}
    >
      {refus && (
        <p role="alert" className="text-xs text-danger">
          {refus}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {choix.tirages.map((tirage, i) => (
          <li key={`${i}:${tirage.valeur}`} className="flex items-center justify-between gap-3 border-b border-edge/60 pb-2 text-sm text-ink">
            <span>
              <span className="tabular-nums text-accent">{tirage.valeur}</span> · {tirage.entree ?? t("rien")}
            </span>
            <button type="button" className={GARDER} disabled={occupe} onClick={() => void garder(tirage.valeur)}>
              {t("garder")}
            </button>
          </li>
        ))}
      </ul>
    </FenetreDeDemande>
  );
}
