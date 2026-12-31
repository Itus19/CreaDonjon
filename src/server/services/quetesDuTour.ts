import "server-only";
import { ref, type Ref } from "@/src/core/plume/fait";
import { hautFaitDUneAffaire } from "@/src/server/services/hautsFaitsDObjet";
import { dire } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { contientParole } from "@/src/core/ai/npcAddressed";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { estDejouee, meneursDe } from "@/src/core/intrigues/contact";
import type { IntrigueState } from "@/src/core/intrigues/progress";
import type { Destiny } from "@/src/core/intrigues/settings";
import { axesDepuisJson } from "@/src/core/psyche/perception";
import { dispositionEnvers, type Disposition } from "@/src/core/psyche/disposition";
import { aQuiParle, aUnPanneau, chercheSousLeManteau, confierait, demandeDuTravail, litUnPanneau, offreDuTour, seLitSousLeManteau, tirerQueteLibre, afficheNommee, veutSInscrire, type MondeDeLaQuete } from "@/src/core/rules/quetesDuTour";
import { ecouteDe, peutLuiParler, saisitSesParoles, type Ecoute } from "@/src/core/rules/barriereDeLaLangue";
import { pageDesLangues } from "@/src/core/rules/langues";
import type { SceneState } from "@/src/core/rules/scene";
import type { ObjetFait } from "@/src/core/butin/recette";
import { provenanceDeLaVille } from "@/src/core/butin/provenance";
import { recompenseEnObjet } from "@/src/core/butin/sources";
import { nomAssemble } from "@/src/i18n/butinFr";
import { COIN_VALUE_CP } from "@/src/core/rules/currency";
import { auRegistre, type ChangementDePlaque } from "@/src/core/rules/registreDeGuilde";
import { avisDuComptoir, estUnRefus, PART_DE_LA_CAUTION, RANGS, type AvisDuComptoir, type JeuDeRangs, type Rang } from "@/src/core/rules/rangs";
import { pourLeComptoir } from "@/src/core/rules/compagnie";
import { langueDuLieu } from "@/src/core/rules/sceneLife";
import { SeededRng } from "@/src/core/dice/rng";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { givenName } from "@/src/core/worldgen/history/lineages";
import { COMPAGNIES_FR } from "@/src/i18n/compagniesFr";
import { SERVICES_SRD } from "@/src/core/rules/servicesSrd";
import { niveauIci } from "@/src/core/rules/donjonsEtat";
import type { Affiche } from "@/src/core/rules/tableauDeQuetes";
import { formatCpFr } from "@/src/i18n/fr";
import type { VueDuTableau } from "@/src/i18n/guildeFr";
import { avisEnMots, GUILDE_FR, nomDuRang } from "@/src/i18n/tableauFr";
import { choisirLesFils, filsProches, noterMontre, retirerLeFait, type ContexteDuTamis, type FilsDeLaScene } from "@/src/core/rules/tamisDuPresent";
import { amitieDansLaScene } from "@/src/core/rules/sceneLife";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { etapesConstatees, objetsPresentsDansLeSac, offresDeLaSeance, offresEnAttente, seCocheALaMain, type ContexteDEtape } from "@/src/core/rules/soloQuests";
import type { QuestBlockData, QuestCheck } from "@/src/core/schemas/blocks/quest";
import { zIntrigueBlockData } from "@/src/core/schemas/blocks/intrigue";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import type { ThreatState } from "@/src/core/threats/threats";
import { apprendreLesNouvelles, type NouvelleQuIlPorterait } from "@/src/core/worldgen/nouvelles";
import { listBlocksByTypesForEntities, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listRuntimeStatesForCampaign } from "@/src/server/repos/runtimeState";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { listJournalDesQuetes } from "@/src/server/repos/sessions";
import { absentsDontParler } from "@/src/server/services/absents";
import { readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { contrecarrerIntrigueDeQuete, demanderDeLAide, lierLIntrigue } from "@/src/server/services/intrigues";
import { demanderDeLAideContreUneMenace, lierLaMenace, lireLaPrime, menacesDesBlocs } from "@/src/server/services/menaces";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { bouger, lireLaBourse } from "@/src/server/services/maisonDuPersonnage";
import { laMaisonIci, lireLeTableau, pageDeLaVille, panneauSansMaison, type MaisonIci, type PanneauSansMaison } from "@/src/server/services/tableauDeGuilde";
import { cocherDansLaQuete, ecrireEvenement, estLeMjDeLaPartie, journal, lireLesQuetes, offrirQuete, type BlocDeQuete, type OffreAffichee, type OffreDeQuete } from "@/src/server/services/soloQuests";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { knownAsByTarget, resolveMoveTargets } from "@/src/server/services/turnContext";
import { buildViewerForWorld } from "@/src/server/services/visibility";

type TypedClient = SupabaseClient<Database>;

export interface ParamsQuetesDuTour {
  worldId: string;
  campaignId: string;
  sessionId: string;
  /** Le tour joué. */
  eventId: string;
  playerEntityId: string;
  callerId: string;
  /** La phrase de la personne qui joue. */
  text: string;
  /** Le détail journalisé du tour : l'échange, la cible du jet. */
  detail: Record<string, unknown>;
  /** Le personnage vient d'entrer dans cette pièce ou ce lieu. */
  entre: boolean;
  /** Une offre peut se poser : ni à terre, ni pendant la réponse à une autre. */
  offrir: boolean;
}

export interface QuetesDuTour {
  faits: string[];
  /** Une étape est cochée : la colonne Quêtes se relit. */
  sceneARelire: boolean;
  /** Quelqu'un vient de confier une tâche : c'est ce qu'on dit ce tour, rien d'autre. */
  offre: boolean;
}

interface Personne {
  id: string;
  name: string;
}
type Quete = { bloc: BlocDeQuete; data: QuestBlockData; titre: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * V4-24 (ADR 0148, points 1 et 8) — Les quêtes du tour, décidées avant le récit :
 * les étapes que les faits de ce tour cochent, puis ce qu'on offre au personnage
 * (`src/core/rules/quetesDuTour.ts`). Tout est écrit pendant le tour : « Annuler
 * ce tour » le défait. Un échec d'une moitié n'ôte rien à l'autre.
 *
 * Coût (docs/QUOTAS.md), à chaque tour : la campagne, la scène, les quêtes du
 * monde. Avec une étape à vérifier : une lecture par sorte de fait (le sac, les
 * morts, les affaires de la ville). Quand le personnage parle à quelqu'un :
 * les noms, les attitudes, les réglages et les affaires de la ville ; le journal
 * seulement si cette personne porte une quête ou qu'on demande du travail. Une
 * quête à tirer lit les gens et les lieux autour. Le tamis du présent (V4-222) ne lit
 * que la scène déjà là ; un fil montré ajoute la graine et l'écriture de la scène,
 * trois fois par jour de jeu au plus, et une demande d'aide les lectures d'une offre. Remplace les écritures que le
 * récit structuré provoquait après coup. Lire un tableau de la guilde
 * (V4-353) : voir `lireLeTableau`.
 */
export async function quetesDuTour(supabase: TypedClient, p: ParamsQuetesDuTour): Promise<QuetesDuTour> {
  const out: QuetesDuTour = { faits: [], sceneARelire: false, offre: false };
  if (!(await estLeMjDeLaPartie(supabase, p.campaignId, p.callerId))) return out;
  const [scene, quetes] = await Promise.all([getSceneState(supabase, p.campaignId), lireLesQuetes(supabase, p.worldId)]);
  if (!scene) return out;
  const gens = uneFois(() => lireLesGens(supabase, p, scene));
  const affaires = uneFois(() => lireLesAffaires(supabase, p.worldId));

  for (const quete of quetes.filter((q) => q.data.state === "in_progress")) {
    try {
      const ids = etapesConstatees(quete.data, await faitsDuTour(supabase, p, { scene, quete, gens, affaires }));
      if (ids.length === 0) continue;
      const cochee = await cocher(supabase, { ...p, actor: "system", quete, ids });
      if (!cochee.ok) {
        console.warn(`Étape de quête non cochée (${cochee.raison})`);
        continue;
      }
      out.faits.push(cochee.fait, ...(cochee.suites ?? []));
      out.sceneARelire = true;
    } catch (erreur) {
      console.error("Étapes de quête impossibles à constater", quete.bloc.id, erreur);
    }
  }

  if (p.offrir && !scene.activeCombatId) {
    try {
      const offre = await offrirCeTour(supabase, p, { scene, quetes, gens, affaires });
      // V4-222 : quand personne n'a rien confié, une histoire du monde peut venir au-devant du personnage.
      const dit = offre ?? (await laisserVenirUnFil(supabase, p, { scene, quetes, gens, affaires }));
      if (dit) {
        out.faits.push(...(dit.avant ?? []), dit.fait);
        out.offre = dit.posee;
      }
    } catch (erreur) {
      console.error("Offre de quête du tour impossible", erreur);
    }
  }
  return out;
}

/** Une lecture faite au plus une fois, et seulement si quelqu'un la demande. */
function uneFois<T>(lire: () => Promise<T>): () => Promise<T> {
  let promesse: Promise<T> | null = null;
  return () => (promesse ??= lire());
}

/** Coche, remet la récompense ; et la quête née d'une intrigue ou d'une menace, réussie, la déjoue (V3.2-112). */
async function cocher(supabase: TypedClient, p: { worldId: string; campaignId: string; sessionId: string; callerId: string; playerEntityId: string; actor: "system" | "player"; quete: Quete; ids: readonly string[] }) {
  const cochee = await cocherDansLaQuete(supabase, { ...p, objectiveIds: p.ids });
  if (cochee.ok && cochee.reussie) {
    try {
      const close = await contrecarrerIntrigueDeQuete(supabase, { campaignId: p.campaignId, worldId: p.worldId, callerId: p.callerId, questBlockId: p.quete.bloc.id, sessionId: p.sessionId });
      // V4-410 : ce que porte le personnage retient l'affaire close.
      const exploit = close ? await hautFaitDUneAffaire(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: p.playerEntityId, titre: p.quete.titre }) : [];
      if (exploit.length > 0) return { ...cochee, suites: [...(cochee.suites ?? []), ...exploit] };
    } catch (erreur) {
      console.error("Affaire liée à la quête impossible à déjouer", erreur);
    }
  }
  return cochee;
}

// ——— Ce que le tour a fait ———

/** Les gens de la pièce, sous le nom que le personnage leur connaît. */
async function lireLesGens(supabase: TypedClient, p: ParamsQuetesDuTour, scene: SceneState): Promise<Personne[]> {
  const ids = presentsIci(scene).flatMap((x) => (x.entityId === p.playerEntityId ? [] : [x.entityId]));
  const [fiches, surnoms] = ids.length === 0 ? [[], new Map<string, string>()] : await Promise.all([listEntitiesByIds(supabase, ids), knownAsByTarget(supabase, p.playerEntityId)]);
  return [...fiches.map((e) => ({ id: e.id, name: surnoms.get(e.id) ?? e.name })), ...esquissesIci(scene).map((s) => ({ id: s.id, name: s.name }))];
}

async function lireLesAffaires(supabase: TypedClient, worldId: string): Promise<{ intrigues: IntrigueState[]; menaces: ThreatState[] }> {
  const blocs = await listBlocksOfTypeForWorld(supabase, worldId, ["intrigue", "threat"]);
  return { intrigues: blocs.flatMap((b) => (b.block_type === "intrigue" ? (zIntrigueBlockData.safeParse(b.data).data ?? []) : [])), menaces: menacesDesBlocs(blocs).map((m) => m.state) };
}

/** La cible que porte le journal du tour (« entity:<id> », « sketch:<id> » ou l'id seul). */
function cibleDuTour(detail: Record<string, unknown>): string | null {
  const id = (detail.intent as { target_id?: unknown } | undefined)?.target_id;
  return typeof id === "string" ? id.replace(/^(?:entity|sketch):/, "") : null;
}

async function morts(supabase: TypedClient, campaignId: string, ids: readonly string[]): Promise<Set<string>> {
  const reels = [...new Set(ids)].filter((id) => UUID.test(id));
  if (reels.length === 0) return new Set();
  const etats = await listRuntimeStatesForCampaign(supabase, { campaignId, entityIds: reels });
  return new Set(etats.flatMap((e) => ((zRuntimeState.safeParse(e.state).data?.death_saves.fail ?? 0) >= 3 ? [e.entity_id] : [])));
}

/** Seulement ce que les étapes ouvertes de cette quête demandent de savoir. */
async function faitsDuTour(
  supabase: TypedClient,
  p: ParamsQuetesDuTour,
  t: { scene: SceneState; quete: Quete; gens: () => Promise<Personne[]>; affaires: () => ReturnType<typeof lireLesAffaires> }
): Promise<ContexteDEtape> {
  const checks = t.quete.data.objectives.flatMap((o) => (o.done || !o.check ? [] : [o.check]));
  const de = <K extends QuestCheck["kind"]>(kind: K) => checks.filter((c): c is Extract<QuestCheck, { kind: K }> => c.kind === kind);
  const echange = p.detail.trade as { direction?: unknown; status?: unknown; label?: unknown } | undefined;
  const donne = echange?.direction === "give" && echange.status === "settled" && typeof echange.label === "string" ? echange.label : null;
  const parle = de("talked_to").length > 0;
  const donQuiCompte = donne !== null && (de("item_given").length > 0 || de("have_item").length > 0);
  const presents = parle || donQuiCompte ? await t.gens() : [];
  const cible = cibleDuTour(p.detail);
  // Un don vise la personne nommée, sinon la seule présente.
  const aQui = donQuiCompte ? (presents.find((x) => x.id === cible)?.id ?? aQuiParle(p.text, presents) ?? (presents.length === 1 ? presents[0]!.id : null)) : null;
  const vise = parle ? presents.find((x) => x.id === aQuiParle(p.text, presents, cible)) : undefined;
  // V4-378 : sans langue commune, on ne lui a pas parlé.
  const interlocuteur = vise && peutLuiParler((await ecoutesDe(supabase, p, t.scene, [vise])).get(vise.id) ?? null) ? vise.id : null;

  const [affaires, objets] = await Promise.all([
    de("intrigue_foiled").length > 0 || de("threat_destroyed").length > 0 ? t.affaires() : { intrigues: [], menaces: [] },
    de("have_item").length > 0 ? objetsDuSac(supabase, p.playerEntityId) : [],
  ]);
  const suivies = affaires.intrigues.filter((i) => de("intrigue_foiled").some((c) => c.seed === i.seed));
  const disparus = await morts(supabase, p.campaignId, [...de("npc_dead").map((c) => c.entity_id), ...suivies.flatMap(meneursDe)]);
  const sousTerre = niveauIci(t.scene);
  return {
    objets,
    morts: disparus,
    // Le lieu exact : une ville qui le contient n'est pas déduite.
    lieux: [t.scene.locationId],
    // Un convoi mené, une foire gardée se constatent à l'échelle de la ville.
    ville: pageDeLaVille(t.scene),
    ...(sousTerre ? { niveau: sousTerre } : {}),
    jour: t.scene.time.day,
    pertesDesBandes: t.scene.faitsQuiPesent ?? [],
    parleA: new Set([interlocuteur, aQui].filter((x): x is string => x !== null)),
    dons: donne !== null && aQui !== null ? [{ objet: donne, a: aQui }] : [],
    menacesDetruites: new Set(affaires.menaces.filter((m) => m.status === "destroyed").map((m) => m.seed)),
    intriguesDejouees: new Set(suivies.filter((i) => estDejouee(i, disparus)).map((i) => i.seed)),
  };
}

async function objetsDuSac(supabase: TypedClient, entityId: string): Promise<string[]> {
  const sac = await readInventorySnapshot(supabase, entityId);
  const fiches = (sac?.items ?? []).flatMap((i) => ("ref" in i && i.ref.kind === "entity" ? [i.ref.id] : []));
  const noms = new Map((fiches.length > 0 ? await listEntitiesByIds(supabase, fiches) : []).map((e) => [e.id, e.name]));
  return objetsPresentsDansLeSac(sac, noms);
}

// ——— Ce qu'on offre ———

interface Tablee {
  scene: SceneState;
  quetes: readonly Quete[];
  gens: () => Promise<Personne[]>;
  affaires: () => ReturnType<typeof lireLesAffaires>;
}
type Dit = { fait: string; posee: boolean; /** Ce qui se dit d'abord : la liste du tableau, l'avis du comptoir. */ avant?: string[] };

const poser = (supabase: TypedClient, p: ParamsQuetesDuTour, offre: OffreDeQuete, nomDuDonneur?: string, affiche?: OffreAffichee) =>
  offrirQuete(supabase, { worldId: p.worldId, campaignId: p.campaignId, sessionId: p.sessionId, sessionEventId: p.eventId, callerId: p.callerId, playerEntityId: p.playerEntityId, offre, ...(nomDuDonneur ? { nomDuDonneur } : {}), ...(affiche ? { affiche } : {}) });

async function offrirCeTour(supabase: TypedClient, p: ParamsQuetesDuTour, t: Tablee): Promise<Dit | null> {
  if (veutSInscrire(p.text)) return sInscrire(supabase, p, t.scene);
  if (litUnPanneau(p.text)) return lireLePanneau(supabase, p, t);
  const { scene } = t;
  const parole = contientParole(p.text) || demandeDuTravail(p.text);
  // Un tour sans parole ni arrivée ne fait venir personne : rien de plus à lire.
  if (!parole && !p.entre) return null;
  const presents = scene.voyage ? [] : await t.gens();
  const adresseId = parole ? aQuiParle(p.text, presents, cibleDuTour(p.detail)) : null;
  if (presents.length > 0) {
    const [reglages, dispositionDe] = await Promise.all([lireLesReglages(supabase, p), lireLesDispositions(supabase, p, scene, presents)]);
    const vise = presents.find((x) => x.id === adresseId);
    // V4-378 : sans langue commune, personne ne confie de tâche ; `direLaParole` dit ce qu'il en reste.
    const adresse = vise && peutLuiParler((await ecoutesDe(supabase, p, scene, [vise])).get(vise.id) ?? null) ? vise : undefined;
    const dit = adresse ? await laPersonneOffre(supabase, p, t, { presents, dispositionDe, adresse, destiny: reglages.solo_destiny }) : null;
    if (dit) return dit;
  }
  // En arrivant là où l'on affiche, la prime de la ville saute aux yeux ; où la guilde tient le tableau, elle passe par lui.
  return p.entre && (await panneauIci(supabase, scene)) && !(await laMaisonIci(supabase, scene, p.worldId)) ? prime(supabase, p, t) : null;
}

/** Ce qui passe avec chacun. Une lecture de fiches, dans un monde qui a plusieurs langues seulement. */
async function ecoutesDe(supabase: TypedClient, p: ParamsQuetesDuTour, scene: SceneState, qui: readonly Personne[]): Promise<Map<string, Ecoute | null>> {
  if (!pageDesLangues(scene)) return new Map();
  const ids = qui.map((x) => x.id).filter((id) => UUID.test(id));
  const fiches = ids.length > 0 ? await listBlocksByTypesForEntities(supabase, ids, ["statblock"]) : [];
  return new Map(qui.map((x) => [x.id, ecouteDe(scene, p.playerEntityId, { id: x.id, langues: zStatblockBlockData.safeParse(fiches.find((b) => b.entity_id === x.id)?.data).data?.languages })]));
}

const lireLesReglages = (supabase: TypedClient, p: ParamsQuetesDuTour) => getCampaignTableSettingsRaw(supabase, p.campaignId).then(parseTableSettings);

/** Ce que chacun ressent pour le personnage, l'humeur de la scène comprise. */
async function lireLesDispositions(supabase: TypedClient, p: ParamsQuetesDuTour, scene: SceneState, qui: readonly Personne[]): Promise<(id: string) => Disposition> {
  const attitudes = await listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: qui.map((x) => x.id).filter((id) => UUID.test(id)), targetEntityId: p.playerEntityId });
  return (id) => {
    const ressenti = axesDepuisJson(attitudes.find((a) => a.source_entity_id === id)?.axes) ?? {};
    const amitie = amitieDansLaScene(scene, id, ressenti.friendship_hostility ?? null);
    return dispositionEnvers(amitie === null ? ressenti : { ...ressenti, friendship_hostility: amitie });
  };
}

