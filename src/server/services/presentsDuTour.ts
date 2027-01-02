import "server-only";
import { lireLaTrace, memoireDe, TOURS_RELUS } from "@/src/core/plume/memoire";
import { reprisesConnues } from "@/src/core/plume/plan";
import { rangerLesFaits, ref, type FaitNarrable } from "@/src/core/plume/fait";
import { dire, faitsRecueillis, recevoir } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { npcAddressedBy } from "@/src/core/ai/npcAddressed";
import type { EchangeDuTour } from "@/src/core/rules/conversation";
import type { PresentQuiParle } from "@/src/core/rules/parolesDuTour";
import { ecouteDe, saisitSesParoles } from "@/src/core/rules/barriereDeLaLangue";
import type { SceneState } from "@/src/core/rules/scene";
import type { FaconDeParler } from "@/src/i18n/presentsFr";
import { avecHumeurs } from "@/src/core/rules/observations";
import { decorEnEntrant, humeurDuMoteur, quiEstAppele, reperesEnEntrant, tirerLesPresents, type PresentATirer, type PresentsTires } from "@/src/core/rules/presentsDuTour";
import { marquerDites } from "@/src/core/rules/sceneLife";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { findEventDuTour, insertSessionEvent, listRecentEventsByKind, listTracesDesTextes, nextEventSeq } from "@/src/server/repos/sessions";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { planDuRecitPour } from "@/src/server/services/detailsDeLaPiece";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { addNarratedItem } from "@/src/server/services/narratedItems";
import { jouerJetDePnj } from "@/src/server/services/npcChecks";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { planDeLaPiece } from "@/src/server/services/scenePlan";
import { drawSketchForScene } from "@/src/server/services/sceneSketches";
import { readReglagesDuRecit } from "@/src/server/services/tableSettings";
import { lireLaSceneDite, type SceneAuJournal } from "@/src/core/rules/texteDeScene";
import type { Locale } from "@/src/i18n/request";
import { gestesDuTour, quiEstRegarde } from "@/src/core/plume/gesteDuPersonnage";
import { estDuTempsLong, seRaconte } from "@/src/core/plume/tempsLong";
import { direLaSceneDuTour, direLeTempsDuTour } from "@/src/server/services/sceneDite";
import { preparerLesPresents } from "@/src/server/services/npcAppearance";
import { lireLaPiece, quiPeutParler } from "@/src/server/services/lesPresents";
import { jouerLEchange, type EchangeJoue, type SuiteDeLEchange } from "@/src/server/services/conversation";
import { ecouterLeLieu } from "@/src/server/services/vieDuLieu";
import { direLaParole } from "@/src/server/services/parolesDuTour";

type TypedClient = SupabaseClient<Database>;

/** La source du journal : « raconter autrement » relit ces faits, et le tour suivant n'en refait pas les gestes. */
export const PRESENTS_SOURCE = "presents";

/** Les événements relus pour connaître les derniers gestes : trois ou quatre tours. */
const EVENEMENTS_RELUS = 12;

export interface PresentsDuTour {
  faits: string[];
  /** Quelqu'un est entré, ou un air a changé : l'écran relit la scène. */
  sceneARelire: boolean;
  /** V4-230 : l'échange joué ce tour, pour relire la liste des sujets. */
  conversation?: SuiteDeLEchange;
}

export interface ParamsPresentsDuTour {
  worldId: string;
  campaignId: string;
  sessionId: string;
  /** Le tour joué. */
  eventId: string;
  playerEntityId: string;
  callerId: string;
  /** La phrase de la personne qui joue. */
  text: string;
  /** Le personnage vient d'entrer dans cette pièce ou ce lieu. */
  entre: boolean;
  /** Au cran « sans récit », aucun récit ne dira les allées et venues : la scène dite par le moteur (V4-226) les marque dites. */
  sansRecit: boolean;
  /** V4-228 : ce tour parle à un présent d'un sujet reconnu ; la réponse remplace la parole tirée au sort. */
  echange?: EchangeDuTour;
  /** V4-319 — le détail du tour joué (le jet, l'échange, le sort) : la scène dite raconte le geste avec son issue. */
  detail?: Readonly<Record<string, unknown>>;
  /** V4-315 — ce que le monde a fait de ce tour : la scène dite raconte la route et ce qui a pris des heures. */
  tempsLong?: readonly FaitNarrable[];
  /** V4-320 — pour nommer, dans la langue de la partie, ce que quelqu'un porte. Absent : ces objets se taisent. */
  monde?: { slug: string; locale: Locale };
  /** V4-24 — quelqu'un vient de confier une tâche : c'est la parole de ce tour. */
  seTaisent?: boolean;
}

