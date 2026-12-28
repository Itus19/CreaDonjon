"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import CarteDeDemande from "@/components/shared/demande/CarteDeDemande";
import { demandeDePlace, demandeDuFil, type OffreDuFil as Offre } from "@/lib/ui/demande";
import { envoiDeLaPlace, envoiDuFil, lireSuiteDuCoup, type EnvoiDuFil, type SuiteDuCoup } from "@/lib/ui/reponsesDuFil";

/**
 * V4-204 — ce que le jeu offre au personnage pendant le tour des PNJ, sur la carte commune : l'attaque d'opportunité
 * (V4-65), la réaction à un événement (V4-109, V4-197) et l'action tenue prête (V4-67). Le tour des PNJ attend.
 * Écrire une autre phrase vaut un refus ; une fois répondue, la carte garde sa réponse en pastille.
 *
 * V4-197 (Vengeur implacable) : un coup qui arrête le PNJ rend les places du demi-déplacement, et la même carte les
 * propose. Un appel par clic, aucune lecture : l'écran relit ensuite le fil (docs/CABLAGE.md C5).
 */
export default function OffreDuFil({ item, campaignId, onRepondu }: { item: Offre; campaignId: string | null; onRepondu: () => void }) {
  const t = useTranslations("demande");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [suite, setSuite] = useState<SuiteDuCoup | null>(null);

  async function envoyer({ route, corps }: EnvoiDuFil) {
    setOccupe(true);
    setErreur(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/solo/${route}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
      const lu: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message = lu && typeof lu === "object" ? (lu as { error?: unknown }).error : null;
        setErreur(typeof message === "string" ? message : t("erreurs.reponse"));
        return;
      }
      const places = suite === null && route === "opportunite" ? lireSuiteDuCoup(lu) : null;
      setSuite(places);
      if (!places) onRepondu();
    } catch (e) {
      console.error("Réponse à une offre du fil en échec", e);
      setErreur(t("erreurs.reponse"));
    } finally {
      setOccupe(false);
    }
  }

  const offre = demandeDuFil(item, t);
  const placeAChoisir = offre.repondue === null && suite !== null;
  const demande = placeAChoisir ? demandeDePlace({ id: item.id, ...suite }, t) : offre;
  return (
    <CarteDeDemande
      key={demande.id}
      forme="fil"
      // Sans campagne à qui répondre, la question se lit seulement.
      demande={campaignId ? demande : { ...demande, reponses: [], renoncer: null }}
      occupe={occupe}
      erreur={erreur}
      onRepondre={({ cle }) => void envoyer(placeAChoisir ? envoiDeLaPlace(item, cle) : envoiDuFil(item, cle))}
    />
  );
}
