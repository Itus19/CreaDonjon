"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import PoigneeVerticale from "@/components/shared/PoigneeVerticale";
import { usePositionPoignee } from "@/components/shared/usePositionPoignee";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import { participantsARepondre, type DemandeDuBandeau } from "@/lib/ui/demandesDeReponse";
import type { SecondTourDansLOrdre } from "@/src/core/rules/roublard";
import { entreesDuJournal, avecSecondsToursCompacts, lignesCompactes, zonesEtEffets, type CorrectionLocale, type EntreeJournal } from "@/lib/ui/ecranBataille";
import { lireObstacles, memesObstacles, peindreCase, type OutilDePeinture } from "@/lib/ui/obstaclesPlan";
import type { Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import { jetonsDepuisLignes, type MouvementRecu, type Point } from "@/lib/ui/planCombat";
import JournalDuCombat from "./JournalDuCombat";
import OrdreDuTourCompact from "./OrdreDuTourCompact";
import PlanCombat from "./PlanCombat";
import ZoneAOnglets, { type OngletBataille } from "./ZoneAOnglets";
import { useFilDuCombat } from "./useFilDuCombat";
import { useZonesDurables } from "./useZonesDurables";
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

  // V4-161 : la peinture des obstacles. `brouillon` n'existe qu'en peinture ; quitter sans « Terminé » le jette, le plan redevient celui du serveur.
  const posees = useMemo(() => lireObstacles(combat.obstacles), [combat.obstacles]);
  const [brouillon, setBrouillon] = useState<Obstacle[] | null>(null);
  const [outil, setOutil] = useState<OutilDePeinture>("wall");
  const [peintureOccupee, setPeintureOccupee] = useState(false);
  const [erreurPeinture, setErreurPeinture] = useState<string | null>(null);
  async function terminerPeinture() {
    if (brouillon === null) return;
    if (memesObstacles(brouillon, posees)) {
      setBrouillon(null);
      return;
    }
    setPeintureOccupee(true);
    setErreurPeinture(null);
    try {
      await onEnregistrerObstacles(brouillon);
      setBrouillon(null);
    } catch (e) {
      console.error("Enregistrement des obstacles en échec", e);
      setErreurPeinture(e instanceof Error ? e.message : t("obstaclesErreur"));
    } finally {
      setPeintureOccupee(false);
    }
  }

  const zones = useZonesDurables(campaignId, combat.id, cle);
  const { items, erreur } = useFilDuCombat(campaignId, (onglet === "journal" || onglet === "fil") && !enPause, cleJournal, t("journal.erreur"));
  const entrees = entreesDuJournal(items, combat.created_at, corrections);
  const effets = zonesEtEffets({ zones, participants, porteursDAura });
  const lignes = avecSecondsToursCompacts(lignesCompactes(participants, actifId), participants, secondsTours, { turnIndex: combat.turn_index, enCours: combat.status === "running" });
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
              obstacles={brouillon ?? posees}
              onObstacles={() => {
                setErreurPeinture(null);
                setBrouillon([...posees]);
              }}
              {...(brouillon !== null
                ? {
                    peinture: {
                      outil,
                      onOutil: setOutil,
                      onPeindre: (c: number, r: number) => setBrouillon((b) => (b === null ? b : peindreCase(b, c, r, outil))),
                      onTermine: () => void terminerPeinture(),
                      onAnnuler: () => {
                        setBrouillon(null);
                        setErreurPeinture(null);
                      },
                      occupe: peintureOccupee,
                      erreur: erreurPeinture,
                    },
                  }
                : {})}
              retirable
              zonesDurables={zones}
              onMur={gesteDeMur(campaignId, combat.id)}
              selectionId={selectionId}
              onSelection={onSelection}
            />
            </div>
            {demandes.length > 0 && (
              <ul className="flex shrink-0 flex-col gap-1 rounded-xl border border-accent bg-accent/10 px-3 py-1.5" aria-label={t("demandes.aria")} data-testid="bandeau-demandes">
                {demandes.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="min-w-0 flex-1 text-sm text-ink">{t(`demandes.${d.genre}`, { nom: d.qui, objet: d.objet })}</span>
                    <button type="button" onClick={() => onRepondre?.(d.id)} className="min-h-9 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover">
                      {t("demandes.repondre")}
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

        <aside className="min-h-0 overflow-hidden rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)]" aria-label={t("creatureSelectionnee")}>
          {volet}
        </aside>
      </div>
    </div>
  );
}