/**
 * V4-21 (ADR 0148) — Ce que les présents font et montrent, décidé avant le
 * récit et donné à raconter ; et le nouveau venu, quand la phrase appelle
 * quelqu'un. Le tirage est pur (`presentsDuTour.ts`) ; ici, les lectures et ce
 * qui se garde :
 * - l'air de chacun dans la scène (`disposition`), sans toucher à une humeur
 *   que le moteur n'a pas tirée ;
 * - la façon de parler sur la fiche (`personality.speech`), une seule fois ;
 * - l'objet ordinaire montré dans l'inventaire (`addNarratedItem`) ;
 * - les faits eux-mêmes dans le journal : raconter ce tour autrement, ou plus
 *   tard, donne les mêmes, dé compris.
 *
 * Rien en combat : les adversaires y ont leur propre moteur. Réservé au MJ du
 * monde (en solo, la personne qui joue), seul à lire le tempérament et la façade.
 *
 * V4-22 : et ce que l'un d'eux dit (`parolesDuTour.ts`).
 *
 * V4-226 : et la scène que le moteur dit lui-même de tout cela (`sceneDite.ts`), à
 * tous les crans. Le fil la montre tant qu'aucun récit n'a raconté le tour.
 *
 * Regarder quelqu'un dont la page n'a pas encore de traits les tire aussitôt (les lectures de
 * `preparerLesPresents`, que la route ne refait alors pas pour rien), puis relit la pièce.
 *
 * Coût (docs/QUOTAS.md) : la scène, puis neuf lectures groupées (dont les tournures des derniers textes, V4-311), un événement
 * (et la météo quand l'heure a changé, `sceneDite.ts`) ;
 * la scène réécrite seulement si un air change (toutes les trois heures de jeu),
 * et rarement une fiche ou un inventaire. Remplace les écritures que le récit
 * structuré provoquait après coup.
 */
