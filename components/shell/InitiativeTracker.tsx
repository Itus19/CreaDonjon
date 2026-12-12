"use client";

import { Fragment, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import type { CombatRow, CombatParticipantRow } from "@/src/server/repos/combats";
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
import ListeSauvegardesMj from "./sauvegarde/ListeSauvegardesMj";
import { useSauvegardes } from "./SauvegardesProvider";
import { demandesDuCombat } from "@/lib/ui/sauvegardes";
import LigneParticipant from "./initiative/LigneParticipant";
import { useProfilsLegendaires } from "./initiative/useProfilsLegendaires";
import { detailsDepuisCaracteristiques, type DetailsParticipant } from "./initiative/ActionsParticipant";
import { useCombatTempsReel } from "./initiative/useCombatTempsReel";
import PlanAvecZones from "./combat/PlanAvecZones";
import { zTurnUsage } from "@/src/core/rules/rollWindow";
import OffreOpportunite from "./combat/OffreOpportunite";
import OffreReaction from "./combat/OffreReaction";
import { reactionsDuCombat } from "@/lib/ui/offresReaction";
import { offresDuCombat } from "@/lib/ui/offresOpportunite";
import RappelPret from "./combat/RappelPret";
import { pretsARappeler } from "@/lib/ui/pretsTable";
import { jetonsDepuisLignes, type Point } from "@/lib/ui/planCombat";
import { deplacerJeton } from "@/lib/ui/planCombatApi";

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
}) {
  const t = useTranslations("initiative");
  const { enAttente: enAttenteSauvegardes } = useSauvegardes();
  const [combat, setCombat] = useState<CombatRow | null>(initialCombat?.combat ?? null);
  const [participants, setParticipants] = useState<CombatParticipantRow[]>(initialCombat?.participants ?? []);
  /** V4-146 (esquisse A) : les lignes de PJ porteuses d'aura, relues avec le combat. */
  const [porteursDAura, setPorteursDAura] = useState<string[]>(initialCombat?.porteursDAura ?? []);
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
  /** V3.1-184 : le dernier test de Discrétion de chaque ligne (rendu par le serveur). */
  const [discretions, setDiscretions] = useState<Record<string, api.ReponseSeCacher>>({});
  /** V4-66 : la dernière action commune jouée par ligne (Esquiver, Se désengager, Foncer, Aider). */
  const [actionsCommunes, setActionsCommunes] = useState<Record<string, api.ReponseActionCommune>>({});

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
  const relireApresOffre = () => {
    if (!combat) return;
    relire(combat.id).catch((e: unknown) => {
      console.error("Relecture après une attaque d'opportunité en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreurLecture"));
    });
  };
  /** V4-67 (esquisse A) : les actions préparées à rappeler, pendant le tour d'un ennemi de qui les tient. */
  const prets = combat ? pretsARappeler(participants, combat) : [];
  const pretUI = (r: (typeof prets)[number]) =>
    combat && actif ? (
      <RappelPret
        key={`${r.holderId}:${actif.id}:${combat.round}`}
        campaignId={campaignId}
        combatId={combat.id}
        holderId={r.holderId}
        holder={r.holder}
        cibleId={actif.id}
        cible={actif.label}
        declencheur={r.declencheur}
        action={r.action}
        onJoue={relireApresOffre}
      />
    ) : null;
  const offreUI = (o: (typeof offres)[number]) =>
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
        onRepondu={relireApresOffre}
      />
    ) : null;

  const reactionUI = (r: (typeof reactions)[number]) =>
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
        onRepondu={relireApresOffre}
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

  // ---- les combats ----

  async function choisirCombat(id: string) {
    await executer(async () => {
      const detail = await api.lireCombat(campaignId, id, t("erreurLecture"));
      setCombat(detail.combat);
      poserParticipants(detail.participants);
      setPorteursDAura(detail.porteursDAura ?? []);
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

  async function changerTour(sens: "next" | "previous") {
    if (!combat) return;
    await executer(async () => {
      const ligne = await api.changerTour(campaignId, combat.id, sens, t("erreurGeste"));
      poserCombat(ligne);
      ouvrir(participants[ligne.turn_index], combat.id);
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
    const reponse = await deplacerJeton(campaignId, combat.id, id, position, t("plan.erreurDeplacement"));
    setParticipants((prev) => prev.map((x) => (x.id === id ? { ...x, pos_x: reponse.position?.x ?? null, pos_y: reponse.position?.y ?? null } : x)));
    setPasDuPlan((n) => n + 1);
    return reponse.movement;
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

  return (
    <div className="@container flex flex-col gap-3">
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
        actions={{
          onNom: (nom) => {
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
          onTour: (sens) => void changerTour(sens),
          onFinContinuer: () => setFinRefusee(true),
          onFinTerminer: () => void terminer(),
        }}
      />

      {/* V3.1-112 : les sauvegardes demandées dans ce combat (rien tant qu'il n'y en a pas). */}
      <ListeSauvegardesMj
        campaignId={campaignId}
        demandes={demandesDuCombat(enAttenteSauvegardes, combat.id)}
        nomDeLaCible={(d) => participants.find((x) => x.id === d.target_id)?.label ?? null}
        onRepondue={() => {
          relire(combat.id).catch((e: unknown) => {
            console.error("Relecture après une sauvegarde en échec", e);
            setErreur(e instanceof Error ? e.message : t("erreurLecture"));
          });
        }}
      />

      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}

      {ajoutOuvert && <FormulaireAjout pcOptions={pcOptions} monsters={monsters} occupe={occupe} onAjouter={ajouter} />}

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

      <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("lumiereChoix")}>
        <span className="pr-1 text-xs font-bold uppercase tracking-wide text-ink-muted">{t("lumiere")}</span>
        {(
          [
            ["sunlight", "lumiereSoleil"],
            ["bright", "lumiereVive"],
            ["dim", "lumiereFaible"],
            ["dark", "lumiereTenebres"],
          ] as const
        ).map(([valeur, cle]) => (
          <button
            key={valeur}
            type="button"
            aria-pressed={combat.lighting === valeur}
            disabled={occupe}
            onClick={() => void regler(valeur)}
            className={`min-h-11 rounded-full border px-4 py-1 text-sm disabled:opacity-50 ${combat.lighting === valeur ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
          >
            {t(cle)}
          </button>
        ))}
      </div>

      {affichage === "plan" && (
        <section className="rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)]" data-testid="plan-mj">
          <PlanAvecZones campaignId={campaignId} combatId={combat.id} cle={`${combat.round}:${combat.turn_index}:${participants.length}:${pasDuPlan}:${zonesPosees}`} jetons={jetonsDepuisLignes(participants, actif?.id ?? null)} lumiere={combat.lighting} deplacables={() => true} onDeplacer={deplacerSurLePlan} retirable />
          {offres.length > 0 && <div className="mt-2 flex flex-col gap-1.5">{offres.map(offreUI)}</div>}
          {reactions.length > 0 && <div className="mt-2 flex flex-col gap-1.5">{reactions.map(reactionUI)}</div>}
          {prets.length > 0 && <div className="mt-2 flex flex-col gap-1.5">{prets.map(pretUI)}</div>}
        </section>
      )}

      <section className={`rounded-[18px] border border-edge bg-panel p-2 backdrop-blur-[var(--blur)] ${affichage === "plan" ? "hidden" : ""}`}>
        {participants.length === 0 ? (
          <p className="px-2 py-3 text-xs italic text-ink-muted">{t("aucunParticipant")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {participants.map((p) => (
              <Fragment key={p.id}>
                <LigneParticipant
                  participant={p}
                  worldSlug={worldSlug}
                  campaignId={campaignId}
                  combatId={combat.id}
                  participants={participants}
                  porteursDAura={porteursDAura}
                  profilLegendaire={profilsLegendaires[p.id]}
                  actif={actif?.id === p.id}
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
                />
                {offres.some((o) => o.reactorId === p.id) && <li className="ml-3 flex flex-col gap-1.5">{offres.filter((o) => o.reactorId === p.id).map(offreUI)}</li>}
                {reactions.some((r) => r.reactorId === p.id) && <li className="ml-3 flex flex-col gap-1.5">{reactions.filter((r) => r.reactorId === p.id).map(reactionUI)}</li>}
                {prets.some((r) => r.holderId === p.id) && <li className="ml-3 flex flex-col gap-1.5">{prets.filter((r) => r.holderId === p.id).map(pretUI)}</li>}
              </Fragment>
            ))}
          </ul>
        )}
      </section>

      <ListeCombats combats={combatsList} actifId={combat.id} onChoisir={choisirCombat} onSupprimer={setASupprimer} />
      {dialogues}
    </div>
  );
}
