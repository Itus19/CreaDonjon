"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import FeuilleDuBas from "@/components/shared/FeuilleDuBas";
import BandeFiche from "@/components/solo/BandeFiche";
import { useSoloContexte } from "@/components/solo/SoloContexte";
import ScenePanel from "@/components/solo/ScenePanel";
import IntentBar, { type PhraseAJouer, type SujetChoisi } from "@/components/solo/IntentBar";
import SujetsDeConversation from "@/components/solo/SujetsDeConversation";
import BandeauDeConduite, { type ConduiteDuPjVue } from "@/components/solo/BandeauDeConduite";
import BandeauDuTour from "@/components/solo/BandeauDuTour";
import Comptoir from "@/components/solo/Comptoir";
import EtalDesObjets from "@/components/solo/EtalDesObjets";
import ObjetsRares from "@/components/solo/ObjetsRares";
import ATaireIci from "@/components/solo/ATaireIci";
import LigneDeVoyage from "@/components/solo/LigneDeVoyage";
import type { FicheConnue } from "@/src/core/linker/recit";
import Fil from "@/components/solo/Fil";
import LieuSansRecit from "@/components/solo/LieuSansRecit";
import PastilleJet from "@/components/solo/PastilleJet";
import QuestionTirage from "@/components/solo/QuestionTirage";
import QuestionVigilant from "@/components/solo/QuestionVigilant";
import EcranDeFin from "@/components/solo/EcranDeFin";
import RecitEnCours from "@/components/solo/RecitEnCours";
import { effacerRecitFini } from "@/lib/solo/recitEnCours";
import { raconterTour } from "@/lib/ui/soloApi";
import OngletChangements from "@/components/solo/OngletChangements";
import type { TurnBudget } from "@/src/core/rules/turnBudget";
import type { EncashedTurnOutcome, FilItem, IntentBarData, NarrationTourResponse, PendingTurnResponse, QuestionVigilantSolo, RaisonSansNarration, ReponseTirageSolo, ReponseVigilantSolo, SceneView, TurnOutcome } from "@/lib/solo/types";
import BulleFlottante from "@/components/shared/BulleFlottante";
import Dropdown from "@/components/shared/Dropdown";
import { choixDepuisValeur, optionsChoix, valeurChoix, type FournisseursIaReponse } from "@/lib/ia/fournisseurs";
import { recollerFil } from "@/lib/solo/recollerFil";
import { relireAuRetour } from "@/lib/ui/relireAuRetour";
import { useSurPhraseProposee } from "@/components/solo/phraseProposee";

/**
 * V3-B2 — Les deux moitiés de l'écran solo : la scène, puis le tour.
 *
 * **V3-D1** : la scène défile, la saisie reste ancrée en bas. Sous 768 px
 * c'est la seule façon de garder le champ atteignable quand le clavier
 * virtuel monte ; au-dessus, ça évite d'aller rechercher la barre en bas
 * d'un fil qui s'allonge à chaque tour.
 *
 * **V3-D4** : le fil (`Fil.tsx`) rejoint `ScenePanel` dans la MÊME zone
 * défilante — c'est ce composant-ci qui possède le défilement automatique
 * et l'annonce `aria-live`, puisqu'il possède déjà le conteneur.
 *
 * **V3-D4 Phase 2 — `pending` n'est pas possédé par `IntentBar`.** Une
 * demande peut être honorée depuis la fiche (colonne voisine, V3-B5 Phase 2)
 * sans que `IntentBar` en soit jamais informé autrement. Elle vit dans
 * `SoloContexte` : la fiche, qui lit `/sheet`, la publie.
 *
 * **V3.2-245 — plus aucun sondage.** En solo, rien ne change sans un geste de
 * la personne qui joue. Le fil se lit à l'ouverture, après chaque geste de
 * cette colonne (`apresGeste`), quand la fiche ou le Monde le demandent
 * (`relireFil`, après un jet ou une esquisse gardée), quand un bandeau de la
 * coquille signale un geste (réaction, sauvegarde : `SoloShell`), et au retour
 * sur l'onglet. L'inventaire des gestes est dans le ticket V3.2-245.
 */

/** V3.1-223 — le libellé de l'état du fournisseur d'IA, sous la barre d'intention. */
const LIBELLE_ETAT_IA = {
  inconnu: "iaInconnue",
  repond: "iaRepond",
  aucun_fournisseur: "iaAucunFournisseur",
  sans_recit: "iaSansRecit",
  reformule: "iaReformule",
  quota: "iaQuota",
  limite: "iaLimite",
  limite_app: "iaLimiteApp",
  cle_refusee: "iaCleRefusee",
  delai: "iaDelai",
  refusee: "iaRefusee",
  inutilisable: "iaInutilisable",
  echec: "iaMuette",
} as const satisfies Record<"inconnu" | "repond" | RaisonSansNarration, string>;

/**
 * La couleur du voyant : vert, tout est branché ; orange (l'or de l'accent, pas de
 * jeton « avertissement » dans la charte), plus de tokens ou trop d'appels ; rouge,
 * un souci de branchement ; gris, rien n'est encore su.
 */
const COULEUR_ETAT_IA = {
  inconnu: "bg-ink-muted",
  repond: "bg-success",
  quota: "bg-accent",
  limite: "bg-accent",
  limite_app: "bg-accent",
  aucun_fournisseur: "bg-danger",
  sans_recit: "bg-ink-muted",
  reformule: "bg-ink-muted",
  cle_refusee: "bg-danger",
  delai: "bg-danger",
  refusee: "bg-danger",
  inutilisable: "bg-danger",
  echec: "bg-danger",
} as const satisfies Record<"inconnu" | "repond" | RaisonSansNarration, string>;