export async function presentsDuTour(supabase: TypedClient, p: ParamsPresentsDuTour): Promise<PresentsDuTour> {
  const rien: PresentsDuTour = { faits: [], sceneARelire: false };
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return rien;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return rien;
  if (scene.activeCombatId) {
    await raconterLaRouteCoupee(supabase, p, scene);
    return rien;
  }

  const autres = presentsIci(scene).filter((x) => x.entityId !== p.playerEntityId);
  const ids = quiPeutParler(scene, p.playerEntityId);
  const [{ graine, recit }, lu, derniers, traces] = await Promise.all([readReglagesDuRecit(supabase, p.campaignId), lireLaPiece(supabase, p, scene, ids), derniersGestes(supabase, p.sessionId), listTracesDesTextes(supabase, p.sessionId, PRESENTS_SOURCE, TOURS_RELUS)]);
  const memoire = memoireDe(traces.map(lireLaTrace));
  const { presents } = lu;
  // Qui le personnage regarde se décrit ce tour-ci : une page qui vient de naître reçoit ses traits maintenant, pas au tour suivant.
  const regardeId = quiEstRegarde(p.text, presents);
  const sansTraits = lu.vus.some((v) => v.id === regardeId && !v.creature && Object.keys(v.traits.mots).every((t) => t === "gender"));
  if (regardeId && sansTraits) await preparerLesPresents(supabase, { worldId: p.worldId, campaignId: p.campaignId, actorEntityId: p.playerEntityId, callerId: p.callerId, dAbord: regardeId });
  const piece = sansTraits ? await lireLaPiece(supabase, p, scene, ids) : lu;

  const tires = tirerLesPresents({
    graine,
    tour: p.eventId,
    day: scene.time.day,
    hour: scene.time.hour,
    aTable: scene.life?.locationId === scene.locationId && (scene.life.placeType === "inn" || scene.life.placeType === "tavern"),
    adresseId: npcAddressedBy(p.text, presents),
    presents,
    dejaVus: derniers.gestes,
  });
  const faits = tires.faits.map((f) => f.texte);
  recevoir(tires.types);
  let sceneARelire = false;

  const humeurs = tires.humeurs.filter((h) => humeurDuMoteur((scene.present.find((x) => x.entityId === h.id) ?? scene.sketches.find((s) => s.id === h.id))?.disposition));
  const apres = avecHumeurs(scene, humeurs);
  const aGarder = p.sansRecit ? marquerDites(apres) : apres;
  if (aGarder !== scene) {
    await putSceneState(supabase, { campaignId: p.campaignId, state: aGarder, updatedBy: p.callerId });
    if (apres !== scene) sceneARelire = true;
  }

  await garderCeQuiSeVoit(supabase, p, tires);

  let reperes: string[] = [];
  let plan: { plan: SpacePlan; espace: string } | null = null;
  if (p.entre) {
    const lu = await planDeLaPiece(supabase, scene);
    plan = lu ? { plan: lu.plan, espace: lu.spaceKey } : null;
    // Une sortie vers une pièce du wiki garde sa destination pour elle : son nom vient de ce que le personnage connaît (`turnContext`).
    if (lu) reperes = reperesEnEntrant(planDuRecitPour(lu, scene, { pcId: p.playerEntityId, roomsVues: [], people: [] }), deriveSeed(graine, "decor", scene.locationId, lu.spaceKey));
    const decor = decorEnEntrant(reperes);
    if (decor) faits.unshift(decor);
  }

  // Après l'écriture de la scène : le tirage d'une esquisse la relit.
  const phrases: string[] = [];
  const appele = scene.voyage ? null : quiEstAppele(p.text, presents);
  if (appele) {
    const venu = await drawSketchForScene(supabase, { campaignId: p.campaignId, worldId: p.worldId, sessionId: p.sessionId, callerId: p.callerId, ...(appele === "quelqu'un" ? {} : { role: appele }) });
    if (venu.ok) {
      phrases.push(
        dire(venu.anchored ? { sorte: "venue_a_l_appel", acteur: ref(venu.entity.id, venu.entity.name) } : { sorte: "silhouette_a_l_appel", acteur: ref(venu.sketch.id, venu.sketch.name), texte: venu.sketch.trait })
      );
      sceneARelire = true;
    } else {
      console.warn(`Personne n'a pu répondre à l'appel (${venu.reason})`);
      // Dit aussi à la conteuse : elle ne doit pas faire venir quelqu'un.
      phrases.push(dire({ sorte: "appel_sans_reponse" }));
    }
  }

  // Le dé d'un présent se lance avant le récit, comme celui du personnage.
  const issue = await jouerLaTentative(supabase, p, tires, presents);

  // V4-22 : une parole au plus, choisie par le moteur ; ce qu'elle change est déjà écrit quand le récit la dit.
  const echange = p.echange ? await repondre(supabase, p, p.echange, apres, presents, memoire.dejaDites) : null;
  if (echange?.sceneARelire) sceneARelire = true;
  const parole = p.echange ? echange : p.seTaisent ? null : await direLaParole(supabase, p, { scene: apres, graine, presents, dejaAnnonces: derniers.annonces });
  if (parole) phrases.push(parole.texte);
  faits.push(...phrases);

  // V4-378 : une table dont on ne comprend pas la langue ne s'entend pas.
  // V4-321 : personne ne s'adresse au personnage ni n'arrive, on entend la table voisine.
  const surpris = p.entre || p.echange || p.seTaisent || parole || appele || issue || derniers.entendu ? null : await surprendre(supabase, p, { scene: aGarder, graine, presents: presents.filter((x) => saisitSesParoles(ecouteDe(aGarder, p.playerEntityId, x))), adresseId: npcAddressedBy(p.text, presents) });
  if (surpris) faits.push(surpris.fait);

  const reprises = reprisesConnues(presents.map((x) => ({ id: x.id, nom: x.name, ...x.su })));
  let dite: SceneAuJournal | null = null;
  try {
    dite = await direLaSceneDuTour(supabase, p, {
      graine,
      recit,
      scene: apres,
      gestesDesPresents: tires.faits.map((f) => ({ ...f, genre: presents.find((x) => x.id === f.id)?.su?.genre ?? "inconnu", reprises: reprises.get(f.id) ?? [] })),
      // V4-313 : le coup qui a fini le combat est déjà raconté, avec son issue.
      gestes: (ici) =>
        combatRaconte(p.detail) ? [] : gestesDuTour({ phrase: p.text, presents, adresseId: p.echange?.npcId ?? npcAddressedBy(p.text, presents), bouge: ici === null ? null : { ou: ici }, detail: p.detail ?? {} }),
      presents,
      // Une bête, un compagnon ou quelqu'un d'inconscient est là aussi : leur compte serait faux, il ne se dit pas.
      presences: appele || ids.length !== autres.length || presents.length !== ids.length + esquissesIci(scene).length ? null : presents.length,
      reperes,
      plan,
      piece,
      regardeId,
      phrases,
      ...(surpris ? { surpris: surpris.vue } : {}),
      avant: derniers.scene,
      memoire,
      tempsLong: { faits: p.tempsLong ?? [], dejaDites: memoire.dejaDites },
    });
  } catch (erreur) {
    // Le tour et ses faits sont acquis : il manque seulement ce texte.
    console.error("Scène impossible à dire", erreur);
  }

  // L'issue d'une tentative garde son fait dans son propre événement.
  const types = rangerLesFaits(faitsRecueillis(), faits);
  if (faits.length > 0 || issue || (dite && (dite.texte !== null || dite.meteo !== derniers.scene?.meteo))) {
    await insertSessionEvent(supabase, {
      sessionId: p.sessionId,
      seq: await nextEventSeq(supabase, p.sessionId),
      kind: "rule_application",
      actor: "system",
      actorUserId: null,
      payload: {
        __v: 1,
        source: PRESENTS_SOURCE,
        // Pas `from_event` : ce nom désigne l'application du tour lui-même, une seule par tour (`findEventByFromEvent`).
        du_tour: p.eventId,
        faits: issue ? [...faits, issue] : faits,
        ...(types ? { types } : {}),
        gestes: Object.fromEntries(tires.faits.map((f) => [f.id, f.geste])),
        ...(surpris ? { entendu: true } : {}),
        ...(parole?.annonce ? { annonce: parole.annonce } : {}),
        ...(echange ? { conversation: echange.auJournal } : {}),
        ...(dite ? { scene: dite } : {}),
        // La scène dite les porte, et l'issue du jet a son propre événement, avec son texte. Sans elle, les faits se lisent quand même.
        changes_text: p.sansRecit && !dite ? faits : [],
        hints_text: [],
        ignored_text: [],
      } as unknown as Json,
      // Ce que la personne a tu, et si elle a menti : pour le MJ seul (règle 5).
      ...(echange ? { gmDetails: { conversation_mj: echange.pourLeMj } as unknown as Json } : {}),
    });
  }
  return { faits: issue ? [...faits, issue] : faits, sceneARelire, ...(echange ? { conversation: echange.pourLaListe } : {}) };
}

