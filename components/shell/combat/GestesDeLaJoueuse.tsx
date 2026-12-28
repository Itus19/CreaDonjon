"use client";

import { useTranslations } from "next-intl";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import type { InfosCombatJoueur } from "@/lib/ui/combatJoueur";
import CreaturePilotee from "./CreaturePilotee";
import SeLibererDeZone from "./SeLibererDeZone";

const CARTE = "rounded-[18px] border border-edge bg-panel p-3 backdrop-blur-[var(--blur)]";
const BOUTON_GESTE = "min-h-11 rounded-full border border-edge px-4 py-1 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

/**
 * Ce que l'ancien écran offrait à côté de l'économie d'action et que le volet de
 * combat n'a pas : se libérer d'une zone qui entrave (V4-108), et faire agir
 * une créature qu'elle pilote (V3.1-184). Posés au-dessus de SA fiche, où qu'elle
 * soit (onglet « Combat », colonne de droite, feuille « Ma fiche »).
 */
export default function GestesDeLaJoueuse({
  campaignId,
  combat,
  participants,
  moi,
  onFait,
}: {
  campaignId: string;
  combat: InfosCombatJoueur;
  participants: PlayerCombatParticipant[];
  moi: PlayerCombatParticipant | null;
  onFait: () => void;
}) {
  const t = useTranslations("combatJoueur.ecran");
  if (combat.status !== "running") return null;
  // V4-166 : un objet posé (des chausse-trappes) n'a rien à jouer ; l'Arme spirituelle frappe par son sort.
  const pilotees = participants.filter((p) => p.mine && !p.spellObject);
  return (
    <div aria-label={t("gestesAria")} className="flex shrink-0 flex-col gap-2 empty:hidden">
      {moi && <SeLibererDeZone campaignId={campaignId} combatId={combat.id} participantId={moi.id} etats={moi.conditions} cle={`${combat.round}:${combat.turnIndex}:${moi.conditions.join(",")}`} classeBouton={BOUTON_GESTE} sonTour={moi.isCurrent} onFait={onFait} />}
      {pilotees.map((p) => (
        <div key={p.id} className={CARTE}>
          <CreaturePilotee
            campaignId={campaignId}
            combatId={combat.id}
            creature={p}
            participants={participants}
            // V4-170 : à son tour, si la table le permet, la joueuse finit le tour de la créature qu'elle pilote.
            {...(p.isCurrent && combat.finDeTour?.permis ? { finDeTour: { round: combat.round, turnIndex: combat.turnIndex, demandee: combat.finDeTour.demandee } } : {})}
          />
        </div>
      ))}
    </div>
  );
}
