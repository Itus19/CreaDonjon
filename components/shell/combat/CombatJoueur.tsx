"use client";

import { useCallback, useState } from "react";
import { invitationOuverte, modeCombat, monParticipant } from "@/lib/ui/combatJoueur";
import type { ReperesFiche } from "@/lib/ui/ecranJoueuse";
import InvitationInitiative from "./InvitationInitiative";
import EcranDeCombatJoueuse from "./EcranDeCombatJoueuse";
import { useCombatJoueuse } from "./FournisseurCombatJoueuse";
import { useReperesFiche } from "./useReperesFiche";

/**
 * V3.1-38, refait par V4-163 — l'initiative et le combat côté joueuse, autour
 * de la fiche de Perso.
 * - jets demandés (`rolling`) et initiative vide : l'invitation au premier plan ;
 * - combat en cours (`running`) : l'écran de combat (plan, ordre du tour, volet
 *   de SA fiche) prend la place de la fiche de la page (`children`), qui revient
 *   avec la fin du combat ;
 * - sinon (aucun combat, suspendu, terminé) : la fiche seule.
 * La vue vient de la coquille joueuse (`FournisseurCombatJoueuse`) : arrivée avec
 * le layout (C1), tenue à jour par le seul canal temps réel de la page.
 */
export default function CombatJoueur({
  worldSlug,
  campaignId,
  entityId,
  entityName,
  reperes = null,
  savoirDuChasseur = false,
  perceptionTransferee = false,
  children,
}: {
  worldSlug: string;
  campaignId: string;
  /** La fiche réclamée : elle désigne le participant de la joueuse dans l'ordre du tour. */
  entityId: string;
  entityName: string;
  /** La CA et la vitesse de la fiche, tirées de la fiche que la page calcule déjà (promesse, ADR 0056). */
  reperes?: Promise<ReperesFiche | null> | null;
  /** V4-173 (esquisse 4A) : la fiche porte le Savoir du chasseur. */
  savoirDuChasseur?: boolean;
  /** V4-138 (esquisse 3A) : la fiche porte la Perception transférée ; le bandeau dit par les sens de qui la joueuse perçoit. */
  perceptionTransferee?: boolean;
  children: React.ReactNode;
}) {
  const partage = useCombatJoueuse();
  // Garde la fenêtre ouverte pendant le résultat et le décompte, même si la vue dit déjà « initiative écrite ».
  const [enValidation, setEnValidation] = useState(false);
  const fermer = useCallback(() => setEnValidation(false), []);
  const ouvrir = useCallback(() => setEnValidation(true), []);
  const relire = partage?.relire;
  const reliree = useCallback(() => void relire?.(), [relire]);
  const lesReperes = useReperesFiche(reperes);

  // Hors de la coquille joueuse (jamais en pratique) : la fiche seule.
  const vue = partage?.vue;
  if (!vue || vue.kind !== "ok") return <Largeur>{children}</Largeur>;

  const afficheInvitation = invitationOuverte(vue, entityId) || enValidation;
  const enCombat = modeCombat(vue);

  return (
    <div className="flex flex-col gap-4">
      {afficheInvitation && (
        <Largeur>
          <InvitationInitiative campaignId={campaignId} combatId={vue.combat.id} onValidation={ouvrir} onTermine={fermer} onEnvoyee={reliree} />
        </Largeur>
      )}
      {enCombat ? (
        <EcranDeCombatJoueuse
          worldSlug={worldSlug}
          campaignId={campaignId}
          entityId={entityId}
          entityName={entityName}
          combat={vue.combat}
          participants={vue.participants}
          moi={monParticipant(vue.participants, entityId)}
          reperes={lesReperes}
          onRelire={reliree}
          savoirDuChasseur={savoirDuChasseur}
          perceptionTransferee={perceptionTransferee}
        />
      ) : (
        <Largeur>{children}</Largeur>
      )}
    </div>
  );
}

/** La fiche et l'invitation gardent la largeur de lecture de la page ; l'écran de combat prend toute la place. */
function Largeur({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-5xl">{children}</div>;
}