/**
 * V4-315 — Une embuscade a coupé la route : les présents appartiennent au combat, mais le chemin fait se raconte.
 * L'heure du texte d'avant reste la bonne pour la suite. Coût : rien sans fait de route ; sinon une lecture bornée du
 * journal, une ou deux de plus et un événement.
 */
async function raconterLaRouteCoupee(supabase: TypedClient, p: ParamsPresentsDuTour, scene: SceneState): Promise<void> {
  if (!p.tempsLong?.some(seRaconte)) return;
  try {
    const [{ graine, recit }, derniers] = await Promise.all([readReglagesDuRecit(supabase, p.campaignId), derniersGestes(supabase, p.sessionId)]);
    const dites = await direLeTempsDuTour(supabase, p, { graine, recit, faits: p.tempsLong, dejaDites: derniers.tempsLong });
    if (dites.length === 0) return;
    const dite: SceneAuJournal = { texte: dites.map((d) => d.texte).join(" "), tournures: dites.flatMap((d) => d.tournures), moment: scene.time, meteo: null, nouvelles: derniers.scene?.nouvelles ?? [] };
    await insertSessionEvent(supabase, {
      sessionId: p.sessionId, seq: await nextEventSeq(supabase, p.sessionId), kind: "rule_application", actor: "system", actorUserId: null,
      // `avant_le_combat` : le fil le met devant les coups déjà racontés.
      payload: { __v: 1, source: PRESENTS_SOURCE, du_tour: p.eventId, avant_le_combat: true, faits: [], scene: dite, changes_text: [], hints_text: [], ignored_text: [] } as unknown as Json,
    });
  } catch (erreur) {
    console.error("Route impossible à raconter", erreur);
  }
}