async function laPersonneOffre(
  supabase: TypedClient,
  p: ParamsQuetesDuTour,
  t: Tablee,
  g: { presents: Personne[]; adresse: Personne; dispositionDe: (id: string) => Disposition; destiny: Destiny }
): Promise<Dit | null> {
  const { adresse } = g;
  const demande = demandeDuTravail(p.text);
  const offre = await decider(supabase, p, t, adresse, g.dispositionDe(adresse.id));
  if (offre?.kind === "wiki") {
    const res = await poser(supabase, p, { kind: "existante", blockId: offre.blockId }, adresse.name);
    if (res.ok) return { fait: faitDOffre(ref(adresse.id, adresse.name), res), posee: true };
    console.warn(`Quête du wiki non offerte (${res.raison})`);
  }

  // Une intrigue ou une menace : on demande de l'aide quand le personnage lui parle. De soi-même, c'est le tamis du présent qui l'amène.
  if (g.destiny !== "anonymous" && confierait(g.dispositionDe(adresse.id), demande)) {
    const aide = await demanderSonAide(supabase, p, g.destiny, [adresse], await t.affaires());
    if (aide) return aide;
  }

  if (!offre || offre.kind === "wiki") return null;
  if (offre.kind === "rien") {
    const acteur = ref(adresse.id, adresse.name);
    if (offre.raison === "refuse") return { fait: dire({ sorte: "refus_de_confier", acteur }), posee: false };
    const moyen = { cle: "", nom: offre.title ?? "" };
    return { fait: dire(offre.raison === "deja" ? { sorte: "quete_en_attente", moyen } : { sorte: "tache_a_finir", acteur, moyen }), posee: false };
  }
  const [graine, monde] = await Promise.all([readGameSeed(supabase, p.campaignId), autourDIci(supabase, p, t.scene, g.presents)]);
  const libre = tirerQueteLibre({ graine, cle: `jour-${t.scene.time.day}`, donneur: adresse, monde, titresConnus: t.quetes.map((q) => q.titre) });
  const res = libre ? await poser(supabase, p, { kind: "nouvelle", quete: { giverId: adresse.id, title: libre.title, objectives: libre.objectives, stakes: libre.stakes } }, adresse.name) : null;
  if (res?.ok) return { fait: faitDOffre(ref(adresse.id, adresse.name), res), posee: true };
  if (res) console.warn(`Petite quête non offerte (${res.raison})`);
  return demande ? { fait: dire({ sorte: "rien_a_confier", acteur: ref(adresse.id, adresse.name) }), posee: false } : null;
}

