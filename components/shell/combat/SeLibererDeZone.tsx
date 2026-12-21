"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { enflammer, eteindre, lireSecours, ramasser, retendre, secouer, seLiberer, type ExtinctionOfferte, type IncendieOffert, type LiberationOfferte, type RamassageOffert, type RetensionOfferte, type ReveilOffert } from "@/lib/ui/planCombatApi";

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
 * la créature (`sonTour`), une fois par tour. De même (esquisse A choisie
 * pour s'éteindre, reprise ici), « Retendre » un piège refermé à portée de main.
 *
 * V4-193 (esquisse A, choix de l'auteur) : « Libérer Brann de la Frappe piégeuse (DD 14) », un bouton par allié
 * pris à 1,50 m ; le test est celui de la créature qui agit, les états tombent de l'allié.
 *
 * V4-195 (même forme, la rangée d'action) : « Secouer Brann », un bouton par allié à 1,50 m endormi (Souffle de
 * sommeil) ou hébété (Motif hypnotique), lu dans la même réponse ; l'action se paie, l'effet tombe.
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
  const [pieges, setPieges] = useState<RetensionOfferte[]>([]);
  const [objets, setObjets] = useState<RamassageOffert[]>([]);
  const [reveils, setReveils] = useState<ReveilOffert[]>([]);
  const [incendies, setIncendies] = useState<IncendieOffert[]>([]);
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
      setPieges(l.retensions.filter((x) => x.participantId === participantId));
      setObjets(l.ramassages.filter((x) => x.participantId === participantId));
      setReveils(l.reveils.filter((x) => x.participantId === participantId));
      setIncendies(l.incendies.filter((x) => x.participantId === participantId));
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

  async function mettreLeFeu(i: IncendieOffert) {
    setBusy(true);
    setStatut(null);
    try {
      const fait = await enflammer(campaignId, combatId, { participantId, zoneId: i.zoneId }, t("erreurEnflammer"));
      setStatut(fait.over ? `${fait.phrase} ${t("horsBudget")}` : fait.phrase);
      if (fait.enflamme) setIncendies((p) => p.filter((x) => x.zoneId !== i.zoneId));
      onFait?.();
    } catch (e) {
      setStatut(e instanceof Error ? e.message : t("erreurEnflammer"));
    } finally {
      setBusy(false);
    }
  }

  async function reveiller(r: ReveilOffert) {
    setBusy(true);
    setStatut(null);
    try {
      const fait = await secouer(campaignId, combatId, { participantId, allieId: r.allieId }, t("erreurSecouer"));
      setStatut(fait.over ? `${fait.phrase} ${t("horsBudget")}` : fait.phrase);
      if (fait.reveille) setReveils((p) => p.filter((x) => x.allieId !== r.allieId));
      onFait?.();
    } catch (e) {
      setStatut(e instanceof Error ? e.message : t("erreurSecouer"));
    } finally {
      setBusy(false);
    }
  }

  async function reArmer(r: RetensionOfferte) {
    setBusy(true);
    setStatut(null);
    try {
      const fait = await retendre(campaignId, combatId, { participantId, zoneId: r.zoneId }, t("erreurRetendre"));
      setStatut(fait.over ? `${fait.phrase} ${t("horsBudget")}` : fait.phrase);
      if (fait.retendu) setPieges((p) => p.filter((x) => x.zoneId !== r.zoneId));
      onFait?.();
    } catch (e) {
      setStatut(e instanceof Error ? e.message : t("erreurRetendre"));
    } finally {
      setBusy(false);
    }
  }

  async function prendre(o: RamassageOffert) {
    setBusy(true);
    setStatut(null);
    try {
      const fait = await ramasser(campaignId, combatId, { participantId, zoneId: o.zoneId }, t("erreurRamasser"));
      setStatut(fait.over ? `${fait.phrase} ${t("horsBudget")}` : fait.phrase);
      if (fait.ramasse) {
        setObjets((p) => p.filter((x) => x.zoneId !== o.zoneId));
        setPieges((p) => p.filter((x) => x.zoneId !== o.zoneId));
      }
      onFait?.();
    } catch (e) {
      setStatut(e instanceof Error ? e.message : t("erreurRamasser"));
    } finally {
      setBusy(false);
    }
  }

  if (!aLire || (offertes.length === 0 && feux.length === 0 && pieges.length === 0 && objets.length === 0 && reveils.length === 0 && incendies.length === 0 && statut === null)) return null;
  return (
    <>
      {pieges.map((r) => (
        <button key={r.zoneId} type="button" disabled={busy} onClick={() => void reArmer(r)} className={classeBouton}>
          {t("retendre", { piege: r.label })}
        </button>
      ))}
      {objets.map((o) => (
        <button key={`ramasser-${o.zoneId}`} type="button" disabled={busy} onClick={() => void prendre(o)} className={classeBouton}>
          {t("ramasser", { objet: o.label })}
        </button>
      ))}
      {feux.length > 0 && (
        <button type="button" disabled={busy} onClick={() => void sEteindre()} className={classeBouton}>
          {t("eteindre")}
        </button>
      )}
      {offertes.map((l) => (
        <button key={l.zoneId} type="button" disabled={busy} onClick={() => void tenter(l)} className={classeBouton}>
          {l.allie ? t("libererAllie", { allie: l.allie, zone: l.zone ?? l.label, dd: l.dc }) : t("seLiberer", { zone: l.label, dd: l.dc })}
        </button>
      ))}
      {reveils.map((r) => (
        <button key={`secouer-${r.allieId}`} type="button" disabled={busy} onClick={() => void reveiller(r)} className={classeBouton}>
          {t("secouer", { allie: r.allie })}
        </button>
      ))}
      {incendies.map((i) => (
        <button key={`feu-${i.zoneId}`} type="button" disabled={busy} onClick={() => void mettreLeFeu(i)} className={classeBouton}>
          {t("enflammer", { toile: i.toile })}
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
