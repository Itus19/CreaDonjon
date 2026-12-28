"use client";

import { montureSousSonCavalier } from "@/lib/ui/selleDuVolet";
import type { Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useMatchMedia } from "./useMatchMedia";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import type { CombatRow, CombatParticipantRow } from "@/src/server/repos/combats";
import type { SecondTourDansLOrdre } from "@/src/core/rules/roublard";
import { ordreAvecSecondsTours } from "@/lib/ui/secondTour";
import type { CombatDetail } from "@/src/server/services/combats";
import type { MonstreInitiative } from "@/src/server/services/encounters";
import {
  adversairesSansInitiative,
  estUnPj,
  joueusesEnAttente,
  menaceRestante,
  nomOrigine,
  ordonner,
  peutCommencerRound,
  phaseDe,
  tousAdversairesVaincus,
} from "@/lib/ui/initiative";
import * as api from "@/lib/ui/initiativeApi";
import BandeauCombat from "./initiative/BandeauCombat";
import FormulaireAjout from "./initiative/FormulaireAjout";
import ListeCombats from "./initiative/ListeCombats";
import { usePeintureDesObstacles } from "./combat/usePeintureDesObstacles";
import ListeSauvegardesMj from "./sauvegarde/ListeSauvegardesMj";
import { useSauvegardes } from "./SauvegardesProvider";
import { demandesDuCombat } from "@/lib/ui/sauvegardes";
import LigneParticipant from "./initiative/LigneParticipant";
import { useProfilsLegendaires } from "./initiative/useProfilsLegendaires";
import { detailsDepuisCaracteristiques, type DetailsParticipant } from "./initiative/ActionsParticipant";
import { useCombatTempsReel } from "./initiative/useCombatTempsReel";
import PlanAvecZones from "./combat/PlanAvecZones";
import { aurasNommees } from "@/lib/ui/ecranBataille";
import { turnUsageOf, zTurnUsage } from "@/src/core/rules/rollWindow";
import { budgetForTurn } from "@/src/core/rules/turnBudget";
import OffreOpportunite from "./combat/OffreOpportunite";
import OffreReaction from "./combat/OffreReaction";
import VigilantMj, { aVigilant } from "./combat/VigilantMj";
import { fenetreVigilantOuverte } from "@/src/core/rules/vigilant";
import { reactionsDuCombat } from "@/lib/ui/offresReaction";
import { offresDuCombat } from "@/lib/ui/offresOpportunite";
import RappelPret from "./combat/RappelPret";
import { pretsARappeler } from "@/lib/ui/pretsTable";
import { jetonsDepuisLignes, type Point } from "@/lib/ui/planCombat";
import { estGrandEcran, LARGEUR_GRAND_ECRAN_PX, type EntreeJournal } from "@/lib/ui/ecranBataille";
import SelecteurLumiere from "./initiative/SelecteurLumiere";
import EcranDeBataille from "./combat/EcranDeBataille";
import FenetreDeDemande from "./combat/FenetreDeDemande";
import FenetreDeChute from "./combat/FenetreDeChute";
import { chuteALaTable } from "@/src/core/rules/enVol";
import InitiativesAttendues from "./combat/InitiativesAttendues";
import { cleDuRefus, demandesDuBandeau, idDOffre, idDePret, idDeReaction, type DemandeDuBandeau } from "@/lib/ui/demandesDeReponse";
import VoletDeLaSelection from "./combat/VoletDeLaSelection";
import { useLargeurElement } from "./combat/useLargeurElement";
import { deplacerJeton } from "@/lib/ui/planCombatApi";
import { apresLePas, cleDuTour, maniereDuPas } from "@/lib/ui/allureDuTour";
import { estUnTest } from "@/lib/ui/sauvegardes";

/**
 * L'outil Initiative du MJ (V3.1-38, specs/outils-mj.md §5) : une ligne par
 * participant dans l'ordre du tour, le déroulé d'un combat (jets, Round 1,
 * suspension, fin confirmée) et toutes les actions de chacun, en deux boutons
 * qui ouvrent l'outil de dés. Un participant `entity` (PJ) écrit AUSSI la fiche
 * jouable (déjà garanti côté serveur par `patchCombatParticipant`) ; le temps
 * réel rapporte à l'inverse les changements de la joueuse sur sa fiche.
 *
 * Tous les appels réseau vivent dans `lib/ui/initiativeApi.ts` : ce composant
 * ne charge rien après l'affichage (docs/CABLAGE.md, C1).
 */