/** Quelqu'un confie une tâche : aucune somme, le moteur la garde secrète. */
const faitDOffre = (acteur: Ref, q: { title: string; etapes: readonly string[] }) => dire({ sorte: "quete_offerte", acteur, moyen: { cle: "", nom: q.title }, texte: q.etapes.join(" ; ") });
const faitDAnnonce = (q: { title: string; etapes: readonly string[] }) => dire({ sorte: "annonce_lue", moyen: { cle: "", nom: q.title }, texte: q.etapes.join(" ; ") });

/** La demande d'aide de quelqu'un que touche une intrigue ou une menace, avec la carte de sa quête. */
async function demanderSonAide(supabase: TypedClient, p: ParamsQuetesDuTour, destiny: Destiny, presents: readonly Personne[], affaires: Awaited<ReturnType<typeof lireLesAffaires>>): Promise<Dit | null> {
  const commun = { worldId: p.worldId, campaignId: p.campaignId, sessionId: p.sessionId, sessionEventId: p.eventId, callerId: p.callerId, playerEntityId: p.playerEntityId, destiny, presents };
  const aide = (await demanderDeLAide(supabase, { ...commun, intrigues: affaires.intrigues })) ?? (await demanderDeLAideContreUneMenace(supabase, { ...commun, menaces: affaires.menaces }));
  return aide?.donneur ? { fait: faitDOffre(ref("", aide.donneur), aide), posee: true } : null;
}