function summarizeForAnnounce(item: FilItem): string {
  switch (item.kind) {
    case "narration":
    case "opening":
      return item.text;
    case "player_action":
      return item.text;
    case "roll":
      return item.facts.join(" ");
    case "rule_application":
      return item.changes[0] ?? item.hints[0] ?? "";
    case "world_update":
      return item.note;
    case "note":
      return item.answer;
    case "quest_offer":
      return item.title;
    case "guild_board":
      return item.lieu;
    case "initiative_order":
      return `Ordre d'initiative : ${item.rangs.map((r) => r.label).join(", ")}`;
    case "opportunity_offer":
      return `${item.pnjLabel} quitte ton allonge : attaque d'opportunité ?`;
    case "ready_offer":
      return `${item.pnjLabel} déclenche ton action prête.`;
    case "event_reaction_offer":
      return item.reaction === "contresort" ? `${item.pnjLabel} lance ${item.sort ?? "un sort"} : ${item.label} ?` : `${item.pnjLabel} te frappe : ${item.label} ?`;
    case "turn_summary":
    case "combat_note":
    case "other":
      return "";
  }
}

/** V4-230 : cette personne est-elle encore de la scène, avec ou sans page ? */
const estIci = (scene: SceneView, id: string) => scene.present.some((p) => p.entityId === id) || scene.sketches.some((s) => s.id === id);