async function repondre(supabase: TypedClient, p: ParamsPresentsDuTour, echange: EchangeDuTour, scene: SceneState, presents: readonly PresentQuiParle[], dejaDites: readonly string[]): Promise<EchangeJoue | null> {
  try {
    return await jouerLEchange(supabase, p, { scene, presents, echange, dejaDites });
  } catch (erreur) {
    // Le tour reste joué ; il manque la réponse.
    console.error("Échange avec un présent impossible à jouer", erreur);
    return null;
  }
}

/** Un échec n'ôte que cette phrase au tour. */
async function surprendre(supabase: TypedClient, p: ParamsPresentsDuTour, t: Parameters<typeof ecouterLeLieu>[2]): ReturnType<typeof ecouterLeLieu> {
  try {
    return await ecouterLeLieu(supabase, p, t);
  } catch (erreur) {
    console.error("Vie du lieu impossible à écouter", erreur);
    return null;
  }
}

/** Les faits des présents d'un tour déjà joué, relus du journal (« raconter », « raconter autrement »). */
export async function faitsDesPresents(supabase: TypedClient, sessionId: string, eventId: string): Promise<string[]> {
  const event = await findEventDuTour(supabase, sessionId, "rule_application", eventId);
  return phrases((event?.payload as { faits?: unknown } | null)?.faits);
}

function combatRaconte(detail: Record<string, unknown> | undefined): boolean {
  const intent = detail?.intent as { kind?: unknown; target_id?: unknown } | undefined;
  return (intent?.kind === "weapon_attack" || intent?.kind === "weapon_damage") && typeof intent.target_id === "string" && intent.target_id.startsWith("participant:");
}

const phrases = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : []);

/** Ce que les derniers tours ont montré : les gestes de chacun, les rendez-vous annoncés, la dernière scène dite, si une table voisine a déjà parlé, et les tournures du temps long. */
async function derniersGestes(supabase: TypedClient, sessionId: string): Promise<{ gestes: Record<string, string[]>; annonces: Set<string>; scene: SceneAuJournal | null; entendu: boolean; tempsLong: string[] }> {
  const vus: Record<string, string[]> = {};
  const annonces = new Set<string>();
  let scene: SceneAuJournal | null = null;
  let entendu = false;
  const tempsLong: string[] = [];
  for (const e of await listRecentEventsByKind(supabase, sessionId, "rule_application", EVENEMENTS_RELUS)) {
    const payload = e.payload as { source?: unknown; gestes?: unknown; annonce?: unknown; scene?: unknown; entendu?: unknown } | null;
    if (payload?.source !== PRESENTS_SOURCE) continue;
    // Du plus récent au plus ancien : la première lue est la dernière dite.
    const dite = lireLaSceneDite(payload.scene);
    scene ??= dite;
    tempsLong.push(...(dite?.tournures ?? []).filter(estDuTempsLong));
    if (payload.entendu === true) entendu = true;
    if (typeof payload.annonce === "string") annonces.add(payload.annonce);
    if (typeof payload.gestes !== "object" || payload.gestes === null) continue;
    for (const [id, geste] of Object.entries(payload.gestes)) if (typeof geste === "string") (vus[id] ??= []).push(geste);
  }
  return { gestes: vus, annonces, scene, entendu, tempsLong };
}