// ——— Le tamis du présent ———

/**
 * V4-222 (`specs/vie-du-monde.md` §17) — Une histoire du monde se présente :
 * une rumeur, un détail ou un événement de la ville, ou quelqu'un que l'affaire
 * touche et qui demande de l'aide. Le noyau choisit parmi les faits que la
 * semaine a laissés dans la scène ; la scène retient ce qui a été montré.
 */
async function laisserVenirUnFil(supabase: TypedClient, p: ParamsQuetesDuTour, t: Tablee): Promise<Dit | null> {
  const { scene } = t;
  const fils = scene.fils;
  if (!fils || fils.faits.length === 0 || scene.voyage) return null;
  const autour = [...presentsIci(scene).flatMap((x) => (x.entityId === p.playerEntityId ? [] : [x.entityId])), ...esquissesIci(scene).map((s) => s.id)];
  const enCours = t.quetes.filter((q) => q.data.state === "in_progress");
  const sansGraine: ContexteDuTamis = {
    jour: scene.time.day,
    lieu: scene.locationId,
    graine: 0,
    connus: new Set([...autour, ...enCours.flatMap((q) => (q.data.giver?.kind === "entity" ? [q.data.giver.id] : []))]),
    presents: new Set(autour),
    villesVisitees: new Set(Object.keys(scene.intrigueWeeks ?? {})),
    suivis: new Set(enCours.flatMap((q) => q.data.objectives.flatMap((o) => (o.check?.kind === "threat_destroyed" ? [`menace:${o.check.seed}`] : o.check?.kind === "intrigue_foiled" ? [`intrigue:${o.check.seed}`] : [])))),
    entoure: autour.length > 0 || scene.street !== undefined,
    enCombat: scene.activeCombatId !== null,
  };
  const proches = filsProches(fils.faits, lieuDeVie(scene)?.cityId ?? scene.locationId, sansGraine.jour);
  // La graine ne sert qu'à départager : sans fil à montrer, le cas de presque tous les tours, on ne la lit pas.
  if (choisirLesFils(proches, sansGraine, fils.montres).length === 0) return null;
  const c = { ...sansGraine, graine: await readGameSeed(supabase, p.campaignId) };
  let [fil] = choisirLesFils(proches, c, fils.montres);
  if (fil?.forme === "demande") {
    const gens = await t.gens();
    const dispositionDe = await lireLesDispositions(supabase, p, scene, gens);
    // Qui se méfie du personnage ne vient pas à lui ; l'affaire attend un meilleur jour, un autre fil peut passer.
    const ecoutes = await ecoutesDe(supabase, p, scene, gens);
    const venus = new Set(gens.filter((x) => confierait(dispositionDe(x.id), false) && saisitSesParoles(ecoutes.get(x.id) ?? null)).map((x) => x.id));
    [fil] = choisirLesFils(proches, { ...c, presents: venus }, fils.montres);
    const qui = gens.find((x) => x.id === fil?.par);
    if (fil && qui) {
      const [reglages, { intrigues, menaces }] = await Promise.all([lireLesReglages(supabase, p), t.affaires()]);
      const seed = fil.fait.affaire;
      const dit = await demanderSonAide(supabase, p, reglages.solo_destiny, [qui], { intrigues: intrigues.filter((i) => i.seed === seed), menaces: menaces.filter((m) => m.seed === seed) });
      // Demandée ou déjà réglée, l'affaire n'attend plus.
      const reste = retirerLeFait(fils, fil.fait.id);
      await garderLesFils(supabase, p, dit ? { ...reste, montres: noterMontre(fils.montres, fil, c) } : reste);
      return dit;
    }
  }
  if (!fil || fil.forme === "demande" || fil.fait.phrase === undefined) return null;
  await garderLesFils(supabase, p, { ...fils, montres: noterMontre(fils.montres, fil, c) }, fil.fait.nouvelle ? { ...fil.fait.nouvelle, ...(fil.fait.voix ? { voix: fil.fait.voix } : {}) } : undefined);
  const sorte = `fil_${fil.forme}` as const;
  return { fait: dire({ sorte, texte: fil.fait.phrase, ...(fil.fait.ailleurs === true ? { circonstances: ["ailleurs" as const] } : {}) }), posee: false };
}