export default function SoloScreen({
  worldSlug,
  campaignId,
  entityId,
  data,
  scene,
  locations,
  candidates,
  montrerIssue: montrerIssueInitial,
  sansRecit: sansRecitInitial = false,
  iaClasse: iaClasseInitial = true,
  fichesConnues,
  rappel,
}: {
  worldSlug: string;
  campaignId: string;
  entityId: string;
  data: IntentBarData;
  scene: SceneView | null;
  locations: { id: string; name: string }[];
  candidates: { id: string; name: string }[];
  /** V3.2-20 : réglage de partie `solo_show_outcome`, lu avec la page. */
  montrerIssue: boolean;
  /** V4-225 : le cran « sans récit » de la partie, lu avec la page. Après un tour, c'est la réponse du serveur qui le dit. */
  sansRecit?: boolean;
  /** V4-25 : l'IA classe encore les phrases ambiguës (rôle complet) ; sinon la barre pose la question du test. */
  iaClasse?: boolean;
  /** V3.2-120 (ADR 0129) : les fiches de l'onglet Wiki, les seules que le récit peut lier. */
  fichesConnues?: FicheConnue[];
  /** V4-322 : « La dernière fois », sous le fil, jusqu'au premier geste de la séance. */
  rappel?: ReactNode;
}) {
  const router = useRouter();
  const t = useTranslations("solo");
  // V3.2-120 : un objet stable entre deux lectures du fil, pour que les liens ne se recalculent qu'à un nouvel index.
  const liensDuRecit = useMemo(() => (fichesConnues ? { worldSlug, fiches: fichesConnues } : null), [worldSlug, fichesConnues]);
  const { jauges, demande: pending, definirDemande: setPending, rechargerFiche, inscrireRelectureFil, definirRepereFil, definirInterlocuteur, definirHeure, deplierMonde, definirCombat, combatActif, definirEnvoiAuJeu, conversation, definirConversation, definirParlerA, sceneOuverte, basculerScene, iaClasse: iaClasseEnJeu } = useSoloContexte();
  // V3.2-20 : DD et issue des jets, visibles ou non. Changé ici, écrit dans les réglages de la partie.
  const [montrerIssue, setMontrerIssue] = useState(montrerIssueInitial);
  const [reglageErreur, setReglageErreur] = useState<string | null>(null);
  const [feuilleConsequences, setFeuilleConsequences] = useState(false);
  const [sceneView, setSceneView] = useState(scene);
  // V4-191 : la question de Vigilant posée après l'Initiative, et ce que sa réponse a fait (une ligne par fait).
  const [vigilant, setVigilant] = useState<QuestionVigilantSolo | null>(null);
  const [faitsVigilant, setFaitsVigilant] = useState<string[]>([]);
  // V3.2-230 : la phrase d'une réponse rapide de la ligne de voyage, jouée par la barre comme une action libre.
  const [texteAEnvoyer, setTexteAEnvoyer] = useState<PhraseAJouer | null>(null);
  /** V4-230 : la personne abordée par son visage : le clavier va à sa liste. */
  const [abordee, setAbordee] = useState<string | null>(null);
  const zoneDeSaisie = useRef<HTMLDivElement>(null);
  const [filItems, setFilItems] = useState<FilItem[] | null>(null);
  /** V4-64 (ADR 0151) : en combat, le compte du tour du personnage, relu avec le fil ; `null` hors combat. */
  const [tourDuPj, setTourDuPj] = useState<TurnBudget | null>(null);
  const [reactionDuPjDepensee, setReactionDuPjDepensee] = useState<boolean | undefined>(undefined);
  /** V4-114 (esquisse A) : l'ordre que suit le personnage ce tour, relu avec le fil. */
  /** V4-114 : la phrase qu'« Obéir » pose dans le champ (l'attaque de Confusion), lue par la barre comme une frappe. */
  const [texteAProposer, setTexteAProposer] = useState<{ id: number; texte: string } | null>(null);
  const proposer = useCallback((texte: string) => setTexteAProposer((avant) => ({ id: (avant?.id ?? 0) + 1, texte })), []);
  useSurPhraseProposee(proposer);
  const [conduiteDuPj, setConduiteDuPj] = useState<ConduiteDuPjVue | null>(null);
  // V3.2-14 : le PNJ qui a parlé au dernier tour (sa réplique la plus récente), pour le halo de la bande du Monde.
  const interlocuteur = useMemo(() => {
    for (let i = (filItems?.length ?? 0) - 1; i >= 0; i--) {
      const item = filItems?.[i];
      if (item?.kind === "narration") return item.npcReaction?.npcName ?? null;
    }
    return null;
  }, [filItems]);
  useEffect(() => definirInterlocuteur(interlocuteur), [interlocuteur, definirInterlocuteur]);
  const [announce, setAnnounce] = useState("");
  // V3.2-3 : l'attente et l'état du fournisseur, lus des tours eux-mêmes — aucun sondage.
  const [tourEnCours, setTourEnCours] = useState(false);
  const [narrationEtat, setNarrationEtat] = useState<"inconnu" | "repond" | RaisonSansNarration>("inconnu");
  // V4-225 : tant qu'aucun tour n'a répondu, le cran lu avec la page ; ensuite, ce que dit le dernier tour.
  const sansRecit = narrationEtat === "sans_recit" || narrationEtat === "reformule" || (narrationEtat === "inconnu" && sansRecitInitial);
  /** La phrase du fournisseur quand il a refusé le dernier tour : de quoi corriger sans ouvrir les journaux du serveur. */
  const [narrationDetail, setNarrationDetail] = useState<string | undefined>(undefined);
  // ADR 0108 : les modèles déclarés au compte, pour en changer à côté du voyant. Lus une fois.
  const [fournisseursIa, setFournisseursIa] = useState<FournisseursIaReponse | null>(null);
  /** La bulle « i » de l'état du fournisseur : la phrase complète et la réponse brute. */
  const [detailIaOuvert, setDetailIaOuvert] = useState(false);
  const fermerDetailIa = useCallback(() => setDetailIaOuvert(false), []);
  const scrollRef = useRef<HTMLDivElement>(null);
  const autoScrollRef = useRef(true);
  const lastSeqRef = useRef<number | null>(null);
  /** V3.2-244 : le fil montré, lu sans attendre un rendu, pour demander seulement la suite. */
  const filRef = useRef<FilItem[] | null>(null);
  /** V4-374 : le début du plus ancien tour montré ; 0 : rien avant. */
  const [debutDuFil, setDebutDuFil] = useState(0);
  const debutRef = useRef(0);
  const [remonte, setRemonte] = useState<"non" | "encours" | "echec">("non");
  /** V4-374 : la hauteur du fil avant d'ajouter des tours au-dessus, pour garder sous les yeux ce qu'on lisait. */
  const hauteurAvantRef = useRef<{ hauteur: number; haut: number } | null>(null);
  /** V4-322 : où s'arrêtait le fil à l'ouverture de l'écran ; le rappel s'efface dès qu'il s'allonge. */
  const [finALOuverture, setFinALOuverture] = useState<number | null>(null);

  /**
   * V3.2-244 : lit le fil ; avec `complet` faux et un fil déjà affiché, seulement
   * sa fin (`?apres=` le dernier `seq` connu), recollée à ce qu'on montre : le
   * serveur rend les éléments de `seq >= depuis` (début du dernier tour), ils
   * remplacent les nôtres de même plage. `complet` vrai : tout ce qu'on montre, pour les
   * gestes qui changent un élément plus ancien (annuler un tour, répondre à une
   * offre de quête, raconter l'ouverture, revenir de la mort). Rend le fil lu,
   * ou `null` si la lecture échoue.
   */
  async function lireFil(complet: boolean): Promise<FilItem[] | null> {
    const connus = filRef.current;
    const apres = !complet && connus && connus.length > 0 ? connus[connus.length - 1]!.seq : null;
    // V4-64 : `pj` — en combat, le fil rend aussi le compte du tour du personnage (le bandeau du tour).
    const res = await fetch(`/api/campaigns/${campaignId}/fil?pj=${entityId}${apres !== null ? `&apres=${apres}` : connus && debutRef.current > 0 ? `&depuis=${debutRef.current}` : ""}`);
    if (!res.ok) return null;
    const body = (await res.json()) as { items: FilItem[]; depuis?: number; combatId?: string | null; tourDuPj?: TurnBudget | null; reactionDuPjDepensee?: boolean; conduiteDuPj?: ConduiteDuPjVue | null };
    setTourDuPj(body.tourDuPj ?? null);
    setReactionDuPjDepensee(body.reactionDuPjDepensee);
    setConduiteDuPj(body.conduiteDuPj ?? null);
    const items = recollerFil(connus, body.items, body.depuis ?? 0, apres !== null);
    if (apres === null) {
      debutRef.current = body.depuis ?? 0;
      setDebutDuFil(debutRef.current);
    }
    filRef.current = items;
    setFilItems(items);
    if (connus === null) setFinALOuverture(items.at(-1)?.seq ?? null);
    // V4-18 : le fil porte maintenant le récit qui s'écrivait ; un récit encore en route reste affiché.
    effacerRecitFini();
    definirCombat(body.combatId ?? null, items.at(-1)?.seq ?? null);
    definirRepereFil(items.at(-1)?.seq ?? null);
    return items;
  }

  /** V4-374 : les tours d'avant, au-dessus de ceux qu'on montre ; un geste, jamais un sondage. */
  async function remonterLeFil() {
    const avant = debutRef.current;
    if (avant === 0) return;
    setRemonte("encours");
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/fil?avant=${avant}`);
      if (!res.ok) throw new Error(`Réponse ${res.status}`);
      const body = (await res.json()) as { items: FilItem[]; depuis: number };
      // Une autre partie, ou une autre lecture, est passée entre-temps : cette page n'est plus la suivante.
      if (!filRef.current || debutRef.current !== avant) return setRemonte("non");
      const el = scrollRef.current;
      hauteurAvantRef.current = el ? { hauteur: el.scrollHeight, haut: el.scrollTop } : null;
      debutRef.current = body.depuis;
      setDebutDuFil(body.depuis);
      filRef.current = [...body.items, ...filRef.current];
      setFilItems(filRef.current);
      setRemonte("non");
    } catch (e) {
      console.error("Tours plus anciens illisibles", e);
      setRemonte("echec");
    }
  }

  async function reloadCenter(complet = false) {
    const items = await lireFil(complet);
    if (!items) return;
    // La ligne du tour (V3.2-27) n'est pas annoncée : le récit qu'elle suit l'est.
    const newest = items.findLast((i) => i.kind !== "turn_summary");
    if (newest && newest.seq !== lastSeqRef.current) {
      lastSeqRef.current = newest.seq;
      setAnnounce(summarizeForAnnounce(newest));
    }
  }

  /** V3.2-27 : l'onglet « Changements » — dans la colonne Monde sur ordinateur, en feuille du bas sur téléphone. */
  function voirChangements() {
    if (window.matchMedia("(min-width: 768px)").matches) deplierMonde("changements");
    else setFeuilleConsequences(true);
  }

  /**
   * Appelé par la barre au moment d'envoyer. Rend une vérification pour le cas où
   * la réponse se perd (délai, réseau) alors que le serveur a enregistré le tour :
   * une seule lecture du fil, et seulement après un échec (docs/QUOTAS.md), qui
   * cherche, APRÈS le dernier élément connu à l'envoi, l'action ou la question
   * de ce texte exact. Un tour mécanique n'en a pas besoin : sa demande de jet,
   * publiée par la fiche, vide déjà le champ en changeant son rôle.
   */
  function suivreEnvoi(texte: string, genre: "tour" | "mj") {
    const avant = lastSeqRef.current ?? -1;
    return async () => {
      const items = await lireFil(false);
      if (!items) return false;
      return items.some(
        (i) =>
          i.seq > avant &&
          (genre === "tour" ? i.kind === "player_action" && i.text.trim() === texte : i.kind === "note" && i.question.trim() === texte)
      );
    };
  }

  /** V3-F2 : un tour de la joueuse figure au fil (le serveur retrouve lui-même lequel annuler). */
  const annulable = campaignId && (filItems ?? []).some((i) => i.kind === "player_action" || i.kind === "roll") ? { campaignId } : null;

  /**
   * La scène a changé de lieu ou de présents : depuis le panneau de scène, ou
   * (V3.2-19) parce que la narration a emmené le personnage ailleurs. Tout
   * l'écran en dépend (bandeau, Monde, présents) : `router.refresh()` est
   * justifié (docs/CABLAGE.md C5), un seul pour les deux chemins.
   */
  function apresChangementDeScene(next: SceneView) {
    setSceneView(next);
    // V4-230 : la personne n'est plus là, la conversation est finie.
    if (conversation && !estIci(next, conversation.npc.id)) definirConversation(null);
    router.refresh();
  }

  /** V3.2-20 : le jet lancé depuis la pastille est joué — la suite du tour, puis son récit, demandé à part. */
  async function apresJet(tour: EncashedTurnOutcome) {
    if (tour.time) definirHeure(tour.time);
    if (tour.scene) apresChangementDeScene(tour.scene);
    setPending(tour.chained);
    setFaitsVigilant([]);
    if (tour.vigilant) setVigilant(tour.vigilant);
    if (tour.conversation) definirConversation(tour.conversation);
    void apresGeste();
    // V3.2-20 : le dé est déjà à l'écran ; le récit arrive ensuite, avec l'attente visible du fil.
    if (!tour.record.eventId) return;
    setTourEnCours(true);
    const recit = await raconterTour(tour.record.eventId, { entityId, campaignId, worldSlug });
    setTourEnCours(false);
    setNarrationEtat(recit.narration !== null ? "repond" : (recit.sansNarration ?? "echec"));
    setNarrationDetail(recit.narration !== null ? undefined : recit.sansNarrationDetail);
    if (recit.time) definirHeure(recit.time);
    if (recit.scene) apresChangementDeScene(recit.scene);
    await apresGeste();
  }

  /** V4-191 : le choix de Vigilant est fait : la carte se ferme, les plus rapides ont joué, l'attaque reste à lancer. */
  function apresVigilant(reponse: ReponseVigilantSolo) {
    setVigilant(null);
    setFaitsVigilant(reponse.faits);
    setPending(reponse.chained);
    void apresGeste();
  }

  /** V4-197 (Chaos maîtrisé) : le dé gardé est joué, puis les PNJ qui attendaient ; la fiche relue ferme la carte. */
  function apresTirage(reponse: ReponseTirageSolo) {
    setFaitsVigilant(reponse.faits);
    void apresGeste();
  }

  /** V3.2-213, V4-18 : un récit manqué (l'ouverture) ou coupé (un tour), redemandé depuis le fil. */
  async function redemanderRecit(eventId: string) {
    setTourEnCours(true);
    const recit = await raconterTour(eventId, { entityId, campaignId, worldSlug });
    setTourEnCours(false);
    setNarrationEtat(recit.narration !== null ? "repond" : (recit.sansNarration ?? "echec"));
    setNarrationDetail(recit.narration !== null ? undefined : recit.sansNarrationDetail);
    if (recit.time) definirHeure(recit.time);
    if (recit.scene) apresChangementDeScene(recit.scene);
    await apresGeste(true); // l'ouverture, plus ancienne que le dernier tour, passe à « racontée »
  }

  /**
   * V3.2-24 : « Changer » a posé une autre demande, ou « Sans jet » a joué le tour.
   * V3.2-273 (ADR 0146) : le tour s'affiche aussitôt, le récit arrive ensuite avec l'attente visible du fil.
   */
  async function apresRejeu(reponse: TurnOutcome | PendingTurnResponse, recitAVenir: Promise<NarrationTourResponse | null>) {
    if ("pending" in reponse) {
      setPending(reponse.pending);
      await apresGeste();
      return;
    }
    setPending(null);
    if (reponse.vigilant) setVigilant(reponse.vigilant);
    if (reponse.conversation) definirConversation(reponse.conversation);
    if (reponse.narration !== null || reponse.sansNarration) {
      setNarrationEtat(reponse.narration !== null ? "repond" : (reponse.sansNarration ?? "echec"));
      setNarrationDetail(reponse.narration !== null ? undefined : reponse.sansNarrationDetail);
    }
    if (reponse.time) definirHeure(reponse.time);
    if (reponse.scene) apresChangementDeScene(reponse.scene);
    void apresGeste();
    setTourEnCours(true);
    const recit = await recitAVenir;
    setTourEnCours(false);
    if (recit === null) return;
    setNarrationEtat(recit.narration !== null ? "repond" : (recit.sansNarration ?? "echec"));
    setNarrationDetail(recit.narration !== null ? undefined : recit.sansNarrationDetail);
    if (recit.time) definirHeure(recit.time);
    if (recit.scene) apresChangementDeScene(recit.scene);
    await apresGeste();
  }

  /**
   * V3.2-20 : bascule le réglage « DD et réussites ». L'écran change tout de
   * suite ; un refus du serveur le remet comme avant et le dit. Une écriture
   * par clic, aucune lecture de plus (docs/QUOTAS.md).
   */
  async function basculerIssue() {
    const suivant = !montrerIssue;
    setMontrerIssue(suivant);
    setReglageErreur(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/table-settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ solo_show_outcome: suivant }),
      });
      if (!res.ok) throw new Error(String(res.status));
    } catch (erreur) {
      console.error("Réglage « DD et réussites » non enregistré", erreur);
      setMontrerIssue(!suivant);
      setReglageErreur(t("jet.reglageEchec"));
    }
  }

  // À terre ou non, relu de la fiche, qui lit l'état de jeu après chaque geste : la barre suit sans recharger la page.
  const aTerre = jauges ? jauges.aTerre : data.aTerre;
  const mort = jauges ? jauges.mort : data.mort;
  const donneesBarre = useMemo(() => (aTerre === data.aTerre && mort === data.mort ? data : { ...data, aTerre, mort }), [data, aTerre, mort]);

  /** ADR 0124 : la mort annulée, la fiche et le fil se relisent, comme après « Annuler ce tour » dans le fil. */
  const apresRetourDeLaMort = useCallback(() => {
    rechargerFiche();
    void reloadCenter(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rechargerFiche]);

  /** Après un geste de cette colonne : le fil ET la fiche (PV, demande). Le seul moment, avec l'ouverture, où l'écran relit (V3.2-245). */
  function apresGeste(complet = false) {
    rechargerFiche();
    return reloadCenter(complet);
  }

  useEffect(() => {
    let cancelled = false;
    filRef.current = null; // un autre jeu : on repart d'un fil entier
    async function relire() {
      if (!cancelled) await reloadCenter();
    }
    void relire();
    // V3.2-245 : aucun sondage. La fiche et le Monde demandent la relecture après leurs gestes ;
    // revenir sur l'onglet relit une fois (un geste fait ailleurs, QUOTAS Q2).
    inscrireRelectureFil(() => void relire());
    const arreter = relireAuRetour(() => void relire());
    return () => {
      cancelled = true;
      inscrireRelectureFil(null);
      arreter();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId, entityId]);

  // V4-212 : la fiche (onglet Atelier) joue une phrase par la barre, comme une action libre.
  useEffect(() => {
    definirEnvoiAuJeu((phrase) => setTexteAEnvoyer((avant) => ({ id: (avant?.id ?? 0) + 1, texte: phrase })));
    return () => definirEnvoiAuJeu(null);
  }, [definirEnvoiAuJeu]);

  /** V4-230 : un sujet choisi, ou une personne abordée, part par la barre : même envoi, même récit, mêmes refus qu'une phrase tapée. */
  const parler = useCallback((texte: string, sujet: SujetChoisi) => setTexteAEnvoyer((avant) => ({ id: (avant?.id ?? 0) + 1, texte, sujet })), []);
  useEffect(() => {
    // Un tour en route ou un jet attendu : personne à aborder pour l'instant, le bouton se retire.
    if (tourEnCours || pending !== null || mort) return;
    definirParlerA(({ id, nom }) => {
      setAbordee(id);
      parler(t("conversation.phrases.aborder", { nom }), { npcId: id, cle: null });
    });
    return () => definirParlerA(null);
  }, [definirParlerA, parler, t, tourEnCours, pending, mort]);

  function fermerLaConversation() {
    definirConversation(null);
    setAbordee(null);
    zoneDeSaisie.current?.querySelector("textarea")?.focus();
  }

  /**
   * ADR 0108 — les fournisseurs du compte, lus UNE fois à l'ouverture de
   * l'écran (docs/QUOTAS.md : une requête par chargement, aucun sondage).
   */
  useEffect(() => {
    let vivant = true;
    fetch("/api/compte/ia")
      .then(async (res) => {
        if (res.ok && vivant) setFournisseursIa((await res.json()) as FournisseursIaReponse);
      })
      .catch(() => {
        // catch-attendu : erreur reseau ; sans la liste, le menu ne s'affiche pas et le voyant reste seul.
      });
    return () => {
      vivant = false;
    };
  }, []);

  /** Change le modèle qui sert. Le voyant repart à « inconnu » : son état valait pour l'ancien modèle. */
  async function choisirModele(valeur: string) {
    const choix = choixDepuisValeur(valeur);
    if (!choix) return;
    const res = await fetch("/api/compte/ia/choix", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(choix) });
    if (!res.ok) {
      setAnnounce(t("iaChoixEchec"));
      return;
    }
    setFournisseursIa((f) => (f ? { ...f, actif: choix } : f));
    setNarrationEtat("inconnu");
    setNarrationDetail(undefined);
  }

  const optionsModeles = fournisseursIa ? optionsChoix(fournisseursIa.fournisseurs) : [];

  // Défile jusqu'en bas à chaque nouveau contenu, SAUF si le joueur a
  // remonté lire quelque chose plus haut — cas classique et
  // systématiquement raté (critère explicite du ticket).
  const suivreLeBas = useCallback(() => {
    if (autoScrollRef.current) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, []);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const avant = hauteurAvantRef.current;
    hauteurAvantRef.current = null;
    if (!el || !avant) return;
    autoScrollRef.current = false;
    el.scrollTop = avant.haut + el.scrollHeight - avant.hauteur;
  }, [filItems]);
  useEffect(suivreLeBas, [filItems, sceneView, suivreLeBas]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    autoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col gap-4">
      {/* Téléphone (V3.1-36) : la bande de jauges en ligne, et ✦ qui ouvre l'onglet « Changements » en feuille du bas (V3.2-27 : « Annuler ce tour » vit désormais au bout du dernier tour, dans le fil). */}
      <div className="flex shrink-0 items-stretch gap-2 md:hidden">
        <BandeFiche jauges={jauges} variante="ligne" />
        <button
          type="button"
          onClick={() => setFeuilleConsequences(true)}
          aria-haspopup="dialog"
          aria-label={t("consequencesOuvrir")}
          className="flex shrink-0 flex-col items-center justify-center rounded-lg border border-edge bg-panel px-3 text-accent transition-colors hover:bg-panel-raised"
        >
          <span aria-hidden="true">✦</span>
        </button>
      </div>
      {/* V3.2-214 : le changement de scène à la main, en bulle sous le bouton « Scène » du bandeau ; plus de carte qui répète le bandeau en tête du fil. */}
      {sceneView !== null && sceneOuverte && (
        <div className="absolute right-0 top-0 z-20 w-full max-w-md shadow-lg">
          <ScenePanel
            campaignId={campaignId}
            scene={sceneView}
            locations={locations}
            candidates={candidates}
            onChanged={(next) => {
              apresChangementDeScene(next);
              basculerScene(false);
            }}
            onClose={() => basculerScene(false)}
          />
        </div>
      )}
      <div ref={scrollRef} onScroll={onScroll} className="zone-defilante flex-1">
        {/* Sans scène posée, le panneau reste en tête : sans elle, le temps n'avance pas. */}
        {sansRecit && scene && <div className="mb-3"><LieuSansRecit scene={scene} /></div>}
        {sceneView === null && <ScenePanel campaignId={campaignId} scene={null} locations={locations} candidates={candidates} onChanged={apresChangementDeScene} />}
        <div className={sceneView === null ? "mt-4" : ""}>
          {debutDuFil > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="min-h-11 rounded-full border border-edge px-3 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50 md:min-h-0 md:py-1"
                disabled={remonte === "encours"}
                onClick={() => void remonterLeFil()}
              >
                {remonte === "encours" ? t("filPlusAncien.chargement") : t("filPlusAncien.bouton")}
              </button>
              {remonte === "echec" && (
                <span role="status" className="text-xs text-ink-muted">
                  {t("filPlusAncien.erreur")}
                </span>
              )}
            </div>
          )}
          <Fil
            items={filItems}
            montrerIssue={montrerIssue}
            liens={liensDuRecit}
            annulation={annulable}
            onAnnule={() => void apresGeste(true)}
            onVoirChangements={voirChangements}
            reponseQuete={campaignId ? { worldSlug, campaignId, entityId } : null}
            onQueteRepondue={(scene) => {
              void apresGeste(true);
              if (scene) apresChangementDeScene(scene);
            }}
            redemanderRecit={redemanderRecit}
            tourMuet={!tourEnCours && narrationEtat !== "inconnu" && narrationEtat !== "repond" && !sansRecit && narrationEtat !== "aucun_fournisseur"}
            sansRecit={sansRecit}
            recitAttendu={tourEnCours && !sansRecit}
          />
          {filItems !== null && !tourEnCours && filItems.at(-1)?.seq === finALOuverture && rappel}
          {/* V3.2-20 (option C) : le jet demandé se lance d'ici, sous la phrase du joueur.
              La clé remet la pastille à zéro quand une demande en remplace une autre (dégâts après une attaque),
              et V4-119 quand un dé lancé depuis la fiche ou l'outil attend « Relancer » ou « Garder ». */}
          {vigilant && (
            <div className="mt-2 flex flex-col items-stretch gap-2">
              <QuestionVigilant campaignId={campaignId} question={vigilant} onRepondu={apresVigilant} />
            </div>
          )}
          {/* V4-197 (Chaos maîtrisé, esquisse solo A) : deux tirages attendent un choix, lus dans l'état de jeu de la fiche. */}
          {jauges?.tirageAuChoix && (
            <div className="mt-2 flex flex-col items-stretch gap-2">
              <QuestionTirage campaignId={campaignId} choix={jauges.tirageAuChoix} onRepondu={apresTirage} />
            </div>
          )}
          {faitsVigilant.length > 0 && (
            <div className="mt-2 flex flex-col gap-1 text-sm text-ink-muted" role="status">
              {faitsVigilant.map((fait, i) => (
                <p key={i}>{fait}</p>
              ))}
            </div>
          )}
          {pending && (
            <div className="mt-2 flex flex-col items-stretch gap-2">
              {pending.player_action_text && <p className="max-w-[85%] self-end rounded-lg rounded-br-sm border border-players bg-panel-raised px-3 py-1 text-sm text-ink">{pending.player_action_text}</p>}
              <PastilleJet
                key={`${pending.kind}:${pending.action_id}:${pending.player_action_text}:${pending.inspiration_offer ? "inspiration" : ""}`}
                demande={pending}
                montrerIssue={montrerIssue}
                entityId={entityId}
                campaignId={campaignId}
                worldSlug={worldSlug}
                actions={data.catalog.actions}
                onEncaisse={(tour) => void apresJet(tour)}
                onRejoue={(reponse, recit) => void apresRejeu(reponse, recit)}
                bloquee={vigilant !== null || jauges?.tirageAuChoix !== undefined}
              />
            </div>
          )}
          <RecitEnCours onAvance={suivreLeBas} />
          {/* V3.2-3 : pendant que le modèle écrit (10 à 20 s en local), le fil montre qu'il
              se passe quelque chose, au lieu de rester figé. `prefers-reduced-motion` est
              déjà traité dans tokens.css : rien à réimplémenter ici (docs/CHARTE-UI.md §4). */}
          {tourEnCours && (
            <p className="mt-2 flex max-w-[85%] items-center gap-1 self-start rounded-lg rounded-bl-sm border border-edge bg-panel-raised px-3 py-2" aria-label={t("enCours")}>
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-muted" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-muted [animation-delay:200ms]" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink-muted [animation-delay:400ms]" />
            </p>
          )}
        </div>
      </div>
      {/* Region discrete : annonce chaque nouveau tour sans deplacer le
          focus — seul ecran du produit ou du contenu arrive sans action de
          l'utilisateur (critere F-08 de l'audit). */}
      <div aria-live="polite" className="sr-only">
        {announce}
      </div>
      {/* ADR 0124 : mort, la partie laisse place à l'écran de fin ; revenir avant le coup fatal la rend. */}
      {mort && <EcranDeFin campaignId={campaignId} onRevenu={apresRetourDeLaMort} />}
      {/* Le fil défile dans son propre conteneur au-dessus : la barre ne le
          recouvre jamais, elle n'a donc pas besoin d'un fond (il dessinait une
          bande sombre au-dessus du cadre de saisie). */}
      <div ref={zoneDeSaisie} className="sticky bottom-0 shrink-0 pb-1 pt-1">
        {/* V4-114 (esquisse A) : l'ordre que suit le personnage ce tour, et « Obéir ». */}
        <BandeauDeConduite
          conduite={pending !== null || mort ? null : conduiteDuPj}
          occupe={tourEnCours || pending !== null}
          onObeir={({ phrase, jouer }) =>
            jouer ? setTexteAEnvoyer((avant) => ({ id: (avant?.id ?? 0) + 1, texte: phrase })) : setTexteAProposer((avant) => ({ id: (avant?.id ?? 0) + 1, texte: phrase }))
          }
        />
        {/* V4-64 (ADR 0151) : en combat, ce qui reste du tour et « Finir le tour ». */}
        <BandeauDuTour
          tour={pending !== null || mort ? null : tourDuPj}
          reactionDepensee={reactionDuPjDepensee}
          vitesseMetres={donneesBarre.actor.vitesseMetres}
          occupe={tourEnCours || pending !== null}
          onFinir={() => setTexteAEnvoyer((avant) => ({ id: (avant?.id ?? 0) + 1, texte: t("bandeauTour.phraseFin") }))}
        />
        {/* V4-347 : ce qu'il sait et ne peut pas dire tout haut dans cette ville. */}
        <ATaireIci sujets={mort ? undefined : sceneView?.aTaire} />
        {/* V3.2-230 : pendant un voyage, où l'on en est et trois réponses rapides. */}
        <LigneDeVoyage
          voyage={sceneView?.voyage}
          occupe={tourEnCours || pending !== null}
          onEnvoyer={(texte) => setTexteAEnvoyer((avant) => ({ id: (avant?.id ?? 0) + 1, texte }))}
        />
        {/* V4-86 (esquisse A) : devant un marché, les denrées en gros, et ce qu'on sait des prix ailleurs. */}
        <Comptoir
          comptoir={pending !== null || mort ? undefined : donneesBarre.trade.comptoir}
          occupe={tourEnCours}
          onProposer={proposer}
        />
        {/* V4-409 (esquisse B du butin) : à un marché ou dans un atelier, les pièces des artisans, une carte chacune. */}
        <EtalDesObjets worldSlug={worldSlug} etal={pending !== null || mort ? undefined : donneesBarre.trade.etal} occupe={tourEnCours} onProposer={proposer} />
        <ObjetsRares
          vue={pending !== null || mort ? undefined : donneesBarre.trade.objetsRares}
          occupe={tourEnCours}
          onProposer={(texte) => setTexteAProposer((avant) => ({ id: (avant?.id ?? 0) + 1, texte }))}
        />
        {/* V4-230 (esquisse A) : parler à un présent. Un jet demandé ou un combat prend la place ; la liste revient ensuite. */}
        {conversation && pending === null && !mort && combatActif === null && (
          <SujetsDeConversation
            conversation={conversation}
            worldSlug={worldSlug}
            occupe={tourEnCours}
            prendreLeFocus={abordee === conversation.npc.id}
            onChoisir={({ cle, libelle, etat }) => parler(t(`conversation.phrases.${etat}`, { nom: conversation.npc.nom, sujet: libelle }), { npcId: conversation.npc.id, cle })}
            onFermer={fermerLaConversation}
          />
        )}
        <IntentBar
          texteAEnvoyer={texteAEnvoyer}
          texteAProposer={texteAProposer}
          worldSlug={worldSlug}
          campaignId={campaignId}
          entityId={entityId}
          data={donneesBarre}
          pending={pending}
          onPendingChange={setPending}
          onActed={apresGeste}
          onSceneMoved={apresChangementDeScene}
          onVigilant={setVigilant}
          onConversation={definirConversation}
          onEnCours={setTourEnCours}
          onNarration={(raison, detail) => {
            setNarrationEtat(raison ?? "repond");
            setNarrationDetail(detail);
          }}
          suivreEnvoi={suivreEnvoi}
          montrerIssue={montrerIssue}
          moteurDemande={campaignId !== null && !(iaClasseEnJeu ?? iaClasseInitial)}
          etatIa={
            /* V3.2-3 : l'état du fournisseur, lu du dernier tour joué, avec sa raison (V3.1-223) :
               vert s'il a raconté, orange si le quota ou la limite est atteint, rouge pour un
               souci de branchement, gris tant qu'aucun tour n'a été joué. Aucun appel n'est
               fait pour l'allumer : un sondage coûterait une requête par tic (QUOTAS).
               Forme courte sur la ligne (elle tient sans retour à la ligne, même sur
               téléphone) ; la phrase complète et la réponse du fournisseur derrière « i ». */
            <span className="relative flex min-w-0 items-center gap-1.5 text-ink-muted">
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${COULEUR_ETAT_IA[narrationEtat]}`} />
              <span className="min-w-0 truncate">{t(`iaCourt.${narrationEtat}`)}</span>
              {narrationEtat !== "inconnu" && narrationEtat !== "repond" && (
                <>
                  <button
                    type="button"
                    onClick={() => setDetailIaOuvert((v) => !v)}
                    aria-expanded={detailIaOuvert}
                    aria-haspopup="dialog"
                    aria-label={t("iaDetailOuvrir")}
                    className="relative grid h-4 w-4 shrink-0 place-items-center rounded-full border border-edge-strong font-mono text-xs leading-none text-ink-soft transition-colors hover:bg-panel-raised before:absolute before:-inset-1 before:content-['']"
                  >
                    i
                  </button>
                  <BulleFlottante ouverte={detailIaOuvert} onFermer={fermerDetailIa} alignement="debut" aria-label={t("iaDetailOuvrir")}>
                    <p className="text-ink-soft">{t(LIBELLE_ETAT_IA[narrationEtat])}</p>
                    {narrationDetail && <p className="mt-2 break-words font-mono text-xs text-ink-muted">{t("iaDetailFournisseur", { detail: narrationDetail })}</p>}
                  </BulleFlottante>
                </>
              )}
            </span>
          }
          choixModele={
            <span className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void basculerIssue()}
                aria-pressed={montrerIssue}
                title={reglageErreur ?? t("jet.reglageTitre")}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-xs transition-colors hover:bg-panel-raised ${reglageErreur ? "border-danger text-danger" : montrerIssue ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
              >
                {t("jet.reglage")} : {t(montrerIssue ? "jet.reglageAffiches" : "jet.reglageMasques")}
              </button>
            {optionsModeles.length > 0 && (
              <Dropdown
                size="sm"
                className="max-w-[10rem] shrink-0"
                aria-label={t("iaChoixModele")}
                value={fournisseursIa?.actif ? valeurChoix(fournisseursIa.actif) : ""}
                options={optionsModeles}
                onChange={(v) => void choisirModele(v)}
              />
            )}
            </span>
          }
        />
      </div>
      {feuilleConsequences && (
        <FeuilleDuBas titre={t("consequencesTitre")} titreVisible onFermer={() => setFeuilleConsequences(false)}>
          <div className="pb-2">
            <OngletChangements campaignId={campaignId} />
          </div>
        </FeuilleDuBas>
      )}
    </div>
  );
}