export default function InitiativeTracker({
  worldSlug,
  campaignId,
  initialCombat,
  savedCombats,
  pcOptions,
  monsters,
  conditions,
  etatsASource,
  rendreLeFil,
  enPause,
  barrePlan,
}: {
  worldSlug: string;
  campaignId: string;
  initialCombat: CombatDetail | null;
  savedCombats: CombatRow[];
  pcOptions: { id: string; name: string }[];
  monsters: MonstreInitiative[];
  conditions: string[];
  /** V4-124 : les états qui demandent leur source (« par qui ? »), d'après leur fiche. */
  etatsASource?: readonly string[];
  /** V4-165 : le jeu à distance. Le « Journal » de l'écran de bataille devient le « Fil » que cette fonction dessine. */
  rendreLeFil?: (p: { entrees: EntreeJournal[]; erreur: string | null; cartes: ReactNode }) => ReactNode;
  /** V4-165 : l'écran est masqué par la vue « Récit » : le fil du combat ne se relit pas. */
  enPause?: boolean;
  /** V4-174 : une barre au-dessus du plan de l'écran de bataille (l'interrupteur « Montrer le plan », à distance). */
  barrePlan?: ReactNode;
}) {
  const t = useTranslations("initiative");
  const tBataille = useTranslations("bataille");
  const tFenetre = useTranslations("fenetreDemande");
  const { enAttente: enAttenteSauvegardes } = useSauvegardes();
  const [combat, setCombat] = useState<CombatRow | null>(initialCombat?.combat ?? null);
  const [participants, setParticipants] = useState<CombatParticipantRow[]>(initialCombat?.participants ?? []);
  /** V4-146 (esquisse A) : les lignes de PJ porteuses d'aura, relues avec le combat. */
  const [porteursDAura, setPorteursDAura] = useState<string[]>(initialCombat?.porteursDAura ?? []);
  /** V4-166 : le rayon de chaque aura portée, pour la dessiner sur le plan. */
  const [aurasDuPlan, setAurasDuPlan] = useState<{ porteurId: string; rayonM: number }[]>(initialCombat?.aurasDuPlan ?? []);
  const [porteursContreLesEnnemis, setPorteursContreLesEnnemis] = useState<string[]>(initialCombat?.porteursDAuraContreLesEnnemis ?? []);
  /** V4-126 : les seconds tours du round 1 (index dans `participants`), relus avec le combat. */
  const [secondsTours, setSecondsTours] = useState<SecondTourDansLOrdre[]>(initialCombat?.secondsTours ?? []);
  const [combatsList, setCombatsList] = useState<CombatRow[]>(savedCombats);
  /** V4-108 : les zones qui durent, relues au changement de tour, de jetons, ou après un pas sur le plan. */
  const [pasDuPlan, setPasDuPlan] = useState(0);
  // V4-108 : un sort de zone lancé date la ligne de son lanceur (`zone_posee`) ; le plan relit alors ses zones, quel que soit l'écran qui a lancé.
  const zonesPosees = participants.map((p) => {
    const lu = zTurnUsage.safeParse(p.turn_usage);
    return lu.success ? (lu.data.once.zone_posee ?? "") : "";
  }).join("|");

  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [ajoutOuvert, setAjoutOuvert] = useState(false);
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const [terminaisonDemandee, setTerminaisonDemandee] = useState(false);
  const [quitterDemande, setQuitterDemande] = useState(false);
  /** « Continuer » après la fin proposée : la question ne revient que si un adversaire se relève puis retombe. */
  const [finRefusee, setFinRefusee] = useState(false);
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  const [details, setDetails] = useState<Record<string, DetailsParticipant | "chargement" | "erreur">>({});
  /** V3.1-170 : la liste du tour, ou le plan (jetons déplaçables). */
  const [affichage, setAffichage] = useState<"liste" | "plan">("liste");
  // V4-161 (limite comblée) : sur petit écran aussi, le plan se peint et ses cases nourrissent l'abri de l'outil de dés.
  const peindre = usePeintureDesObstacles(combat?.obstacles, enregistrerObstacles, t("plan.erreurObstacles"));
  /** V3.1-184 : le dernier test de Discrétion de chaque ligne (rendu par le serveur). */
  const [discretions, setDiscretions] = useState<Record<string, api.ReponseSeCacher>>({});
  /** V4-66 : la dernière action commune jouée par ligne (Esquiver, Se désengager, Foncer, Aider). */
  const [actionsCommunes, setActionsCommunes] = useState<Record<string, api.ReponseActionCommune>>({});

  /** V4-158 : la créature choisie, partagée par l'ordre du tour, le plan et le volet (grand écran). `null` : celle dont c'est le tour. */
  const [selectionId, setSelectionId] = useState<string | null>(null);
  /** V4-158 : la vitesse d'un PJ, apprise de ses pas sur le plan (la réponse du déplacement la porte). */
  const [vitessesPj, setVitessesPj] = useState<Record<string, number>>({});
  /** V4-158 : compte les relectures du combat, signal du journal (aucun sondage de plus). */
  const [relectures, setRelectures] = useState(0);
  /** V4-162 : la fenêtre « Répondre à sa place » (la demande au moment de l'ouverture), son refus « déjà répondu » éventuel, la réponse partie. */
  /** V4-166 : les actions préparées écartées par « Pas encore » ce tour-ci (clé holder:actif:round) : le bandeau ne les repropose plus. */
  const [pretsEcartes, setPretsEcartes] = useState<ReadonlySet<string>>(() => new Set());
  const [fenetreDemande, setFenetreDemande] = useState<{ demande: DemandeDuBandeau; refus: string | null; termine: boolean } | null>(null);
  const ecranLarge = useMatchMedia(`(min-width: ${LARGEUR_GRAND_ECRAN_PX}px)`);
  const [largeurRacine, mesurerRacine] = useLargeurElement();
  const grandEcran = estGrandEcran(ecranLarge, largeurRacine);

  const phase = combat ? phaseDe(combat.status) : "draft";
  const enCours = phase === "running";
  // Un monstre sans PX (saisi à la main) ne compte pas dans la menace restante.
  const xpParCle = useMemo(
    () => Object.fromEntries(monsters.flatMap((m) => (m.xp === null ? [] : [[m.key, m.xp] as const]))),
    [monsters]
  );
  const nomsParCle = useMemo(() => Object.fromEntries(monsters.map((m) => [m.key, m.name])), [monsters]);
  const menace = useMemo(() => menaceRestante(participants, xpParCle), [participants, xpParCle]);
  const joueusesQuiManquent = joueusesEnAttente(participants);
  const actif = enCours && combat ? (participants[combat.turn_index] ?? null) : null;
  // V4-115 (esquisse A) : budget légendaire et Résistances de chaque ligne, relus quand les lignes du combat changent.
  const profilsLegendaires = useProfilsLegendaires(
    campaignId,
    combat?.id ?? null,
    participants
      .map((p) => p.id)
      .sort()
      .join(","),
  );
  const finProposee = enCours && tousAdversairesVaincus(participants) && !finRefusee;
  /** V4-65 (esquisse A) : les attaques d'opportunité ouvertes ce tour, sous la ligne de qui peut frapper. */
  const offres = combat ? offresDuCombat(participants, combat) : [];
  /** V4-109 (esquisse A) : les réactions offertes ce tour (Représailles), sous la ligne de qui peut réagir. */
  const reactions = combat ? reactionsDuCombat(participants, combat) : [];
  /** V4-191 : les lignes à qui Vigilant parle (offre ou demande reçue), tant que la fenêtre de l'échange est ouverte. */
  const lignesVigilant = combat && fenetreVigilantOuverte(combat) ? participants.filter((p) => aVigilant(p, participants)) : [];
  const vigilantUI = (p: CombatParticipantRow, nommer = false) =>
    combat ? <VigilantMj key={`vigilant:${p.id}`} campaignId={campaignId} combatId={combat.id} ligne={p} lignes={participants} onFait={relireApresOffre} nommer={nommer} /> : null;
  const relireApresOffre = () => {
    if (!combat) return;
    relire(combat.id).catch((e: unknown) => {
      console.error("Relecture après une attaque d'opportunité en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreurLecture"));
    });
  };
  /** V4-182 (esquisse A) : qui tombe du ciel (en l'air et À terre ou neutralisé), d'après les lignes déjà lues. */
  const chutes = combat?.status === "running"
    ? participants.flatMap((p) => {
        const c = chuteALaTable(Array.isArray(p.conditions) ? p.conditions.filter((x): x is string => typeof x === "string") : []);
        return c ? [{ id: p.id, label: p.label, ...c }] : [];
      })
    : [];
  /** V4-67 (esquisse A) : les actions préparées à rappeler, pendant le tour d'un ennemi de qui les tient. */
  const prets = combat ? pretsARappeler(participants, combat) : [];
  const clePret = (r: (typeof prets)[number]) => `${r.holderId}:${actif?.id ?? ""}:${combat?.round ?? 0}`;
  const pretUI = (r: (typeof prets)[number], dansFenetre = false) =>
    combat && actif ? (
      <RappelPret
        key={clePret(r)}
        campaignId={campaignId}
        combatId={combat.id}
        holderId={r.holderId}
        holder={r.holder}
        cibleId={actif.id}
        cible={actif.label}
        declencheur={r.declencheur}
        action={r.action}
        onJoue={dansFenetre ? () => { setFenetreDemande((f) => (f ? { ...f, termine: true } : f)); relireApresOffre(); } : relireApresOffre}
        onPasEncore={() => {
          setPretsEcartes((e) => new Set(e).add(clePret(r)));
          if (dansFenetre) setFenetreDemande(null);
        }}
      />
    ) : null;
  /** V4-162 : l'autre côté a répondu le premier : la fenêtre le dit, puis l'écran se relit (l'offre disparaît). */
  const refuserLaFenetre = () => {
    setFenetreDemande((f) => (f ? { ...f, refus: tFenetre(cleDuRefus("mj"), { nom: f.demande.qui }) } : f));
    relireApresOffre();
  };
  const offreUI = (o: (typeof offres)[number], dansFenetre = false) =>
    combat ? (
      <OffreOpportunite
        key={`${o.reactorId}:${o.moverId}`}
        campaignId={campaignId}
        combatId={combat.id}
        reactorId={o.reactorId}
        moverId={o.moverId}
        attaquant={o.attaquant}
        partant={o.partant}
        vue="mj"
        onRepondu={dansFenetre ? () => { setFenetreDemande(null); relireApresOffre(); } : relireApresOffre}
        {...(dansFenetre ? { deDeLaTable: true, onDejaRepondu: refuserLaFenetre } : {})}
      />
    ) : null;

  const reactionUI = (r: (typeof reactions)[number], dansFenetre = false) =>
    combat ? (
      <OffreReaction
        key={`${r.reactorId}:${r.regle}:${r.sourceId}`}
        campaignId={campaignId}
        combatId={combat.id}
        reactorId={r.reactorId}
        sourceId={r.sourceId}
        regle={r.regle}
        reacteur={r.reacteur}
        source={r.source}
        vue="mj"
        onRepondu={dansFenetre ? () => { setFenetreDemande(null); relireApresOffre(); } : relireApresOffre}
        {...(dansFenetre ? { deDeLaTable: true, onDejaRepondu: refuserLaFenetre } : {})}
      />
    ) : null;

  // ---- état local ----

  function poserParticipants(suite: CombatParticipantRow[]) {
    const ordre = ordonner(suite);
    setParticipants(ordre);
    if (!tousAdversairesVaincus(ordre)) setFinRefusee(false);
  }

  function poserCombat(ligne: CombatRow) {
    setCombat(ligne);
    setCombatsList((prev) => (prev.some((c) => c.id === ligne.id) ? prev.map((c) => (c.id === ligne.id ? ligne : c)) : [ligne, ...prev]));
  }

  /** Relit le combat ouvert et ses participants ; une erreur se voit. */
  async function relire(combatId: string) {
    const detail = await api.lireCombat(campaignId, combatId, t("erreurLecture"));
    poserCombat(detail.combat);
    poserParticipants(detail.participants);
    setPorteursDAura(detail.porteursDAura ?? []);
    setAurasDuPlan(detail.aurasDuPlan ?? []);
    setPorteursContreLesEnnemis(detail.porteursDAuraContreLesEnnemis ?? []);
    setSecondsTours(detail.secondsTours ?? []);
    setRelectures((n) => n + 1);
  }

  /** Un geste du MJ : l'écran se met en attente, une erreur s'affiche, rien n'est avalé. */
  async function executer(geste: () => Promise<void>) {
    setOccupe(true);
    setErreur(null);
    try {
      await geste();
    } catch (e) {
      console.error("Geste d'initiative en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreurGeste"));
    } finally {
      setOccupe(false);
    }
  }

  // ---- temps réel (un seul canal, refermé au démontage) ----

  useCombatTempsReel({
    campaignId,
    combatId: combat?.id ?? null,
    surLigne: (ligne) => {
      setCombatsList((prev) => (prev.some((c) => c.id === ligne.id) ? prev.map((c) => (c.id === ligne.id ? ligne : c)) : [ligne, ...prev]));
      setCombat((courant) => (courant && courant.id === ligne.id ? ligne : courant));
      // V4-170 : une joueuse a demandé de finir son tour ; le serveur juge, puis passe le tour comme au clic.
      if (ligne.turn_end_request && ligne.id === combat?.id) honorerFinDeTour(ligne.id, `${ligne.round}:${ligne.turn_index}`);
    },
    surChangement: () => {
      if (!combat) return;
      relire(combat.id).catch((e: unknown) => {
        console.error("Relecture du combat en échec", e);
        setErreur(e instanceof Error ? e.message : t("erreurLecture"));
      });
    },
  });

  // ---- dérouler les participants ----

  async function chargerDetails(p: CombatParticipantRow, combatId: string) {
    setDetails((prev) => ({ ...prev, [p.id]: "chargement" }));
    try {
      let lu: DetailsParticipant;
      if (p.source_kind === "entity" && p.entity_id) {
        lu = { kind: "personnage", blocs: await api.lireBlocsEntite(p.entity_id, t("erreurActions")) };
      } else if (p.source_kind === "statblock") {
        lu = detailsDepuisCaracteristiques(await api.lireCaracteristiques(campaignId, combatId, p.id, t("erreurActions")));
      } else {
        lu = { kind: "aucun" };
      }
      setDetails((prev) => ({ ...prev, [p.id]: lu }));
    } catch (e) {
      console.error("Actions du participant non lues", e);
      setDetails((prev) => ({ ...prev, [p.id]: "erreur" }));
    }
  }

  function ouvrir(p: CombatParticipantRow | null | undefined, combatId: string) {
    if (!p) return;
    setOuverts((prev) => (prev.has(p.id) ? prev : new Set(prev).add(p.id)));
    if (!details[p.id]) void chargerDetails(p, combatId);
  }

  function basculer(p: CombatParticipantRow) {
    if (!combat) return;
    if (ouverts.has(p.id)) {
      setOuverts((prev) => {
        const suite = new Set(prev);
        suite.delete(p.id);
        return suite;
      });
      return;
    }
    ouvrir(p, combat.id);
  }

  // ---- la sélection de l'écran de bataille (V4-158) ----

  const selection = participants.find((p) => p.id === selectionId) ?? actif ?? participants[0] ?? null;

  /** Un monstre se choisit avec ses attaques : ses caractéristiques se lisent une fois (comme au dépliage de sa ligne). */
  function chargerSiBesoin(p: CombatParticipantRow | null | undefined) {
    if (!p || !combat || details[p.id]) return;
    void chargerDetails(p, combat.id);
  }

  function choisir(id: string) {
    setSelectionId(id);
    chargerSiBesoin(participants.find((p) => p.id === id));
  }

  // Le monstre sélectionné d'office (celui dont c'est le tour) charge lui aussi ses attaques ; un PJ n'a rien à lire ici.
  const aChargerId = grandEcran && selection && selection.source_kind !== "entity" && !details[selection.id] ? selection.id : null;
  useEffect(() => {
    if (!aChargerId) return;
    // Hors du corps de l'effet : la lecture pose son état « en chargement » une fois l'effet fini.
    queueMicrotask(() => chargerSiBesoin(participants.find((p) => p.id === aChargerId)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seule la créature à charger déclenche la lecture
  }, [aChargerId]);

  // ---- les combats ----

  async function choisirCombat(id: string) {
    await executer(async () => {
      const detail = await api.lireCombat(campaignId, id, t("erreurLecture"));
      setCombat(detail.combat);
      poserParticipants(detail.participants);
      setPorteursDAura(detail.porteursDAura ?? []);
      setAurasDuPlan(detail.aurasDuPlan ?? []);
      setPorteursContreLesEnnemis(detail.porteursDAuraContreLesEnnemis ?? []);
      setSecondsTours(detail.secondsTours ?? []);
      setOuverts(new Set());
      setDetails({});
      setQuitterDemande(false);
      setFinRefusee(false);
    });
  }

  async function nouveauCombat() {
    await executer(async () => {
      const cree = await api.creerCombat(campaignId, t("erreurCreation"));
      poserCombat(cree);
      setParticipants([]);
      setOuverts(new Set());
      setDetails({});
    });
  }

  async function supprimerConfirme() {
    const id = aSupprimer;
    setASupprimer(null);
    if (!id) return;
    await executer(async () => {
      await api.supprimerCombat(campaignId, id, t("erreurGeste"));
      setCombatsList((prev) => prev.filter((c) => c.id !== id));
      if (combat?.id === id) {
        setCombat(null);
        setParticipants([]);
      }
    });
  }

  // ---- le déroulé ----

  async function commencer() {
    if (!combat) return;
    await executer(async () => {
      poserCombat(await api.changerStatut(campaignId, combat.id, "rolling", t("erreurGeste")));
      await api.lancerInitiatives(campaignId, combat.id, adversairesSansInitiative(participants).map((p) => p.id), t("erreurGeste"));
      await relire(combat.id);
    });
  }

  async function round1() {
    if (!combat) return;
    await executer(async () => {
      poserCombat(await api.commencerRound(campaignId, combat.id, t("erreurGeste")));
      ouvrir(participants[0], combat.id);
      setSelectionId(participants[0]?.id ?? null);
    });
  }

  async function terminer() {
    if (!combat) return;
    setTerminaisonDemandee(false);
    await executer(async () => {
      poserCombat(await api.terminerCombat(campaignId, combat.id, t("erreurGeste")));
    });
  }

  async function quitter() {
    if (!combat) return;
    setQuitterDemande(false);
    await executer(async () => {
      poserCombat(await api.suspendreCombat(campaignId, combat.id, t("erreurGeste")));
    });
  }

  async function reprendre() {
    if (!combat) return;
    await executer(async () => {
      poserCombat(await api.reprendreCombat(campaignId, combat.id, t("erreurGeste")));
    });
  }

  async function recommencer() {
    if (!combat) return;
    await executer(async () => {
      poserCombat(await api.recommencerCombat(campaignId, combat.id, t("erreurGeste")));
      await api.lancerInitiatives(campaignId, combat.id, participants.filter((p) => !estUnPj(p)).map((p) => p.id), t("erreurGeste"));
      await relire(combat.id);
    });
  }

  async function rouvrir() {
    if (!combat) return;
    await executer(async () => {
      poserCombat(await api.changerStatut(campaignId, combat.id, "draft", t("erreurGeste")));
    });
  }

  /**
   * V4-170 (ADR 0177) — la fin de tour demandée depuis un téléphone. Une fois
   * par tour vu (le signal temps réel peut arriver deux fois) ; la route efface
   * la demande d'une écriture conditionnelle, un second onglet n'y gagne rien.
   */
  const finsDeTourVues = useRef(new Set<string>());
  function honorerFinDeTour(combatId: string, cle: string) {
    if (finsDeTourVues.current.has(`${combatId}:${cle}`)) return;
    finsDeTourVues.current.add(`${combatId}:${cle}`);
    void executer(async () => {
      const r = await api.honorerFinDeTour(campaignId, combatId, t("erreurGeste"));
      if (r.kind !== "passee") return;
      poserCombat(r.combat);
      setSelectionId(participants[r.combat.turn_index]?.id ?? null);
    });
  }
  // À l'ouverture d'un combat en cours, une demande déposée pendant que l'écran était fermé passe aussi.
  const combatOuvertEnCours = combat?.status === "running" ? combat.id : null;
  useEffect(() => {
    if (combatOuvertEnCours) honorerFinDeTour(combatOuvertEnCours, "ouverture");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une fois par combat ouvert, pas à chaque rendu.
  }, [combatOuvertEnCours]);

  async function changerTour(sens: "next" | "previous") {
    if (!combat) return;
    await executer(async () => {
      const ligne = await api.changerTour(campaignId, combat.id, sens, t("erreurGeste"));
      poserCombat(ligne);
      ouvrir(participants[ligne.turn_index], combat.id);
      setSelectionId(participants[ligne.turn_index]?.id ?? null);
    });
  }

  async function annuler() {
    if (!combat) return;
    await executer(async () => {
      await api.annulerDerniereAction(campaignId, combat.id, t("rienAAnnuler"));
      await relire(combat.id);
    });
  }

  // ---- les participants ----

  async function modifier(p: CombatParticipantRow, correctif: api.CorrectifParticipant, note: string) {
    if (!combat) return;
    await executer(async () => {
      const mis = await api.modifierParticipant(campaignId, combat.id, p.id, correctif, note, t("erreurGeste"));
      poserParticipants(participants.map((x) => (x.id === p.id ? mis : x)));
      // V4-166 : la note de la correction vient du serveur (le journal du MJ lit les notes du combat) : il se relit.
      setRelectures((n) => n + 1);
    });
  }

  async function ajouter(ajout: api.AjoutParticipant): Promise<boolean> {
    if (!combat) return false;
    let reussi = false;
    await executer(async () => {
      const ajoute = await api.ajouterParticipant(campaignId, combat.id, ajout, t("erreurAjout"));
      poserParticipants([...participants, ajoute]);
      if (ajout.sourceKind === "custom" && ajout.hpMax !== null && ajoute.hp_max === null) setErreur(t("erreurPvNonEnregistres"));
      setAjoutOuvert(false);
      reussi = true;
    });
    return reussi;
  }

  async function retirer(p: CombatParticipantRow) {
    if (!combat) return;
    await executer(async () => {
      await api.retirerParticipant(campaignId, combat.id, p.id, t("erreurGeste"));
      poserParticipants(participants.filter((x) => x.id !== p.id));
    });
  }

  async function relancer(p: CombatParticipantRow) {
    if (!combat) return;
    await executer(async () => {
      await api.lancerInitiatives(campaignId, combat.id, [p.id], t("erreurGeste"));
      await relire(combat.id);
    });
  }

  /** V3.1-184 : la lumière du combat ; le serveur recalcule le masquage, le temps réel rapporte les lignes. */
  async function regler(lumiere: "sunlight" | "bright" | "dim" | "dark") {
    if (!combat || combat.lighting === lumiere) return;
    await executer(async () => {
      poserCombat(await api.changerLumiere(campaignId, combat.id, lumiere, t("erreurGeste")));
    });
  }

  /** V3.1-184 : Se cacher, test lancé par le serveur ; l'état Caché revient par le temps réel. */
  async function cacher(p: CombatParticipantRow) {
    if (!combat) return;
    await executer(async () => {
      const r = await api.seCacher(campaignId, combat.id, p.id, t("erreurSeCacher"));
      setDiscretions((prev) => ({ ...prev, [p.id]: r }));
    });
  }

  /** V4-66 : une action commune pour la ligne ; le serveur paie le tour et pose les marques, puis on relit. */
  async function agir(p: CombatParticipantRow, action: api.ActionCommune, allyParticipantId?: string) {
    if (!combat) return;
    await executer(async () => {
      const r = await api.jouerActionCommune(campaignId, combat.id, { participantId: p.id, action, ...(allyParticipantId ? { allyParticipantId } : {}) }, t("erreurActionCommune"));
      setActionsCommunes((prev) => ({ ...prev, [p.id]: r }));
      await relire(combat.id);
    });
  }

  /** V3.1-170 : un jeton lâché (ou retiré) sur le plan ; la route répond avec le mouvement du tour. Un refus lève, le plan le montre. */
  async function deplacerSurLePlan(id: string, position: Point | null) {
    if (!combat) return null;
    // V4-182 : l'allure ou le saut choisis dans la capsule du tour (volet de la sélection) partent avec le pas.
    const cle = cleDuTour({ round: combat.round, turnIndex: combat.turn_index });
    const reponse = await deplacerJeton(campaignId, combat.id, id, position, t("plan.erreurDeplacement"), maniereDuPas(id, cle));
    apresLePas(id, cle);
    // V4-182 : le mouvement dépensé (cumulé du tour) rafraîchit aussi la capsule du volet, sans relire le combat.
    const mouvement = reponse.movement;
    setParticipants((prev) =>
      prev.map((x) => {
        if (x.id !== id) return x;
        const place = { ...x, pos_x: reponse.position?.x ?? null, pos_y: reponse.position?.y ?? null };
        if (!mouvement) return place;
        const usage = turnUsageOf(x.turn_usage);
        return { ...place, turn_usage: { ...usage, budget: { ...budgetForTurn(usage.budget, cle), moved: mouvement.moved } } };
      })
    );
    setPasDuPlan((n) => n + 1);
    if (reponse.movement) {
      const vitesse = reponse.movement.speed;
      setVitessesPj((prev) => (prev[id] === vitesse ? prev : { ...prev, [id]: vitesse }));
    }
    return reponse.movement;
  }

  /** V4-161 : « Valider » après la peinture : un seul PUT pour toutes les cases, puis le combat se relit. Un refus lève, le plan le montre. */
  async function enregistrerObstacles(obstacles: readonly Obstacle[]) {
    if (!combat) return;
    await api.ecrireObstaclesDuPlan(campaignId, combat.id, obstacles, t("plan.erreurObstacles"));
    await relire(combat.id);
  }

  const dialogues = (
    <>
      <ConfirmDialog
        open={aSupprimer !== null}
        title={t("supprimerTitre")}
        message={t("supprimerMessage")}
        confirmLabel={t("supprimer")}
        danger
        onConfirm={supprimerConfirme}
        onCancel={() => setASupprimer(null)}
      />
      <ConfirmDialog
        open={terminaisonDemandee}
        title={t("terminerTitre")}
        message={t("terminerMessage")}
        confirmLabel={t("terminer")}
        danger
        onConfirm={terminer}
        onCancel={() => setTerminaisonDemandee(false)}
      />
    </>
  );

  if (!combat) {
    return (
      <div className="@container flex flex-col gap-3">
        {erreur && <p role="alert" className="text-xs text-danger">{erreur}</p>}
        <button
          type="button"
          onClick={nouveauCombat}
          disabled={occupe}
          className="self-start rounded-full border border-accent px-4 py-1.5 text-sm text-accent transition-colors hover:bg-accent/10 disabled:opacity-50"
        >
          {t("nouveauCombat")}
        </button>
        <p className="text-xs italic text-ink-muted">{t("ouRencontres")}</p>
        <ListeCombats combats={combatsList} actifId={null} onChoisir={choisirCombat} onSupprimer={setASupprimer} />
        {dialogues}
      </div>
    );
  }

  /** Relire le combat après un geste du volet (le budget et les états viennent du serveur). */
  const apresGesteDuVolet = () => {
    relire(combat.id).catch((e: unknown) => {
      console.error("Relecture après un geste du volet en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreurLecture"));
    });
  };

  /**
   * V4-158 : la ligne d'origine de la créature choisie, dépliée, sous le volet :
   * tout ce que l'ancien écran offrait et que le volet n'a pas encore (PV
   * temporaires, état avec source, renommer, relancer, retirer, aura, fiche).
   * Les actions d'un monstre sont dans le volet, pas répétées ici.
   */
  const ligneDeLaSelection = (p: CombatParticipantRow) => (
    <LigneParticipant
      key={p.id}
      participant={p}
      worldSlug={worldSlug}
      campaignId={campaignId}
      combatId={combat.id}
      participants={participants}
      porteursDAura={porteursDAura}
      porteursDAuraContreLesEnnemis={porteursContreLesEnnemis}
      actif={actif?.id === p.id}
      ouvert
      enCours={enCours}
      occupe={occupe}
      nomOrigine={nomOrigine(p, nomsParCle)}
      discretion={discretions[p.id]}
      onSeCacher={() => void cacher(p)}
      actionCommune={actionsCommunes[p.id]}
      onActionCommune={(action, allie) => void agir(p, action, allie)}
      etatsDisponibles={conditions}
      etatsASource={etatsASource}
      details={details[p.id]}
      onBasculer={() => {}}
      onModifier={(correctif, note) => modifier(p, correctif, note)}
      onRetirer={() => void retirer(p)}
      onRelancer={() => void relancer(p)}
      apresJet={apresGesteDuVolet}
      sansActions={p.source_kind !== "entity"}
      tourEnCours={`${combat.round}:${combat.turn_index}`}
      // V4-166 : comme en liste, l'abri lu sur le plan et le profil légendaire ; les secours sont en haut du volet.
      obstacles={peindre.obstacles}
      profilLegendaire={profilsLegendaires[p.id]}
      sansSecours
    />
  );

  const sauvegardesDuCombat = demandesDuCombat(enAttenteSauvegardes, combat.id);
  const apresSauvegarde = () => {
    relire(combat.id).catch((e: unknown) => {
      console.error("Relecture après une sauvegarde en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreurLecture"));
    });
  };
  const actionsBandeau = {
    onNom: (nom: string | null) => {
      void executer(async () => {
        poserCombat(await api.renommerCombat(campaignId, combat.id, nom, t("erreurGeste")));
      });
    },
    onAjouter: () => setAjoutOuvert((v) => !v),
    onAnnuler: () => void annuler(),
    onCommencer: () => void commencer(),
    onRound: () => void round1(),
    onTerminer: () => setTerminaisonDemandee(true),
    onQuitter: () => setQuitterDemande(true),
    onQuitterOui: () => void quitter(),
    onQuitterNon: () => setQuitterDemande(false),
    onReprendre: () => void reprendre(),
    onRecommencer: () => void recommencer(),
    onRouvrir: () => void rouvrir(),
    onTour: (sens: "next" | "previous") => void changerTour(sens),
    onFinContinuer: () => setFinRefusee(true),
    onFinTerminer: () => void terminer(),
  };
  const bandeau = (enBarre: boolean) => (
    <BandeauCombat
      combat={combat}
      phase={phase}
      menace={menace}
      tourDe={actif?.label ?? null}
      occupe={occupe}
      aDesParticipants={participants.length > 0}
      enAttente={joueusesQuiManquent.map((p) => p.label)}
      peutRound={peutCommencerRound(participants)}
      finProposee={finProposee}
      quitterDemande={quitterDemande}
      actions={actionsBandeau}
      enBarre={enBarre}
      {...(enBarre ? { lumiere: <SelecteurLumiere valeur={combat.lighting} occupe={occupe} onChoisir={(l) => void regler(l)} /> } : {})}
    />
  );
  const messagesUI = (
    <>
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
      {ajoutOuvert && !grandEcran && <FormulaireAjout pcOptions={pcOptions} monsters={monsters} occupe={occupe} onAjouter={ajouter} />}
    </>
  );

  // ---- grand écran : l'écran de bataille (V4-158) ----
  if (grandEcran) {
    const demandes = demandesDuBandeau({ participants, offres, reactions, sauvegardes: sauvegardesDuCombat, prets: prets.filter((r) => !pretsEcartes.has(clePret(r))), actif: actif?.label ?? null });
    // V4-166 : pendant les jets d'initiative, les PJ attendus se saisissent dans « En attente ».
    const initiativesAttendues = combat.status === "rolling" ? joueusesQuiManquent : [];
    // V4-166 : l'échange d'initiative de Vigilant, listé dans « En attente », compte aussi dans sa pastille.
    const nbReponses = offres.length + reactions.length + lignesVigilant.length + prets.length + sauvegardesDuCombat.length + initiativesAttendues.length;
    return (
      <div ref={mesurerRacine} className="flex flex-col gap-3">
        <EcranDeBataille
          worldSlug={worldSlug}
          campaignId={campaignId}
          combat={combat}
          participants={participants}
          porteursDAura={porteursDAura}
          aurasDuPlan={aurasDuPlan}
          secondsTours={secondsTours}
          actifId={actif?.id ?? null}
          selectionId={selection?.id ?? null}
          onSelection={choisir}
          barre={bandeau(true)}
          messages={messagesUI}
          cle={`${combat.round}:${combat.turn_index}:${participants.length}:${pasDuPlan}:${zonesPosees}`}
          cleJournal={`${combat.round}:${combat.turn_index}:${relectures}`}
          onDeplacer={deplacerSurLePlan}
          onEnregistrerObstacles={enregistrerObstacles}
          {...(rendreLeFil ? { rendreLeFil } : {})}
          {...(enPause !== undefined ? { enPause } : {})}
          {...(barrePlan ? { barrePlan } : {})}
          nombreEnAttente={nbReponses}
          demandes={demandes}
          onRepondre={(id) => {
            const demande = demandes.find((d) => d.id === id);
            if (demande) setFenetreDemande({ demande, refus: null, termine: false });
          }}
          enAttente={
            <div className="flex flex-col gap-3">
              {initiativesAttendues.length > 0 && (
                <section className="flex flex-col gap-1.5" aria-label={tBataille("attente.initiatives")}>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">{tBataille("attente.initiatives")}</h3>
                  <InitiativesAttendues
                    lignes={initiativesAttendues}
                    occupe={occupe}
                    onLancer={(id) => {
                      const p = participants.find((x) => x.id === id);
                      if (p) void relancer(p);
                    }}
                    onDe={(id, natural) =>
                      void executer(async () => {
                        await api.initiativeDuDeDeLaTable(campaignId, combat.id, id, natural, t("erreurGeste"));
                        await relire(combat.id);
                      })
                    }
                    onTotal={(id, total) => {
                      const p = participants.find((x) => x.id === id);
                      if (p) void modifier(p, { initiative: total }, t("initiativeModifiee"));
                    }}
                  />
                </section>
              )}
              {offres.length + reactions.length + lignesVigilant.length > 0 && (
                <section className="flex flex-col gap-1.5" aria-label={tBataille("attente.reactions")}>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">{tBataille("attente.reactions")}</h3>
                  {offres.map((o) => offreUI(o))}
                  {reactions.map((x) => reactionUI(x))}
                  {lignesVigilant.map((p) => vigilantUI(p, true))}
                </section>
              )}
              {prets.length > 0 && (
                <section className="flex flex-col gap-1.5" aria-label={tBataille("attente.prets")}>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">{tBataille("attente.prets")}</h3>
                  {prets.map((r) => pretUI(r))}
                </section>
              )}
              {sauvegardesDuCombat.length > 0 && (
                <section className="flex flex-col gap-1.5" aria-label={tBataille("attente.sauvegardes")}>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">{tBataille("attente.sauvegardes")}</h3>
                  <ListeSauvegardesMj
                    campaignId={campaignId}
                    demandes={sauvegardesDuCombat}
                    nomDeLaCible={(d) => participants.find((x) => x.id === d.target_id)?.label ?? null}
                    onRepondue={apresSauvegarde}
                  />
                </section>
              )}
            </div>
          }
          volet={
            selection ? (
              <VoletDeLaSelection
                worldSlug={worldSlug}
                campaignId={campaignId}
                combat={combat}
                participant={selection}
                participants={participants}
                rang={participants.findIndex((x) => x.id === selection.id) + 1}
                actif={actif?.id === selection.id}
                etatsDisponibles={conditions}
                nomOrigine={nomOrigine(selection, nomsParCle)}
                details={details[selection.id]}
                vitessePjMetres={vitessesPj[selection.id] ?? 0}
                occupe={occupe}
                apresGeste={apresGesteDuVolet}
                onFinir={() => void changerTour("next")}
                onOuvrirGestes={() => chargerSiBesoin(selection)}
                gestes={ligneDeLaSelection(selection)}
              />
            ) : (
              <p className="px-2 py-3 text-xs italic text-ink-muted">{tBataille("volet.aucun")}</p>
            )
          }
        />
        <ListeCombats combats={combatsList} actifId={combat.id} onChoisir={choisirCombat} onSupprimer={setASupprimer} />
        {dialogues}
        {/* V4-166 : « + Créature » ouvre une fenêtre ; dans la colonne, le formulaire écrasait le plan. */}
        {ajoutOuvert && (
          <FenetreDeDemande variante="modale" titre={tBataille("ajoutTitre")} refus={null} termine onPlusTard={() => setAjoutOuvert(false)}>
            <FormulaireAjout pcOptions={pcOptions} monsters={monsters} occupe={occupe} onAjouter={ajouter} />
          </FenetreDeDemande>
        )}
        {chutes.length > 0 && <FenetreDeChute campaignId={campaignId} combatId={combat.id} chutes={chutes} onResolue={relireApresOffre} />}
        {fenetreDemande && (() => {
          const { demande, refus, termine } = fenetreDemande;
          const offre = offres.find((o) => idDOffre(o) === demande.id);
          const reaction = reactions.find((x) => idDeReaction(x) === demande.id);
          const sauvegarde = sauvegardesDuCombat.find((d) => demande.id === `sav:${d.id}`);
          const pret = prets.find((r) => idDePret(r) === demande.id);
          // L'autre côté a répondu avant que la fenêtre ne s'ouvre ou pendant : la demande n'existe plus.
          const disparue = !offre && !reaction && !sauvegarde && !pret && !termine;
          return (
            <FenetreDeDemande
              variante="modale"
              titre={tFenetre(demande.genre === "sauvegarde" ? (sauvegarde && estUnTest(sauvegarde) ? "titreTest" : "titreSauvegarde") : demande.genre === "pret" ? "titrePret" : "titreReaction", { nom: demande.qui })}
              note={demande.genre === "pret" ? tFenetre("notePret") : tFenetre("note", { nom: demande.qui })}
              refus={refus ?? (disparue ? tFenetre(cleDuRefus("mj"), { nom: demande.qui }) : null)}
              termine={termine}
              onPlusTard={() => setFenetreDemande(null)}
            >
              {offre && offreUI(offre, true)}
              {reaction && reactionUI(reaction, true)}
              {pret && pretUI(pret, true)}
              {demande.genre === "sauvegarde" && (
                <ListeSauvegardesMj
                  campaignId={campaignId}
                  demandes={sauvegarde ? [sauvegarde] : []}
                  nomDeLaCible={() => demande.qui}
                  deDeLaTable
                  onDejaRepondue={refuserLaFenetre}
                  onRepondue={() => {
                    setFenetreDemande((f) => (f ? { ...f, termine: true } : f));
                    apresSauvegarde();
                  }}
                />
              )}
            </FenetreDeDemande>
          );
        })()}
      </div>
    );
  }

  return (
    <div ref={mesurerRacine} className="@container flex flex-col gap-3">
      {bandeau(false)}

      {/* V3.1-112 : les sauvegardes demandées dans ce combat (rien tant qu'il n'y en a pas). */}
      <ListeSauvegardesMj
        campaignId={campaignId}
        demandes={sauvegardesDuCombat}
        nomDeLaCible={(d) => participants.find((x) => x.id === d.target_id)?.label ?? null}
        onRepondue={apresSauvegarde}
      />

      {messagesUI}
      {/* V4-174 : l'interrupteur « Montrer le plan » reste à portée sur petit écran. */}
      {barrePlan}

      <div className="flex gap-1" role="group" aria-label={t("plan.affichage")}>
        {(["liste", "plan"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={affichage === v}
            onClick={() => setAffichage(v)}
            className={`min-h-11 rounded-full border px-4 py-1 text-sm ${affichage === v ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
          >
            {t(`plan.${v}`)}
          </button>
        ))}
      </div>

      <SelecteurLumiere valeur={combat.lighting} occupe={occupe} onChoisir={(l) => void regler(l)} />

      {affichage === "plan" && (
        <section className="rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)]" data-testid="plan-mj">
          <PlanAvecZones campaignId={campaignId} combatId={combat.id} cle={`${combat.round}:${combat.turn_index}:${participants.length}:${pasDuPlan}:${zonesPosees}`} jetons={jetonsDepuisLignes(participants, actif?.id ?? null)} lumiere={combat.lighting} deplacables={() => true} onDeplacer={deplacerSurLePlan} retirable mj {...peindre} cleDuTour={`${combat.round}:${combat.turn_index}`} auras={aurasNommees(aurasDuPlan, participants)} />
          {offres.length > 0 && <div className="mt-2 flex flex-col gap-1.5">{offres.map((o) => offreUI(o))}</div>}
          {reactions.length > 0 && <div className="mt-2 flex flex-col gap-1.5">{reactions.map((x) => reactionUI(x))}</div>}
          {prets.length > 0 && <div className="mt-2 flex flex-col gap-1.5">{prets.map((r) => pretUI(r))}</div>}
        </section>
      )}

      <section className={`rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)] ${affichage === "plan" ? "hidden" : ""}`}>
        {participants.length === 0 ? (
          <p className="px-2 py-3 text-xs italic text-ink-muted">{t("aucunParticipant")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {montureSousSonCavalier(ordreAvecSecondsTours(participants, secondsTours, { turnIndex: combat.turn_index, enCours })).map((entree) => {
              const p = entree.participant;
              if (entree.second)
                return (
                  <li
                    key={entree.cle}
                    aria-current={entree.actif ? "step" : undefined}
                    className={`flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-accent px-3 py-1 text-sm text-ink-soft ${entree.actif ? "bg-accent/10 font-semibold text-ink shadow-[inset_3px_0_0_var(--accent)]" : ""}`}
                    data-testid="ligne-second-tour"
                  >
                    <span className="w-6 text-center font-mech text-xs text-ink-muted">{entree.initiative ?? ""}</span>
                    <span className="min-w-0 truncate">{t("secondTourLigne", { nom: p.label })}</span>
                  </li>
                );
              return (
              <Fragment key={entree.cle}>
                <LigneParticipant
                  participant={p}
                  worldSlug={worldSlug}
                  campaignId={campaignId}
                  combatId={combat.id}
                  participants={participants}
                  obstacles={peindre.obstacles}
                  porteursDAura={porteursDAura}
                  porteursDAuraContreLesEnnemis={porteursContreLesEnnemis}
                  profilLegendaire={profilsLegendaires[p.id]}
                  actif={entree.actif}
                  ouvert={ouverts.has(p.id)}
                  enCours={enCours}
                  occupe={occupe}
                  nomOrigine={nomOrigine(p, nomsParCle)}
                  discretion={discretions[p.id]}
                  onSeCacher={() => void cacher(p)}
                  actionCommune={actionsCommunes[p.id]}
                  onActionCommune={(action, allie) => void agir(p, action, allie)}
                  etatsDisponibles={conditions}
                  etatsASource={etatsASource}
                  details={details[p.id]}
                  onBasculer={() => basculer(p)}
                  onModifier={(correctif, note) => modifier(p, correctif, note)}
                  onRetirer={() => void retirer(p)}
                  onRelancer={() => void relancer(p)}
                  apresJet={() => {
                    relire(combat.id).catch((e: unknown) => {
                      console.error("Relecture après un jet en échec", e);
                      setErreur(e instanceof Error ? e.message : t("erreurLecture"));
                    });
                  }}
                  tourEnCours={`${combat.round}:${combat.turn_index}`}
                  enRetrait={entree.enRetrait}
                />
                {offres.some((o) => o.reactorId === p.id) && <li className="ml-3 flex flex-col gap-1.5">{offres.filter((o) => o.reactorId === p.id).map((o) => offreUI(o))}</li>}
                {reactions.some((r) => r.reactorId === p.id) && <li className="ml-3 flex flex-col gap-1.5">{reactions.filter((r) => r.reactorId === p.id).map((x) => reactionUI(x))}</li>}
                {lignesVigilant.some((v) => v.id === p.id) && <li className="ml-3 flex flex-col gap-1.5">{vigilantUI(p)}</li>}
                {prets.some((r) => r.holderId === p.id) && <li className="ml-3 flex flex-col gap-1.5">{prets.filter((r) => r.holderId === p.id).map((r) => pretUI(r))}</li>}
              </Fragment>
              );
            })}
          </ul>
        )}
      </section>

      {/* V4-165 : à distance, sur un écran étroit, le fil (messages et saisie) suit la liste ; les événements du combat y sont déjà dans la liste. */}
      {rendreLeFil && (
        <section className="flex h-[26rem] min-h-0 flex-col rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)]" aria-label={tBataille("onglets.fil")}>
          {rendreLeFil({ entrees: [], erreur: null, cartes: null })}
        </section>
      )}

      <ListeCombats combats={combatsList} actifId={combat.id} onChoisir={choisirCombat} onSupprimer={setASupprimer} />
      {dialogues}
    </div>
  );
}
