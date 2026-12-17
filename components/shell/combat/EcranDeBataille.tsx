"use client";

import { useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import PoigneeVerticale from "@/components/shared/PoigneeVerticale";
import { usePositionPoignee } from "@/components/shared/usePositionPoignee";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import { participantsARepondre, type DemandeDuBandeau } from "@/lib/ui/demandesDeReponse";
import type { SecondTourDansLOrdre } from "@/src/core/rules/roublard";
import { entreesDuJournal, avecSecondsToursCompacts, monturesEnRetrait, lignesCompactes, zonesEtEffets, type CorrectionLocale, type EntreeJournal } from "@/lib/ui/ecranBataille";
import type { Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import { usePeintureDesObstacles } from "./usePeintureDesObstacles";
import { jetonsDepuisLignes, type MouvementRecu, type Point } from "@/lib/ui/planCombat";
import JournalDuCombat from "./JournalDuCombat";
import OrdreDuTourCompact from "./OrdreDuTourCompact";
import PlanCombat from "./PlanCombat";
import ZoneAOnglets, { type OngletBataille } from "./ZoneAOnglets";
import { useFilDuCombat } from "./useFilDuCombat";
import { useZonesEtConduites } from "./useZonesDurables";
import { usePiegesDuPlan } from "./usePiegesDuPlan";
import { gesteDeMur } from "@/lib/ui/planCombatApi";

/**
 * V4-158 (maquette du 12 décembre 2026, esquisse C) — l'écran de bataille du
 * MJ, sur grand écran : l'ordre du tour (pleine hauteur), la colonne du centre
 * (le plan, une poignée, la zone à onglets, qui n'a que la largeur du plan),
 * le volet de la créature sélectionnée (pleine hauteur). La barre du haut, les
 * messages et les contenus de « En attente » et du volet viennent du tracker :
 * c'est lui qui tient l'état du combat et ses gestes.
 *
 * V4-165 : avec `rendreLeFil`, le même écran sert le jeu à distance : le journal devient le
 * « Fil » (messages de la table, événements du combat, demandes en carte, saisie).
 *
 * Lectures (docs/QUOTAS.md) : aucune ne démarre toute seule en boucle. Les zones
 * qui durent suivent `cle` (la même que celle du plan d'avant) ; le fil du
 * Journal se lit onglet ouvert, puis à chaque changement de `cle` ; le reste
 * vient du combat que le tracker relit par le temps réel existant.
 */

const BORNES = { min: 0.25, max: 0.8, defaut: 0.62 } as const;
const CLE_STOCKAGE = "creadonjon:poignee:bataille-mj";

export default function EcranDeBataille({
  worldSlug,
  campaignId,
  combat,
  participants,
  porteursDAura,
  secondsTours,
  actifId,
  selectionId,
  onSelection,
  barre,
  messages,
  cle,
  cleJournal,
  onDeplacer,
  onEnregistrerObstacles,
  volet,
  enAttente,
  nombreEnAttente,
  corrections,
  rendreLeFil,
  barrePlan,
  enPause = false,
  demandes = [],
  onRepondre,
}: {
  worldSlug: string;
  campaignId: string;
  combat: CombatRow;
  participants: CombatParticipantRow[];
  porteursDAura: string[];
  /** V4-126 : les seconds tours du round 1 (index dans `participants`). */
  secondsTours: SecondTourDansLOrdre[];
  actifId: string | null;
  selectionId: string | null;
  onSelection: (id: string) => void;
  barre: ReactNode;
  messages: ReactNode;
  /** Le signal de relecture du plan et du journal : le tour, les jetons, un pas fait ici. */
  cle: string;
  /** Le signal du journal : le tour et les relectures du combat (le temps réel existant). */
  cleJournal: string;
  onDeplacer: (id: string, position: Point | null) => Promise<MouvementRecu | null>;
  /** V4-161 : « Terminé » : le tracker écrit toutes les cases d'un bloc, puis relit le combat. Un refus lève. */
  onEnregistrerObstacles: (obstacles: readonly Obstacle[]) => Promise<void>;
  volet: ReactNode;
  enAttente: ReactNode;
  nombreEnAttente: number;
  corrections: CorrectionLocale[];
  /**
   * V4-165 : le jeu à distance. Donné, l'onglet « Journal » devient « Fil » et son contenu vient d'ici : les
   * événements du combat, l'erreur de lecture, et les demandes qui attendent une réponse (`cartes`, le même
   * contenu que « En attente », ou `null`). Une seule liste, aucune lecture de plus.
   */
  rendreLeFil?: (p: { entrees: EntreeJournal[]; erreur: string | null; cartes: ReactNode }) => ReactNode;
  /** V4-165 : l'écran est masqué (la vue « Récit » a la place) : le fil du combat ne se relit pas. */
  enPause?: boolean;
  /** V4-162 : ce qu'on demande à un PJ (réaction, sauvegarde) ; une ligne dans le bandeau doré, une pastille sur son rang. */
  demandes?: readonly DemandeDuBandeau[];
  /** V4-162 : « Répondre à sa place » ouvre la fenêtre de cette demande. */
  onRepondre?: (id: string) => void;
  /** V4-174 : une barre au-dessus du plan (à distance : « Montrer le plan aux joueuses »). */
  barrePlan?: ReactNode;
}) {
  const t = useTranslations("bataille");
  const centre = useRef<HTMLDivElement | null>(null);
  const [fraction, definirFraction] = usePositionPoignee(CLE_STOCKAGE, BORNES.defaut, BORNES.min, BORNES.max);
  const distance = rendreLeFil !== undefined;
  const [onglet, setOnglet] = useState<OngletBataille>(distance ? "fil" : "journal");

  // V4-161 : la peinture des obstacles (partagée avec le plan du petit écran).
  const peindre = usePeintureDesObstacles(combat.obstacles, onEnregistrerObstacles, t("obstaclesErreur"));

  const { zones, conduites } = useZonesEtConduites(campaignId, combat.id, cle);
  // V4-96 (esquisse C) : les pièges posés sur ce plan, l'outil qui peint leurs cases, et le jeton qui entre dessus.
  const pieges = usePiegesDuPlan(campaignId, combat.id, cle, participants);
  const { items, erreur } = useFilDuCombat(campaignId, (onglet === "journal" || onglet === "fil") && !enPause, cleJournal, t("journal.erreur"));
  const entrees = entreesDuJournal(items, combat.created_at, corrections);
  const effets = zonesEtEffets({ zones, participants, porteursDAura });
  // V4-188 : la monture contrôlée sous son cavalier.
  const lignes = monturesEnRetrait(avecSecondsToursCompacts(lignesCompactes(participants, actifId, conduites), participants, secondsTours, { turnIndex: combat.turn_index, enCours: combat.status === "running" }), participants);
  const camps = new Map(participants.map((p) => [p.id, p.is_ally || p.source_kind === "entity"]));

  return (
    <div className="@container flex h-[calc(100dvh-9rem)] min-h-[34rem] flex-col gap-2" data-testid="ecran-bataille" aria-label={t("aria")}>
      {barre}
      {messages}
      <div className="grid min-h-0 flex-1 grid-cols-[17rem_minmax(0,1fr)_23rem] gap-2">
        <aside className="min-h-0 overflow-y-auto rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)]" aria-label={t("ordreDuTour")}>
          <OrdreDuTourCompact lignes={lignes} selectionId={selectionId} campDe={(id) => camps.get(id) ?? false} onSelection={onSelection} aRepondre={participantsARepondre(demandes)} />
        </aside>

        <div ref={centre} className="flex min-h-0 min-w-0 flex-col">
          {barrePlan}
          <section className="flex min-h-0 flex-col gap-2 rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)]" style={{ flex: `${fraction} 1 0` }} data-testid="plan-mj">
            <div className="min-h-0 flex-1 overflow-hidden">
            <PlanCombat
              remplir
              jetons={jetonsDepuisLignes(participants, actifId)}
              lumiere={combat.lighting}
              deplacables={() => true}
              onDeplacer={onDeplacer}
              {...(pieges.peinture ? {} : peindre)}
              obstacles={peindre.obstacles}
              pieges={pieges.pieges}
              onPieges={peindre.peinture ? undefined : pieges.onPieges}
              peintureDePiege={pieges.peinture}
              retirable
              zonesDurables={zones}
              onMur={gesteDeMur(campaignId, combat.id)}
              combatId={combat.id}
              mj
              cleDuTour={`${combat.round}:${combat.turn_index}`}
              selectionId={selectionId}
              onSelection={onSelection}
            />
            </div>
            {pieges.enAttente.length > 0 && (
              <ul className="flex shrink-0 flex-col gap-1 rounded-xl border border-danger/60 bg-danger/10 px-3 py-1.5" aria-label={t("pieges.attente")} data-testid="pieges-en-attente">
                {pieges.enAttente.map((a) => (
                  <li key={`${a.participantId}:${a.trapId}`} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="min-w-0 flex-1 text-sm text-ink">{t("pieges.surLePiege", { qui: a.qui, nom: a.nom })}</span>
                    <button type="button" onClick={() => pieges.declencherEnAttente(a)} className="min-h-9 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover">
                      {t("pieges.declencher")}
                    </button>
                    <button type="button" onClick={() => pieges.ignorerEnAttente(a)} className="min-h-9 rounded-full border border-edge px-3 text-xs text-ink hover:bg-panel-raised">
                      {t("pieges.ignorer")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {pieges.faits.length > 0 && (
              <div className="flex shrink-0 items-start gap-2 rounded-xl border border-danger/60 bg-danger/10 px-3 py-1.5" role="status" data-testid="faits-pieges">
                <ul className="min-w-0 flex-1 text-sm text-ink">
                  {pieges.faits.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
                <button type="button" onClick={pieges.effacerFaits} className="min-h-9 shrink-0 rounded-full border border-edge px-3 text-xs text-ink hover:bg-panel-raised">
                  {t("pieges.lu")}
                </button>
              </div>
            )}
            {demandes.length > 0 && (
              <ul className="flex shrink-0 flex-col gap-1 rounded-xl border border-accent bg-accent/10 px-3 py-1.5" aria-label={t("demandes.aria")} data-testid="bandeau-demandes">
                {demandes.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="min-w-0 flex-1 text-sm text-ink">{t(`demandes.${d.genre}`, { nom: d.qui, objet: d.objet })}</span>
                    <button type="button" onClick={() => onRepondre?.(d.id)} className="min-h-9 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover">
                      {t(d.genre === "pret" ? "demandes.decider" : "demandes.repondre")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <PoigneeVerticale conteneur={centre} fraction={fraction} min={BORNES.min} max={BORNES.max} onChange={definirFraction} etiquette={t("poignee")} />
          <div className="min-h-0" style={{ flex: `${1 - fraction} 1 0` }}>
            <ZoneAOnglets
              onglet={onglet}
              onChangerOnglet={setOnglet}
              journal={rendreLeFil ? rendreLeFil({ entrees, erreur, cartes: nombreEnAttente > 0 ? enAttente : null }) : <JournalDuCombat entrees={entrees} erreur={erreur} />}
              distance={distance}
              effets={effets}
              enAttente={enAttente}
              nombreEnAttente={nombreEnAttente}
              worldSlug={worldSlug}
            />
          </div>
        </div>

        {/* V4-166 : le volet défile en entier ; borné à la colonne, la fiche d'un PJ écrasait ses onglets (Actions, Sac…). */}
        <aside className="min-h-0 overflow-y-auto rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)]" aria-label={t("creatureSelectionnee")}>
          {volet}
        </aside>
      </div>
    </div>
  );
}
