"use client";

import { useTranslations } from "next-intl";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import type { InfosCombatJoueur } from "@/lib/ui/combatJoueur";
import CreaturePilotee from "./CreaturePilotee";
import OffreOpportunite from "./OffreOpportunite";
import OffreReaction from "./OffreReaction";
import SeLibererDeZone from "./SeLibererDeZone";

const CARTE = "rounded-[18px] border border-edge bg-panel p-3 backdrop-blur-[var(--blur)]";
const BOUTON_GESTE = "min-h-11 rounded-full border border-edge px-4 py-1 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

/**
 * V4-65 et V4-109 (esquisse A) — les réponses que le serveur offre à SON
 * personnage, ou à la créature qu'elle pilote : l'attaque d'opportunité et la
 * réaction (Représailles). Posées au-dessus de l'écran, qu'on soit sur le plan
 * ou sur la fiche : une offre ne doit pas se rater. Rien n'est chargé ici : les
 * offres sont dans la vue filtrée déjà lue.
 *
 * Branchement de V4-162 (fenêtres de réaction des deux côtés) : c'est ICI que la
 * fenêtre d'une réaction à jouer viendra se loger, à côté de ces deux offres.
 */
export function OffresDeLaJoueuse({ campaignId, combat, participants, moiId }: { campaignId: string; combat: InfosCombatJoueur; participants: readonly PlayerCombatParticipant[]; moiId: string | null }) {
  const t = useTranslations("combatJoueur.ecran");
  if (combat.status !== "running") return null;
  const opportunites = participants
    .filter((p) => p.id === moiId || p.mine)
    .flatMap((p) => p.opportunites.map((moverId) => ({ p, moverId, partant: participants.find((q) => q.id === moverId)?.label })))
    .flatMap(({ p, moverId, partant }) =>
      partant === undefined ? [] : [<OffreOpportunite key={`${p.id}:${moverId}`} campaignId={campaignId} combatId={combat.id} reactorId={p.id} moverId={moverId} attaquant={p.label} partant={partant} vue="joueuse" />]
    );
  const reactions = participants
    .filter((p) => p.id === moiId)
    .flatMap((p) => (p.reactions ?? []).map((r) => ({ p, r, source: participants.find((q) => q.id === r.sourceId)?.label })))
    .flatMap(({ p, r, source }) =>
      source === undefined ? [] : [<OffreReaction key={`${p.id}:${r.regle}:${r.sourceId}`} campaignId={campaignId} combatId={combat.id} reactorId={p.id} sourceId={r.sourceId} regle={r.regle} reacteur={p.label} source={source} vue="joueuse" />]
    );
  if (opportunites.length + reactions.length === 0) return null;
  return (
    <section aria-label={t("reactionsAria")} className="flex shrink-0 flex-col gap-2">
      {opportunites}
      {reactions}
    </section>
  );
}

/**
 * Ce que l'ancien écran offrait à côté de l'économie d'action et que le volet de
 * combat n'a pas : se libérer d'une zone qui entrave (V4-108), et faire agir
 * une créature qu'elle pilote (V3.1-184). Posés au-dessus de SA fiche, où qu'elle
 * soit (onglet « Combat », colonne de droite, feuille « Ma fiche »).
 */
export function GestesDeLaJoueuse({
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
  const pilotees = participants.filter((p) => p.mine);
  return (
    <div aria-label={t("gestesAria")} className="flex shrink-0 flex-col gap-2 empty:hidden">
      {moi && <SeLibererDeZone campaignId={campaignId} combatId={combat.id} participantId={moi.id} etats={moi.conditions} cle={`${combat.round}:${combat.turnIndex}:${moi.conditions.join(",")}`} classeBouton={BOUTON_GESTE} onFait={onFait} />}
      {pilotees.map((p) => (
        <div key={p.id} className={CARTE}>
          <CreaturePilotee campaignId={campaignId} combatId={combat.id} creature={p} participants={participants} />
        </div>
      ))}
    </div>
  );
}
