"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import FeuilleDuBas from "@/components/shared/FeuilleDuBas";
import PoigneeVerticale from "@/components/shared/PoigneeVerticale";
import { usePositionPoignee } from "@/components/shared/usePositionPoignee";
import { useWorldRuleEntries } from "@/components/blocks/useWorldRuleEntries";
import { useMatchMedia } from "@/components/shell/useMatchMedia";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { avecSecondsToursCompacts, entreesDuJournal, estGrandEcran, LARGEUR_GRAND_ECRAN_PX, type EntreeJournal } from "@/lib/ui/ecranBataille";
import { secondsToursDeLaVue } from "@/lib/ui/secondTour";
import type { RemoteFeedMessage } from "@/src/core/remote/feed";
import { dernierMessage } from "@/lib/ui/filMele";
import { useNonLusDuFil } from "@/components/distance/useNonLusDuFil";
import {
  BORNES_JOUEUSE_REPOS,
  BORNES_JOUEUSE_TABLETTE,
  BORNES_JOUEUSE_TOUR,
  CLES_POIGNEE_JOUEUSE,
  etatsDuRuleset,
  jetonsDeplacables,
  lignesCompactesJoueuse,
  ongletValide,
  ongletsDeLaZone,
  zonesEtEffetsJoueuse,
  type OngletBataille,
  type ReperesFiche,
  reactionDepenseeDeMaLigne,
} from "@/lib/ui/ecranJoueuse";
import type { InfosCombatJoueur } from "@/lib/ui/combatJoueur";
import { cleBlessure } from "@/lib/ui/combatJoueur";
import { jetonsDepuisVue, type Point } from "@/lib/ui/planCombat";
import { deplacerJeton, gesteDeMur } from "@/lib/ui/planCombatApi";
import { demanderFinDeTour } from "@/lib/ui/finDeTourApi";
import { apresLePas, cleDuTour, maniereDuPas } from "@/lib/ui/allureDuTour";
import JournalDuCombat from "./JournalDuCombat";
import OrdreDuTourBande from "./OrdreDuTourBande";
import OrdreDuTourCompact from "./OrdreDuTourCompact";
import { GestesDeLaJoueuse, OffresDeLaJoueuse } from "./OffresDeLaJoueuse";
import FenetreDeChute from "./FenetreDeChute";
import { chuteALaTable } from "@/src/core/rules/enVol";
import PlanCombat from "./PlanCombat";
import { aurasNommees } from "@/lib/ui/ecranBataille";
import { usePlanReplie } from "@/components/shared/usePlanReplie";
import ResumeDeMonPerso from "./ResumeDeMonPerso";
import VoletDeCombat from "./VoletDeCombat";
import ZoneAOnglets from "./ZoneAOnglets";
import { useFilDuCombat } from "./useFilDuCombat";
import { useLargeurElement } from "./useLargeurElement";
import { useZonesDurables } from "./useZonesDurables";
import { lireObstacles } from "@/lib/ui/obstaclesPlan";
import { cleDeLaLigne } from "@/lib/ui/voletDeCombat";
import { selleDuVolet } from "@/lib/ui/selleDuVolet";
import { useSavoirDuChasseur } from "./useSavoirDuChasseur";
import { useLienDePerception } from "./useLienDePerception";
import { texteBandeauPerception } from "@/lib/ui/pacteDeLaChaine";

/**
 * V4-163 (maquette du 12 décembre 2026, esquisse C) — l'écran de combat des
 * joueuses, bâti avec les pièces de l'écran de bataille du MJ (V4-158) : le plan,
 * la poignée, la zone à onglets, l'ordre du tour compact, le volet de combat.
 *
 * - Téléphone, à son tour : l'ordre du tour en bande, le plan, la poignée, puis
 *   la zone à onglets « Combat » (le volet de SA fiche), « Zones », « Règles ».
 * - Téléphone, hors de son tour : le plan en grand, une ligne (bouclier, anneau
 *   de PV, « Ma fiche »), puis « Ce qui vient de se passer » ; « Ma fiche » ouvre
 *   le volet dans une feuille du bas.
 * - Tablette en paysage et ordinateur : les trois colonnes de l'écran du MJ, sans
 *   ce qui lui est réservé ; le volet est toujours sa fiche. En portrait : le
 *   téléphone.
 *
 * Lectures (docs/QUOTAS.md), aucune en boucle : les zones qui durent se relisent
 * quand `cleZones` change (le tour, les jetons, un pas fait ici) ; l'historique
 * (`/fil`) se lit onglet ouvert, puis à chaque signal du combat (`updatedAt`) ;
 * le volet charge sa fiche à son montage (à son tour, ou à l'ouverture de « Ma
 * fiche ») ; le reste vient de la vue que le temps réel tient à jour.
 */