/** La scène se relit avant de s'écrire : une offre a pu y ancrer une esquisse. `dite` : la nouvelle que le personnage vient d'apprendre (V4-46). */
async function garderLesFils(supabase: TypedClient, p: ParamsQuetesDuTour, fils: FilsDeLaScene, dite?: NouvelleQuIlPorterait): Promise<void> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return;
  const sues = dite ? { nouvellesSues: apprendreLesNouvelles(scene.nouvellesSues, [{ ...dite, dites: [] }], scene.time.day * 24 + scene.time.hour) } : {};
  await putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, fils, ...sues }, updatedBy: p.callerId });
}

/** Ce que cette personne offre d'elle-même. Le journal ne se lit que si une carte a pu la concerner. */
async function decider(supabase: TypedClient, p: ParamsQuetesDuTour, t: Tablee, adresse: Personne, disposition: Disposition) {
  const [graine, blocs, events] = await Promise.all([
    readGameSeed(supabase, p.campaignId),
    UUID.test(adresse.id) ? listBlocksByTypesForEntities(supabase, [adresse.id], ["statblock"]) : [],
    listJournalDesQuetes(supabase, p.sessionId).then(journal),
  ]);
  const fiche = zStatblockBlockData.safeParse(blocs[0]?.data).data;
  return offreDuTour({
    graine,
    tour: p.eventId,
    phrase: p.text,
    // Une bête ne confie rien ; sans fiche de combat, c'est quelqu'un.
    adresse: { ...adresse, disposition, parle: !fiche || /^human/i.test(fiche.creature_type.trim()) },
    quetes: t.quetes.map((q) => ({ blockId: q.bloc.id, title: q.titre, giverId: q.data.giver?.kind === "entity" ? q.data.giver.id : null, state: q.data.state })),
    enAttente: offresEnAttente(events),
    dejaOffertes: new Set(offresDeLaSeance(events).map((o) => o.blockId)),
  });
}

