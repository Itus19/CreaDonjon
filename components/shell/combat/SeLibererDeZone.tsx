"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { lireLiberations, seLiberer, type LiberationOfferte } from "@/lib/ui/planCombatApi";

/**
 * V4-108 (esquisse A, choix de l'auteur) — « Se libérer de la Toile (DD 15) »
 * parmi les actions du tour : chez la joueuse (son PJ) et sur la ligne d'un
 * participant dans le suivi du MJ. Les libérations se lisent seulement quand
 * la créature porte un état, et à nouveau quand ses états ou le tour changent
 * (`cle`) : jamais en boucle (docs/QUOTAS.md). Le serveur paie l'action et
 * lance le dé ; la phrase du journal s'affiche à côté.
 */
export default function SeLibererDeZone({
  campaignId,
  combatId,
  participantId,
  etats,
  cle,
  classeBouton,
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
  onFait?: () => void;
}) {
  const t = useTranslations("combatJoueur");
  const [offertes, setOffertes] = useState<LiberationOfferte[]>([]);
  const [busy, setBusy] = useState(false);
  const [statut, setStatut] = useState<string | null>(null);
  const porteUnEtat = etats.length > 0;

  useEffect(() => {
    if (!porteUnEtat) return;
    let vivant = true;
    void lireLiberations(campaignId, combatId).then((l) => {
      if (vivant) setOffertes(l.filter((x) => x.participantId === participantId));
    });
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, participantId, porteUnEtat, cle]);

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

  if (!porteUnEtat || (offertes.length === 0 && statut === null)) return null;
  return (
    <>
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
