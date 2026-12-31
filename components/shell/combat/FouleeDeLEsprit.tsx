"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { lireCombatEnCoursJoueur } from "@/lib/ui/ficheDesApi";
import { jouerFouleeFeerique, type ReponseFouleeFeerique } from "@/lib/ui/initiativeApi";
import { jetonsDepuisVue, type JetonPlan } from "@/lib/ui/planCombat";

const FenetreDeplacement = dynamic(() => import("@/components/shell/combat/FenetreDeplacement"));

const PASTILLE = "min-h-11 rounded-full border border-edge px-3 py-1 text-xs text-ink-muted transition-colors hover:border-edge-strong disabled:opacity-50";

/**
 * V4-197 (Convocation de fée) — la Foulée féerique de l'esprit que la joueuse pilote, en rangée d'action
 * (grammaire §2.2) sous ses attaques : la pastille prend l'action Bonus et ouvre la fenêtre de téléportation
 * (« Choisir sur le plan », la pose de V4-147). Rieuse, une pastille « Charmer » par adversaire ; espiègle, une
 * pastille « Ténèbres » : le serveur lance la sauvegarde et pose l'effet. Furibonde : rien à choisir, l'avantage
 * est posé avec la Foulée. Lecture : les jetons du plan, seulement au toucher de « Choisir sur le plan ».
 */
export default function FouleeDeLEsprit({ campaignId, combatId, creature, participants, nom }: { campaignId: string; combatId: string; creature: PlayerCombatParticipant; participants: PlayerCombatParticipant[]; nom: string }) {
  const t = useTranslations("combatJoueur");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [prise, setPrise] = useState<ReponseFouleeFeerique | null>(null);
  const [fenetre, setFenetre] = useState(false);
  const [humeurJouee, setHumeurJouee] = useState<string | null>(null);

  async function appeler(corps: { etape: "foulee" | "humeur"; cibleId?: string }) {
    setEnvoi(true);
    setErreur(null);
    try {
      const r = await jouerFouleeFeerique(campaignId, combatId, { participantId: creature.id, ...corps }, t("fouleeErreur"));
      if (corps.etape === "foulee") {
        setPrise(r);
        setHumeurJouee(null);
        if (r.annonce) setFenetre(true);
      } else setHumeurJouee(r.fait);
    } catch (e) {
      console.error("Foulée féerique de la créature pilotée en échec", e);
      setErreur(e instanceof Error ? e.message : t("fouleeErreur"));
    } finally {
      setEnvoi(false);
    }
  }

  async function chargerJetons(): Promise<JetonPlan[] | null> {
    const combat = await lireCombatEnCoursJoueur(campaignId);
    return combat ? jetonsDepuisVue(combat.participants) : null;
  }

  const adversaires = participants.filter((p) => p.side === "enemy" && !p.conditions.includes("charmed"));
  const aChoisir = prise && humeurJouee === null && (prise.humeur === "rieuse" || prise.humeur === "espiegle");

  return (
    <div className="flex flex-col gap-1" data-testid="foulee-feerique">
      <div className="flex flex-wrap gap-1" role="group" aria-label={t("fouleeGroupe")}>
        <button type="button" onClick={() => void appeler({ etape: "foulee" })} disabled={envoi} className={PASTILLE}>
          {t("fouleePrendre", { nom })}
        </button>
        {aChoisir && prise.humeur === "rieuse" &&
          adversaires.map((a) => (
            <button key={a.id} type="button" onClick={() => void appeler({ etape: "humeur", cibleId: a.id })} disabled={envoi} className={PASTILLE}>
              {t("fouleeCharmer", { nom: a.label })}
            </button>
          ))}
        {aChoisir && prise.humeur === "espiegle" && (
          <button type="button" onClick={() => void appeler({ etape: "humeur" })} disabled={envoi} className={PASTILLE}>
            {t("fouleeTenebres")}
          </button>
        )}
      </div>
      {prise && <p className="text-xs text-ink-muted">{prise.fait}</p>}
      {humeurJouee && <p className="text-xs text-ink-muted">{humeurJouee}</p>}
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
      {fenetre && prise?.annonce && (
        <FenetreDeplacement annonces={[prise.annonce]} campaignId={campaignId} combatId={combatId} entiteId={prise.maitreEntityId} chargerJetons={chargerJetons} onFermer={() => setFenetre(false)} />
      )}
    </div>
  );
}