/** Les gens et les lieux dont une petite quête peut parler : ceux qui ont une page, sans les morts, et les lieux où l'on peut aller. */
async function autourDIci(supabase: TypedClient, p: ParamsQuetesDuTour, scene: SceneState, presents: readonly Personne[]): Promise<MondeDeLaQuete> {
  const viewer = await buildViewerForWorld(supabase, p.worldId, p.callerId);
  const [absents, lieux] = await Promise.all([
    absentsDontParler(supabase, { worldId: p.worldId, campaignId: p.campaignId, scene, presentIds: presents.map((x) => x.id), playerEntityId: p.playerEntityId }),
    resolveMoveTargets(supabase, p.worldId, scene.locationId, viewer),
  ]);
  const candidats = absents.filter((a) => UUID.test(a.id));
  const disparus = await morts(supabase, p.campaignId, candidats.map((a) => a.id));
  return {
    personnes: candidats.filter((a) => !disparus.has(a.id)).map((a) => ({ id: a.id, name: a.label })),
    // La ville entière n'est pas un endroit où aller voir.
    lieux: lieux.filter((l) => l.id !== scene.life?.cityId),
  };
}

// ——— Le panneau d'annonces ———

const lieuDeVie = (scene: SceneState) => (scene.life && scene.life.locationId === scene.locationId ? scene.life : null);

/** Y a-t-il ici de quoi afficher ? */
export async function panneauIci(supabase: TypedClient, scene: SceneState): Promise<boolean> {
  if (scene.voyage) return false;
  const vie = lieuDeVie(scene);
  if (vie || scene.street) return aUnPanneau({ placeType: vie?.placeType ?? null, dansLaVille: scene.street !== undefined });
  // Au cœur de la ville, sa page porte le bloc de peuplement.
  return aUnPanneau({ placeType: null, dansLaVille: (await listBlocksByTypesForEntities(supabase, [scene.locationId], ["settlement"])).length > 0 });
}

async function prime(supabase: TypedClient, p: ParamsQuetesDuTour, t: Tablee): Promise<Dit | null> {
  const { menaces } = await t.affaires();
  const lue = await lireLaPrime(supabase, { worldId: p.worldId, campaignId: p.campaignId, sessionId: p.sessionId, sessionEventId: p.eventId, callerId: p.callerId, playerEntityId: p.playerEntityId, menaces, cityId: lieuDeVie(t.scene)?.cityId ?? t.scene.locationId });
  return lue && { fait: faitDAnnonce(lue), posee: true };
}

/** Une annonce reste affichée quelques jours : la relire ne la change pas. */
const JOURS_D_AFFICHAGE = 3;

async function lireLePanneau(supabase: TypedClient, p: ParamsQuetesDuTour, t: Tablee): Promise<Dit> {
  const { scene } = t;
  if (!(await panneauIci(supabase, scene))) return { fait: dire({ sorte: "pas_de_panneau" }), posee: false };
  const enCachette = chercheSousLeManteau(p.text);
  // Ce qui se cache ne se lit pas au comptoir.
  const ici = enCachette ? null : await laMaisonIci(supabase, scene, p.worldId);
  if (ici) {
    const dit = await lireLeTableauDeLaGuilde(supabase, p, t, ici);
    // Sans plaque, ou sans rien à prendre au tableau, il reste les annonces que chacun peut lire.
    return dit.posee || dit.repond ? dit : lireUneAnnonce(supabase, p, t, [...(dit.avant ?? []), dit.fait]);
  }
  const sans = await panneauSansMaison(supabase, scene, p.worldId);
  if (sans?.genre === "cache" || enCachette) {
    // V4-355 : il faut y être de la guilde, ou connaître quelqu'un de l'ombre dans cette ville.
    const connu = sans?.genre === "cache" && ((scene.milieux?.[p.playerEntityId]?.rencontres.some((x) => x.cityId === sans.maison.cityId) ?? false) || auRegistre(journal(await listJournalDesQuetes(supabase, p.sessionId)), p.playerEntityId).maison !== null);
    if (enCachette) return connu && sans && seLitSousLeManteau(lieuDeVie(scene)?.placeType ?? null) ? lireLeTableauDeLaGuilde(supabase, p, t, sans) : { fait: guilde(connu ? GUILDE_FR.interdite : GUILDE_FR.sansContact), posee: false };
    return lireUneAnnonce(supabase, p, t, connu ? [guilde(GUILDE_FR.interdite)] : undefined);
  }
  if (sans) {
    const dit = await lireLeTableauDeLaGuilde(supabase, p, t, sans);
    return dit.posee || dit.repond ? dit : lireUneAnnonce(supabase, p, t, [...(dit.avant ?? []), dit.fait]);
  }
  const affiche = await prime(supabase, p, t);
  return affiche ?? lireUneAnnonce(supabase, p, t);
}

async function lireUneAnnonce(supabase: TypedClient, p: ParamsQuetesDuTour, t: Tablee, avant?: string[]): Promise<Dit> {
  const { scene } = t;
  const dit = (d: Dit): Dit => (avant ? { ...d, avant } : d);
  const [graine, monde] = await Promise.all([readGameSeed(supabase, p.campaignId), t.gens().then((presents) => autourDIci(supabase, p, scene, presents))]);
  const annonce = tirerQueteLibre({ graine, cle: `${scene.locationId}|${Math.floor(scene.time.day / JOURS_D_AFFICHAGE)}`, donneur: null, monde, titresConnus: [] });
  if (!annonce) return dit({ fait: dire({ sorte: "panneau_sans_nouveaute" }), posee: false });
  // Déjà lue et refusée, elle est toujours là ; acceptée ou finie, il n'y a rien de neuf.
  const lue = t.quetes.find((q) => q.titre === annonce.title);
  const res = await poser(supabase, p, lue ? { kind: "existante", blockId: lue.bloc.id, affichee: true } : { kind: "annonce", quete: annonce });
  if (res.ok) return dit({ fait: faitDAnnonce(res), posee: true });
  return dit({ fait: dire(res.raison === "deja_proposee" ? { sorte: "quete_en_attente", moyen: { cle: "", nom: annonce.title } } : { sorte: "panneau_sans_nouveaute" }), posee: false });
}

// ——— La guilde d'aventure (V4-353) ———

