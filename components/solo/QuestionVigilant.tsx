"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import CarteDeDemande from "@/components/shared/demande/CarteDeDemande";
import type { QuestionVigilantSolo, ReponseVigilantSolo } from "@/lib/solo/types";
import { demandeDeVigilantSolo, REPONSE } from "@/lib/ui/demande";
import { repondreVigilantSolo } from "@/lib/ui/vigilantApi";

/**
 * V4-191, sur la carte commune depuis V4-204 — la question de Vigilant en solo, juste après le jet d'Initiative :
 * échanger son rang avec un allié présent, ou le garder. Un allié Neutralisé est grisé. Le serveur échange et joue
 * les plus rapides (règle 8). Un appel par clic, aucune lecture.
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
  const t = useTranslations("demande");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function repondre(allieId: string | null) {
    setOccupe(true);
    setErreur(null);
    try {
      onRepondu(await repondreVigilantSolo(campaignId, allieId, t("erreurs.vigilant")));
    } catch (e) {
      console.error("Réponse à la question de Vigilant en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreurs.vigilant"));
      setOccupe(false);
    }
  }

  return <CarteDeDemande forme="fil" demande={demandeDeVigilantSolo(question, t)} occupe={occupe} erreur={erreur} onRepondre={({ cle }) => void repondre(cle === REPONSE.passer ? null : cle)} />;
}