const PANNEAU = "rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)]";
/** Quand le serveur ne dit pas le début du combat : tout le fil visible. */
const DEPUIS_TOUJOURS = "1970-01-01T00:00:00.000Z";

export default function EcranDeCombatJoueuse({
  worldSlug,
  campaignId,
  entityId,
  entityName,
  combat,
  participants,
  moi,
  reperes,
  onRelire,
  aDistance,
  savoirDuChasseur = false,
  perceptionTransferee = false,
}: {
  worldSlug: string;
  campaignId: string;
  /** La fiche réclamée : celle du volet. */
  entityId: string;
  entityName: string;
  combat: InfosCombatJoueur;
  participants: PlayerCombatParticipant[];
  moi: PlayerCombatParticipant | null;
  reperes: ReperesFiche | null;
  /** Relire la vue du combat après un geste (le budget et les états viennent du serveur). */
  onRelire: () => void;
  /**
   * V4-165 : le jeu à distance. Le journal devient le « Fil » : `feed` (les messages de la table, déjà lus par
   * l'écran) sert la ligne « dernier message » et le compte de non-lus ; `rendreLeFil` dessine l'onglet (messages,
   * événements du combat, saisie). Sur téléphone, « Combat » (sa fiche) est un onglet à tout moment, pas
   * seulement à son tour.
   */
  aDistance?: { feed: readonly RemoteFeedMessage[]; rendreLeFil: (p: { entrees: EntreeJournal[]; erreur: string | null }) => ReactNode };
  /** V4-173 (esquisse 4A) : la fiche porte le Savoir du chasseur ; la ligne d'une proie marquée dit ce qu'on en sait. */
  savoirDuChasseur?: boolean;
  /** V4-138 (esquisse 3A) : la fiche porte la Perception transférée ; un bandeau dit le lien en cours. */
  perceptionTransferee?: boolean;
}) {
  const t = useTranslations("combatJoueur.ecran");
  const tb = useTranslations("bataille");
  const tj = useTranslations("combatJoueur");
  const tv = useTranslations("voletCombat");
  const regles = useWorldRuleEntries(worldSlug);
  const moiId = moi?.id ?? null;
  // Même cache partagé que la barre de règles et le préchargement de la fiche : aucune lecture de plus au montage de la page.
  const etatsDisponibles = useMemo(() => etatsDuRuleset(regles), [regles]);
  const centre = useRef<HTMLDivElement | null>(null);

  // Trois colonnes : écran large EN PAYSAGE et conteneur assez large ; sinon la disposition du téléphone.
  const ecranLarge = useMatchMedia(`(min-width: ${LARGEUR_GRAND_ECRAN_PX}px) and (orientation: landscape)`);
  const [largeur, mesurer] = useLargeurElement();
  const colonnes = estGrandEcran(ecranLarge, largeur);
  const monTour = moi?.isCurrent === true;
  const distance = aDistance !== undefined;
  /** Téléphone : le volet de sa fiche est un onglet (à son tour, ou toujours à distance). */
  const voletEnOnglet = !colonnes && (monTour || distance);

  const [pas, setPas] = useState(0);
  const [vitesseApprise, setVitesseApprise] = useState<number | null>(null);
  const [selectionId, setSelectionId] = useState<string | null>(null);
  const [onglet, setOnglet] = useState<OngletBataille>("combat");
  const [ficheOuverte, setFicheOuverte] = useState(false);

  const bornes = colonnes ? BORNES_JOUEUSE_TABLETTE : voletEnOnglet ? BORNES_JOUEUSE_TOUR : BORNES_JOUEUSE_REPOS;
  const cle = colonnes ? CLES_POIGNEE_JOUEUSE.tablette : voletEnOnglet ? CLES_POIGNEE_JOUEUSE.tour : CLES_POIGNEE_JOUEUSE.repos;
  const [fraction, definirFraction] = usePositionPoignee(cle, bornes.defaut, bornes.min, bornes.max);
  // V4-174 : le MJ peut ne pas montrer le plan (à distance) ; chaque joueuse peut aussi le replier chez elle, choix retenu sur l'appareil.
  const planMontre = combat.planVisible !== false;
  const [replie, definirReplie] = usePlanReplie(`creadonjon:plan-replie:${campaignId}`);
  const planAffiche = planMontre && !replie;

  const cleZones = `${combat.round}:${combat.turnIndex}:${participants.length}:${pas}:${combat.updatedAt}`;
  const zones = useZonesDurables(campaignId, combat.id, cleZones);
  const ongletActif = ongletValide(onglet, ongletsDeLaZone({ mode: "joueuse", avecCombat: voletEnOnglet, distance }));
  const { items, erreur } = useFilDuCombat(campaignId, ongletActif === "journal" || ongletActif === "fil", `${combat.round}:${combat.turnIndex}:${combat.updatedAt}`, t("historiqueErreur"));
  const entrees = entreesDuJournal(items, combat.createdAt ?? DEPUIS_TOUJOURS, []);
  const nonLus = useNonLusDuFil(aDistance?.feed ?? [], ongletActif === "fil");
  // V4-173 (esquisse 4A) : le Savoir du chasseur, lu seulement pour une fiche qui porte l'aptitude.
  const savoir = useSavoirDuChasseur(campaignId, savoirDuChasseur && combat.status === "running", combat.updatedAt);
  const effets = zonesEtEffetsJoueuse({ zones, participants, auras: combat.auras ?? [], savoir });
  // V4-138 (esquisse 3A) : le lien de la Perception transférée, relu quand le round ou le tour change.
  const lienDePerception = useLienDePerception(entityId, campaignId, perceptionTransferee && combat.status === "running", combat.round, combat.turnIndex);
  const bandeauPerception = texteBandeauPerception(lienDePerception, (label) => tj("perceptionTransferee", { label }));
  const lignes = avecSecondsToursCompacts(
    lignesCompactesJoueuse(participants, moiId, (w) => {
      const c = cleBlessure(w);
      return c ? tj(c) : "";
    }),
    participants,
    secondsToursDeLaVue(participants),
    { turnIndex: combat.turnIndex, enCours: combat.status === "running" }
  ).map((l) => (savoir[l.id] ? { ...l, savoir: savoir[l.id] } : l));

  /** V3.1-170 : elle ne déplace que SON jeton ; la route le revérifie (`set_own_position`). */
  /** V4-170 : la demande part ; « Fin demandée… » s'affiche aussitôt, sans attendre la relecture de la vue. */
  const [finEnvoyee, setFinEnvoyee] = useState<string | null>(null);
  const [erreurFin, setErreurFin] = useState<string | null>(null);
  async function finirMonTour(participantId: string) {
    const cle = cleDuTour(combat);
    setFinEnvoyee(cle);
    setErreurFin(null);
    try {
      await demanderFinDeTour(campaignId, combat.id, { participantId, round: combat.round, turnIndex: combat.turnIndex }, tv("finDemandeeErreur"));
    } catch (e) {
      console.error("Fin de tour non demandée", e);
      setFinEnvoyee(null);
      setErreurFin(e instanceof Error ? e.message : tv("finDemandeeErreur"));
    }
  }

  const deplacer = moiId
    ? async (id: string, position: Point | null) => {
        // V4-182 : l'allure ou le saut choisis dans la capsule du tour partent avec le pas.
        const cle = cleDuTour(combat);
        const r = await deplacerJeton(campaignId, combat.id, id, position, tj("planErreurDeplacement"), maniereDuPas(id, cle));
        apresLePas(id, cle);
        setPas((n) => n + 1);
        if (id === moiId && r.movement) setVitesseApprise(r.movement.speed);
        return r.movement;
      }
    : undefined;

  const plan = (
    <PlanCombat
      remplir
      jetons={jetonsDepuisVue(participants)}
      lumiere={combat.lighting}
      obstacles={lireObstacles(combat.obstacles)}
      deplacables={jetonsDeplacables(participants, moiId)}
      onDeplacer={deplacer}
      moiId={moiId}
      opaquesParDessus
      zonesDurables={zones}
      onMur={gesteDeMur(campaignId, combat.id)}
      combatId={combat.id}
      selectionId={selectionId}
      onSelection={setSelectionId}
      cleDuTour={cleDuTour(combat)}
      auras={aurasNommees(combat.auras ?? [], participants)}
    />
  );

  /** V4-174 (esquisse B1) : « Plan ▾ » replie, « Plan ▴ » rouvre ; absent quand le MJ ne montre pas le plan. */
  const basculePlan = planMontre ? (
    <button
      type="button"
      onClick={() => definirReplie(!replie)}
      aria-expanded={!replie}
      aria-label={replie ? t("planAfficher") : t("planReplier")}
      data-testid="bascule-plan"
      className="mx-auto my-1 flex min-h-8 shrink-0 items-center gap-1 rounded-full border border-edge bg-panel px-3 text-xs text-ink-soft transition-colors hover:bg-panel-raised"
    >
      {t("planLibelle")} <span aria-hidden>{replie ? "▴" : "▾"}</span>
    </button>
  ) : null;
  const volet: ReactNode = moi ? (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <GestesDeLaJoueuse campaignId={campaignId} combat={combat} participants={participants} moi={moi} onFait={onRelire} />
      {erreurFin && (
        <p role="alert" className="text-xs text-danger">
          {erreurFin}
        </p>
      )}
      <div className="min-h-0 flex-1">
        <VoletDeCombat
          worldSlug={worldSlug}
          campaignId={campaignId}
          cible={{ kind: "pj", entityId, entityName, ligne: cleDeLaLigne({ pv: moi.hp?.current ?? null, pvTemporaires: moi.hp?.temp ?? 0, etats: moi.conditions }) }}
          estMj={false}
          etatsDisponibles={etatsDisponibles}
          tour={{
            combatId: combat.id,
            participantId: moi.id,
            combat: { round: combat.round, turnIndex: combat.turnIndex },
            rang: moi.order,
            budget: moi.budget,
            vitesseMetres: vitesseApprise ?? reperes?.vitesseMetres ?? 0,
            reactionDepensee: reactionDepenseeDeMaLigne(moi, combat),
            // V4-170 (ADR 0177) : à son tour, si la table le permet ; l'écran du MJ fait passer le tour.
            ...(monTour && combat.status === "running" && combat.finDeTour?.permis
              ? { onFinir: () => void finirMonTour(moi.id), finDeLaJoueuse: { demandee: combat.finDeTour?.demandee === true || finEnvoyee === cleDuTour(combat) } }
              : {}),
          }}
          allies={participants.filter((p) => p.side === "ally" && p.id !== moi.id && !p.spellObject).map((p) => ({ id: p.id, label: p.label }))}
          apresGeste={onRelire}
          selle={combat.status === "running" ? selleDuVolet(participants.map((p) => ({ id: p.id, label: p.label, conditions: p.conditions, hpCurrent: p.hp?.current ?? null, objetDeSort: p.spellObject === true })), moi.id) : null}
        />
      </div>
    </div>
  ) : null;

  const journal = aDistance ? aDistance.rendreLeFil({ entrees, erreur }) : <JournalDuCombat entrees={entrees} erreur={erreur} />;
  const dernier = aDistance && !colonnes && ongletActif !== "fil" ? dernierMessage(aDistance.feed) : null;
  /** Le dernier mot des autres, sous le plan : un toucher ouvre le fil. */
  const ligneDernierMessage = dernier ? (
    <button
      type="button"
      onClick={() => setOnglet("fil")}
      aria-label={t("dernierMessageOuvrir")}
      className="flex min-h-9 w-full shrink-0 items-baseline gap-2 truncate rounded-xl border border-edge bg-panel px-3 py-1 text-left text-xs text-ink-soft transition-colors hover:bg-panel-raised"
    >
      <b className="shrink-0 text-ink">{dernier.auteur}</b>
      <span className="min-w-0 flex-1 truncate">{dernier.texte}</span>
    </button>
  ) : null;
  // V4-182 (esquisse A) : son PJ tombe du ciel : la même fenêtre que chez le MJ (dés de l'app ou vrais dés).
  const chuteDuPj = participants.flatMap((p) => {
    const c = p.id === moiId ? chuteALaTable(p.conditions) : null;
    return c ? [{ id: p.id, label: p.label, ...c }] : [];
  });
  const offres = (
    <>
      <OffresDeLaJoueuse campaignId={campaignId} combat={combat} participants={participants} moiId={moiId} />
      {combat.status === "running" && chuteDuPj.length > 0 && <FenetreDeChute campaignId={campaignId} combatId={combat.id} chutes={chuteDuPj} onResolue={onRelire} vue="joueuse" />}
    </>
  );

  const poignee = (
    <PoigneeVerticale conteneur={centre} fraction={fraction} min={bornes.min} max={bornes.max} onChange={definirFraction} etiquette={tb("poignee")} />
  );
  /** Le plan, sa poignée et le bouton de repli : rien du tout quand il est caché ou replié. */
  const hautDeLEcran = planAffiche ? (
    <>
      {/* V4-166 : le plan tient dans son panneau (il en débordait sous le bouton « Plan ▾ » sur téléphone). */}
      <section className={`flex min-h-0 flex-col ${PANNEAU}`} style={{ flex: `${fraction} 1 0` }} data-testid="plan-joueuse">
        <div className="min-h-0 flex-1 overflow-hidden">{plan}</div>
      </section>
      {basculePlan}
      {poignee}
    </>
  ) : (
    basculePlan
  );

  const zoneDuBas = (combatTel: ReactNode | undefined, tete?: ReactNode) => (
    <div className="flex min-h-0 flex-col gap-2" style={{ flex: planAffiche ? `${1 - fraction} 1 0` : "1 1 0" }}>
      {tete}
      <div className="min-h-0 flex-1">
        <ZoneAOnglets
          mode="joueuse"
          onglet={onglet}
          onChangerOnglet={setOnglet}
          journal={journal}
          effets={effets}
          worldSlug={worldSlug}
          distance={distance}
          nonLus={nonLus}
          {...(combatTel !== undefined ? { combat: combatTel } : {})}
        />
      </div>
    </div>
  );

  return (
    <section
      ref={mesurer}
      aria-label={t("aria")}
      data-testid="ecran-combat-joueuse"
      className="@container flex h-[calc(100dvh-1rem-96px-env(safe-area-inset-bottom))] min-h-[28rem] flex-col gap-2 md:h-[calc(100dvh-3rem)]"
    >
      {offres}
      {bandeauPerception && (
        <p role="status" data-testid="bandeau-perception" className="shrink-0 rounded-xl border border-accent/50 bg-accent/10 px-3 py-1.5 text-xs text-ink">
          {bandeauPerception}
        </p>
      )}
      {colonnes ? (
        <div className="grid min-h-0 flex-1 grid-cols-[17rem_minmax(0,1fr)_23rem] gap-2">
          <aside className={`min-h-0 overflow-y-auto ${PANNEAU}`} aria-label={tb("ordreDuTour")}>
            <OrdreDuTourCompact lignes={lignes} selectionId={selectionId} campDe={(id) => participants.find((p) => p.id === id)?.side === "ally"} onSelection={setSelectionId} />
          </aside>
          <div ref={centre} className="flex min-h-0 min-w-0 flex-col">
            {hautDeLEcran}
            {zoneDuBas(undefined)}
          </div>
          <aside className={`min-h-0 overflow-hidden ${PANNEAU}`} aria-label={t("maFicheTitre")}>
            {volet}
          </aside>
        </div>
      ) : (
        <>
          <OrdreDuTourBande participants={participants} moiId={moiId} combat={combat} />
          <div ref={centre} className="flex min-h-0 flex-1 flex-col">
            {hautDeLEcran}
            {voletEnOnglet
              ? zoneDuBas(volet, ligneDernierMessage)
              : zoneDuBas(undefined, moi ? <ResumeDeMonPerso moi={moi} ca={reperes?.ca ?? null} onOuvrirFiche={() => setFicheOuverte(true)} /> : null)}
          </div>
          {ficheOuverte && !voletEnOnglet && (
            <FeuilleDuBas titre={t("maFicheTitre")} titreVisible onFermer={() => setFicheOuverte(false)}>
              {/* V4-166 : une hauteur minimale, pas fixe ; à 70 % d'un petit téléphone, les capsules du haut écrasaient les onglets à zéro. */}
              <div className="min-h-[70dvh]">{volet}</div>
            </FeuilleDuBas>
          )}
        </>
      )}
    </section>
  );
}