/** Une semaine de vie modeste : ce que coûte l'inscription (`specs/societes.md` §11.3). */
const INSCRIPTION_CP = 7 * SERVICES_SRD.trainDeVieCp.modeste;
const guilde = (texte: string) => dire({ sorte: "guilde", texte });
const rangEnMots = (rang: Rang, rangs?: JeuDeRangs) => nomDuRang(RANGS[rang]!.cle, rangs);
/** V4-404 : ce qu'une affiche promet, en pièces et, au réglage `assembled` du monde, un objet pris sur la prime. Aucune lecture. */
function promesseDe(a: Affiche, ici: MaisonIci): { primePo: number; objet?: { name: string; rule: string; made: ObjetFait }; enMots: string } {
  const primePo = Math.floor(a.primeCp / COIN_VALUE_CP.gp);
  const r = ici.butin === "assembled" ? recompenseEnObjet({ rang: a.rang, primePo, provenance: provenanceDeLaVille(ici.ville), graine: deriveSeed(ici.ville.seed, "affiche", a.source) }) : null;
  if (!r) return { primePo, enMots: a.primeCp > 0 ? formatCpFr(a.primeCp) : GUILDE_FR.sansPrime };
  const { base, made } = r.objet;
  const name = nomAssemble(base.nom, { made }).slice(0, 80);
  return { primePo: r.restePo, objet: { name, rule: base.key, made }, enMots: `${formatCpFr(r.restePo * COIN_VALUE_CP.gp)} et ${name[0]!.toLocaleLowerCase("fr")}${name.slice(1)}` };
}

/** Coût : la ville, le journal des quêtes et le sac ; un événement. */
async function sInscrire(supabase: TypedClient, p: ParamsQuetesDuTour, scene: SceneState): Promise<Dit> {
  const ici = await laMaisonIci(supabase, scene, p.worldId);
  if (!ici || ici.maison.forme === "board") return { fait: guilde(GUILDE_FR.sansMaison), posee: false };
  const registre = auRegistre(journal(await listJournalDesQuetes(supabase, p.sessionId)), p.playerEntityId);
  if (registre.maison) return { fait: guilde(GUILDE_FR.dejaInscrit(rangEnMots(registre.rang, ici.rangs))), posee: false };
  const cout = formatCpFr(INSCRIPTION_CP);
  const bourse = { pcEntityId: p.playerEntityId, campaignId: p.campaignId, callerId: p.callerId };
  if ((await lireLaBourse(supabase, bourse)) < INSCRIPTION_CP || !(await bouger(supabase, bourse, -INSCRIPTION_CP))) return { fait: guilde(GUILDE_FR.inscriptionTropChere(cout)), posee: false };
  const { cityId, nom } = ici.maison;
  const change: ChangementDePlaque = { kind: "enrolled", pc: p.playerEntityId, house: cityId, name: nom };
  await ecrireEvenement(supabase, { sessionId: p.sessionId, callerId: p.callerId, actor: "player", payload: { note: `Inscription à la guilde (${nom})`, guild_change: change } });
  return { fait: guilde(GUILDE_FR.inscription(nom, rangEnMots(0, ici.rangs), cout)), posee: false };
}

/** Ce qu'on lit d'un coup d'œil ; le reste est là, et se nomme. */
const AFFICHES_LUES = 8;

/**
 * Le personnage lit le tableau : la liste s'affiche, et c'est lui qui choisit
 * (V4-355) ; s'il nomme une affiche, la carte de celle-là. À un
 * comptoir, il faut une plaque, et le rang ; à un panneau, personne ne refuse
 * et rien ne s'inscrit.
 */