/** Ce que le personnage voit et entend entre au wiki : l'objet montré, la façon de parler. Un échec n'ôte rien au tour. */
async function garderCeQuiSeVoit(supabase: TypedClient, p: ParamsPresentsDuTour, tires: PresentsTires): Promise<void> {
  for (const o of tires.objetsAAjouter) {
    try {
      const ajout = await addNarratedItem(supabase, { worldId: p.worldId, campaignId: p.campaignId, sessionEventId: p.eventId, entityId: o.id, name: o.nom, callerId: p.callerId });
      if (!ajout.ok && ajout.reason !== "no_inventory") console.warn(`Objet montré non gardé (${ajout.reason})`);
    } catch (erreur) {
      console.error("Objet montré impossible à garder", erreur);
    }
  }
  const { parole } = tires;
  // Une esquisse n'a pas de fiche : sa façon de parler se retire à l'identique.
  if (!parole || !tires.fiches.includes(parole.id)) return;
  try {
    if (parole.nouvelle && !(await ecrireSaFaconDeParler(supabase, p, parole))) return;
    await revealFacets(supabase, { campaignId: p.campaignId, entityId: parole.id, facets: ["speech"], userId: null, sourceEventId: p.eventId });
  } catch (erreur) {
    console.error("Façon de parler impossible à garder", erreur);
  }
}

async function ecrireSaFaconDeParler(supabase: TypedClient, p: ParamsPresentsDuTour, parole: { id: string; parle: FaconDeParler }): Promise<boolean> {
  const [bloc] = await listBlocksByTypesForEntities(supabase, [parole.id], ["personality"]);
  const speech = { register: parole.parle.register, tics: [...parole.parle.tics], voice: parole.parle.voice ?? null };
  if (!bloc) {
    const cree = await createBlockWithData(supabase, {
      entityId: parole.id,
      blockType: "personality",
      label: "Personnalité",
      visibilityLevel: "gm",
      visibilityScopeId: null,
      createdBy: p.callerId,
      data: { ...(defaultBlockData("personality") as Record<string, unknown>), speech },
    });
    return cree.ok;
  }
  const lu = zPersonalityBlockData.safeParse(bloc.data);
  if (!lu.success) return false;
  const ecrit = await updateBlockContent(supabase, {
    id: bloc.id,
    expectedVersion: bloc.version,
    display: bloc.display,
    data: { ...lu.data, speech },
    visibilityLevel: bloc.visibility_level,
    visibilityScopeId: bloc.visibility_scope_id,
    changedBy: p.callerId,
  });
  if (!ecrit.ok) console.warn(`Façon de parler non écrite (${ecrit.reason})`);
  return ecrit.ok;
}

async function jouerLaTentative(supabase: TypedClient, p: ParamsPresentsDuTour, tires: PresentsTires, presents: readonly PresentATirer[]): Promise<string | null> {
  if (!tires.tentative) return null;
  const { id, tentative } = tires.tentative;
  try {
    return await jouerJetDePnj(supabase, {
      worldId: p.worldId,
      sessionId: p.sessionId,
      npcId: id,
      npcName: presents.find((x) => x.id === id)?.name,
      action: tentative.action,
      tier: tentative.tier,
      ...(tentative.tente ? { tente: tentative.tente } : {}),
      callerId: p.callerId,
      campaignId: p.campaignId,
      pcEntityId: p.playerEntityId,
      ...(tentative.surLePersonnage ? { onPc: { campaignId: p.campaignId, pcEntityId: p.playerEntityId, pcName: "le personnage" } } : {}),
    });
  } catch (erreur) {
    console.error("Tentative d'un présent impossible à jouer", erreur);
    return null;
  }
}
