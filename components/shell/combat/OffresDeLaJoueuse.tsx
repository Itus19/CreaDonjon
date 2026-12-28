"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import type { InfosCombatJoueur } from "@/lib/ui/combatJoueur";
import { cleDuRefus } from "@/lib/ui/demandesDeReponse";
import CreaturePilotee from "./CreaturePilotee";
import FenetreDeDemande from "./FenetreDeDemande";
import { useSauvegardes } from "../SauvegardesProvider";
import { signalerFeuille } from "@/lib/ui/feuillesOuvertes";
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
 * V4-162 : les offres s'affichent dans la même feuille que `BandeauSauvegarde` (feuille du bas sur
 * téléphone, fenêtre centrée dès la largeur tablette), avec « Dé de la table » ; « Plus tard » la
 * referme sans répondre, la réponse (ou celle du MJ, qui retire l'offre) la fait disparaître. Si le
 * MJ a répondu le premier, la feuille le dit, puis se ferme. Rien d'affiché en permanence.
 */
export function OffresDeLaJoueuse({ campaignId, combat, participants, moiId }: { campaignId: string; combat: InfosCombatJoueur; participants: readonly PlayerCombatParticipant[]; moiId: string | null }) {
  const t = useTranslations("combatJoueur.ecran");
  const tFenetre = useTranslations("fenetreDemande");
  // Les offres refermées par « Plus tard » (leurs clés) ; une offre nouvelle a une autre clé et rouvre la feuille.
  const [fermees, setFermees] = useState<ReadonlySet<string>>(new Set());
  const [refus, setRefus] = useState<string | null>(null);
  // V4-162 (limite comblée) : une fenêtre de jet passe devant ; la feuille des offres attend, montée mais cachée.
  const { fenetres } = useSauvegardes();
  const enCours = combat.status === "running";
  const dejaRepondu = () => setRefus(tFenetre(cleDuRefus("joueuse")));
  const opportunites = participants
    .filter((p) => p.id === moiId || p.mine)
    .flatMap((p) => p.opportunites.map((moverId) => ({ p, moverId, partant: participants.find((q) => q.id === moverId)?.label })))
    .flatMap(({ p, moverId, partant }) =>
      partant === undefined || fermees.has(`opp:${p.id}:${moverId}`) ? [] : [<OffreOpportunite key={`opp:${p.id}:${moverId}`} campaignId={campaignId} combatId={combat.id} reactorId={p.id} moverId={moverId} attaquant={p.label} partant={partant} vue="joueuse" deDeLaTable onDejaRepondu={dejaRepondu} />]
    );
  const reactions = participants
    .filter((p) => p.id === moiId)
    .flatMap((p) => (p.reactions ?? []).map((r) => ({ p, r, source: participants.find((q) => q.id === r.sourceId)?.label })))
    .flatMap(({ p, r, source }) =>
      source === undefined || fermees.has(`rea:${p.id}:${r.regle}:${r.sourceId}`) ? [] : [<OffreReaction key={`rea:${p.id}:${r.regle}:${r.sourceId}`} campaignId={campaignId} combatId={combat.id} reactorId={p.id} sourceId={r.sourceId} regle={r.regle} reacteur={p.label} source={source} vue="joueuse" deDeLaTable onDejaRepondu={dejaRepondu} />]
    );
  const visible = enCours && opportunites.length + reactions.length > 0;
  const cles = [...opportunites, ...reactions].map((o) => String(o.key));
  return <FeuilleDesOffres visible={visible} masquee={fenetres.length > 0}>{visible && (
    <FenetreDeDemande
      variante="feuille"
      titre={tFenetre("titreReactionJoueuse")}
      refus={refus}
      onPlusTard={() => {
        setFermees((avant) => new Set([...avant, ...cles]));
        setRefus(null);
      }}
    >
      <section aria-label={t("reactionsAria")} className="flex flex-col gap-2">
        {opportunites}
        {reactions}
      </section>
    </FenetreDeDemande>
  )}</FeuilleDesOffres>;
}

/** Signale la feuille des offres ouverte (la sauvegarde attend derrière) ; cachée, elle reste montée. */
function FeuilleDesOffres({ visible, masquee, children }: { visible: boolean; masquee: boolean; children: React.ReactNode }) {
  useEffect(() => {
    signalerFeuille("offre", visible);
    return () => signalerFeuille("offre", false);
  }, [visible]);
  if (!visible) return null;
  return <div hidden={masquee}>{children}</div>;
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