async function lireLeTableauDeLaGuilde(supabase: TypedClient, p: ParamsQuetesDuTour, t: Tablee, ici: MaisonIci | PanneauSansMaison): Promise<Dit & { /** L'affiche que l'on nomme a sa réponse : rien d'autre à chercher. */ repond: boolean }> {
  const { maison } = ici;
  const lieu = "genre" in ici && ici.genre === "cache" ? "cache" : maison.forme;
  // Là où personne n'est de la guilde, il n'y a pas de rang.
  const rangDe = (rang: Rang) => ("genre" in ici ? null : rangEnMots(rang, ici.rangs));
  const [affiches, events] = await Promise.all([
    t.affaires().then((affaires) => lireLeTableau(supabase, { worldId: p.worldId, campaignId: p.campaignId, callerId: p.callerId, playerEntityId: p.playerEntityId, scene: t.scene, quetes: t.quetes, affaires }, ici)),
    listJournalDesQuetes(supabase, p.sessionId).then(journal),
  ]);
  const registre = auRegistre(events, p.playerEntityId);
  const tientUnRegistre = maison.forme !== "board";
  const inscrit = !tientUnRegistre || registre.maison !== null;
  const jour = t.scene.time.day;
  // V4-354 : le rang et la taille de ceux et celles qui partent.
  const compagnie = t.scene.compagnies?.[p.playerEntityId];
  const troupe = pourLeComptoir(compagnie, registre.rang);
  const avisDe = (a: Affiche): AvisDuComptoir => (tientUnRegistre && !a.pourTous ? avisDuComptoir({ quete: a.rang, ...troupe, aLEpreuve: registre.aLEpreuve }) : "ok");
  const nommee = afficheNommee(p.text, affiches.map((a) => a.quete.title));
  const visee = nommee === null ? null : affiches[nommee]!;
  const prenables = affiches.filter((a) => !estUnRefus(avisDe(a)));
  const lues = [...prenables, ...affiches.filter((a) => !prenables.includes(a))].slice(0, AFFICHES_LUES);
  const liste = guilde(GUILDE_FR.tableau(lieu, lues.map((a) => GUILDE_FR.ligne({ rang: rangDe(a.rang), titre: a.quete.title, prime: promesseDe(a, ici).enMots, reste: a.echeance - jour }))));
  // Qui nomme une affiche a déjà lu les autres.
  const avant = visee ? [] : [liste];
  const rien = (fait: string) => ({ fait, posee: false, repond: visee !== null, ...(avant.length > 0 && fait !== liste ? { avant } : {}) });
  const sansPlaque = inscrit ? null : GUILDE_FR.sansPlaque(formatCpFr(INSCRIPTION_CP));
  // Quand quelqu'un d'autre mène, c'est cette personne qui choisit.
  const meneur = compagnie?.membres.find((m) => m.entityId === compagnie.mene);
  if (!visee && !meneur && lues.length > 0) {
    const tableau: VueDuTableau = {
      lieu: GUILDE_FR.surPlace(lieu, maison.nom),
      affiches: lues.map((a) => {
        const avis = avisDe(a);
        const prenable = inscrit && !estUnRefus(avis);
        return { rang: rangDe(a.rang), titre: a.quete.title, prime: promesseDe(a, ici).enMots, reste: GUILDE_FR.reste(a.echeance - jour), fait: a.fait, phrase: prenable ? GUILDE_FR[lieu === "cache" ? "decrocherEnCachette" : "decrocher"](a.quete.title) : null, refus: inscrit && !prenable ? avisEnMots(avis) : null };
      }),
      note: sansPlaque,
    };
    await ecrireEvenement(supabase, { sessionId: p.sessionId, callerId: p.callerId, actor: "system", payload: { guild_board: tableau } });
    // Rien à prendre pour lui : il reste les annonces que chacun peut lire.
    return { fait: sansPlaque ? guilde(sansPlaque) : liste, posee: false, repond: inscrit && prenables.length > 0, ...(sansPlaque ? { avant } : {}) };
  }
  if (sansPlaque) return rien(guilde(sansPlaque));

  const enAttente = new Set(offresEnAttente(events).map((o) => o.title));
  const choisie = (meneur ? null : visee) ?? prenables.find((a) => !enAttente.has(a.quete.title));
  if (!choisie) return rien(liste);
  const avis = avisDe(choisie);
  if (estUnRefus(avis)) return rien(guilde(avisEnMots(avis)));
  const { title } = choisie.quete;
  if (meneur) avant.push(guilde(COMPAGNIES_FR.propose(meneur.nom, title)));
  if (enAttente.has(title)) return rien(dire({ sorte: "quete_en_attente", moyen: { cle: "", nom: title } }));

  const caution = tientUnRegistre ? Math.round(choisie.primeCp * PART_DE_LA_CAUTION) : 0;
  // L'épreuve du rang C se passe sous les yeux de quelqu'un du comptoir.
  const epreuve = tientUnRegistre && registre.epreuveOuverte !== null && RANGS[registre.epreuveOuverte]!.epreuve === "observed" && choisie.rang >= registre.epreuveOuverte;
  const observe = epreuve ? givenName(new SeededRng(deriveSeed(maison.population, "observe", maison.cityId, title)), langueDuLieu(t.scene)) : null;
  if (observe) avant.push(guilde(COMPAGNIES_FR.observe(observe)));
  const promesse = promesseDe(choisie, ici);
  const offre: OffreAffichee = {
    guilde: { ...(observe ? { observer: observe } : {}), rank: choisie.rang, deposit_cp: caution, house: maison.cityId, until: choisie.echeance, ...(choisie.confie ? { entrusts: choisie.confie } : {}), ...(tientUnRegistre ? {} : { unregistered: true as const }) },
    primePo: promesse.primePo,
    ...(promesse.objet ? { objet: promesse.objet } : {}),
    surLaCarte: GUILDE_FR.surLaCarte({ prime: promesse.enMots, rang: rangDe(choisie.rang), caution: caution > 0 ? formatCpFr(caution) : null, reste: choisie.echeance - jour }),
  };
  const lue = t.quetes.find((q) => q.titre === title);
  const res = await poser(supabase, p, lue ? { kind: "existante", blockId: lue.bloc.id, affichee: true } : { kind: "annonce", quete: choisie.quete }, undefined, offre);
  if (!res.ok) {
    console.warn(`Affiche non posée (${res.raison})`);
    return rien(liste);
  }
  if (!lue && choisie.affaire) {
    const lien = { worldId: p.worldId, campaignId: p.campaignId, sessionId: p.sessionId, callerId: p.callerId, seed: choisie.affaire.seed, questBlockId: res.blockId };
    await (choisie.affaire.genre === "menace" ? lierLaMenace(supabase, lien) : lierLIntrigue(supabase, lien));
  }
  if (avis !== "ok") avant.push(guilde(avisEnMots(avis)));
  return { fait: faitDAnnonce(res), posee: true, repond: true, avant: [...avant, guilde(choisie.fait)] };
}

// ——— À la main ———

export type CocherResultat = { ok: true; fait: string; reussie: boolean } | { ok: false; raison: "introuvable" | "interdit" | "verifiee_par_le_moteur" | "pas_en_cours" | "conflit" };

/**
 * V4-24 — La personne qui joue coche une étape que le moteur ne sait pas
 * vérifier (convaincre, enquêter). Une étape qu'il vérifie se refuse : elle se
 * coche quand le fait a lieu. L'événement suit le dernier tour : « Annuler ce
 * tour » le défait aussi.
 */
export async function cocherALaMain(supabase: TypedClient, p: { campaignId: string; callerId: string; blockId: string; objectiveId: string }): Promise<CocherResultat> {
  const qui = await personnageDuJoueur(supabase, { campaignId: p.campaignId, userId: p.callerId });
  if ("refus" in qui) return { ok: false, raison: qui.refus };
  if (!(await estLeMjDeLaPartie(supabase, p.campaignId, p.callerId))) return { ok: false, raison: "interdit" };
  // Cherchée parmi celles du monde de cette partie : jamais un bloc d'ailleurs.
  const quete = (await lireLesQuetes(supabase, qui.worldId)).find((q) => q.bloc.id === p.blockId);
  const etape = quete?.data.objectives.find((o) => o.id === p.objectiveId);
  if (!quete || !etape) return { ok: false, raison: "introuvable" };
  if (quete.data.state !== "in_progress" || etape.done) return { ok: false, raison: "pas_en_cours" };
  if (!seCocheALaMain(etape)) return { ok: false, raison: "verifiee_par_le_moteur" };
  const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
  const cochee = await cocher(supabase, { worldId: qui.worldId, campaignId: p.campaignId, sessionId, callerId: p.callerId, playerEntityId: qui.entityId, actor: "player", quete, ids: [etape.id] });
  if (cochee.ok) return { ok: true, fait: [cochee.fait, ...(cochee.suites ?? [])].join(" "), reussie: cochee.reussie };
  return { ok: false, raison: cochee.raison === "etape_inconnue" ? "introuvable" : cochee.raison };
}
