"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { eteindre, lireSecours, seLiberer, type ExtinctionOfferte, type LiberationOfferte } from "@/lib/ui/planCombatApi";

/**
 * V4-108 (esquisse A, choix de l'auteur) — « Se libérer de la Toile (DD 15) »
 * parmi les actions du tour : chez la joueuse (son PJ) et sur la ligne d'un
 * participant dans le suivi du MJ. Les libérations se lisent seulement quand
 * la créature porte un état, et à nouveau quand ses états ou le tour changent
 * (`cle`) : jamais en boucle (docs/QUOTAS.md). Le serveur paie l'action et
 * lance le dé ; la phrase du journal s'affiche à côté.
 *
 * V4-132 (esquisse A, choix de l'auteur) : à côté, « Éteindre les flammes »
 * pour une créature en feu (feu grégeois), lu dans la même réponse. « En feu »
 * n'est pas un état de la ligne : la lecture se fait aussi pendant le tour de
 * la créature (`sonTour`), une fois par tour.
 */
export default function SeLibererDeZone({
  campaignId,
  combatId,
  participantId,
  etats,
  cle,
  classeBouton,
  sonTour = false,
  onFait,
}: {
  campaignId: string;
  combatId: string;
  participantId: string;
  /** Les états de la créature : sans état, rien à lire ni à offrir. */
  etats: readonly string[];
  /** Ce qui fait relire (le tour, les états). */
  cle: string;
  classeBouton: string;
  /** V4-132 : c'est le tour de la créature (s'éteindre se lit alors même sans état). */
  sonTour?: boolean;
  onFait?: () => void;
}) {
  const t = useTranslations("combatJoueur");
  const [offertes, setOffertes] = useState<LiberationOfferte[]>([]);
  const [feux, setFeux] = useState<ExtinctionOfferte[]>([]);
  const [busy, setBusy] = useState(false);
  const [statut, setStatut] = useState<string | null>(null);
  const porteUnEtat = etats.length > 0;
  const aLire = porteUnEtat || sonTour;

  useEffect(() => {
    if (!aLire) return;
    let vivant = true;
    void lireSecours(campaignId, combatId).then((l) => {
      if (!vivant) return;
      setOffertes(l.liberations.filter((x) => x.participantId === participantId));
      setFeux(l.extinctions.filter((x) => x.participantId === participantId));
    });
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, participantId, aLire, cle]);

  async function sEteindre() {
    setBusy(true);
    setStatut(null);
    try {
      const r = await eteindre(campaignId, combatId, participantId, t("erreurEteindre"));
      setStatut(r.over ? `${r.phrase} ${t("horsBudget")}` : r.phrase);
      if (r.eteint) setFeux([]);
      onFait?.();
    } catch (e) {
      setStatut(e instanceof Error ? e.message : t("erreurEteindre"));
    } finally {
      setBusy(false);
    }
  }

  async function tenter(l: LiberationOfferte) {
    setBusy(true);
    setStatut(null);
    try {
      const r = await seLiberer(campaignId, combatId, { participantId, zoneId: l.zoneId }, t("erreurSeLiberer"));
      setStatut(r.over ? `${r.phrase} ${t("horsBudget")}` : r.phrase);
      if (r.reussi) setOffertes((o) => o.filter((x) => x.zoneId !== l.zoneId));
      onFait?.();
    } catch (e) {
      setStatut(e instanceof Error ? e.message : t("erreurSeLiberer"));
    } finally {
      setBusy(false);
    }
  }

  if (!aLire || (offertes.length === 0 && feux.length === 0 && statut === null)) return null;
  return (
    <>
      {feux.length > 0 && (
        <button type="button" disabled={busy} onClick={() => void sEteindre()} className={classeBouton}>
          {t("eteindre")}
        </button>
      )}
      {offertes.map((l) => (
        <button key={l.zoneId} type="button" disabled={busy} onClick={() => void tenter(l)} className={classeBouton}>
          {t("seLiberer", { zone: l.label, dd: l.dc })}
        </button>
      ))}
      {statut && (
        <span role="status" className="text-xs text-ink-soft">
          {statut}
        </span>
      )}
    </>
  );
}
