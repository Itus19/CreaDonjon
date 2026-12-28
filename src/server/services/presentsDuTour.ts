import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { npcAddressedBy } from "@/src/core/ai/npcAddressed";
import { axesDepuisJson } from "@/src/core/psyche/perception";
import { avecHumeurs, parlerConnu } from "@/src/core/rules/observations";
import { decorEnEntrant, humeurDuMoteur, quiEstAppele, reperesEnEntrant, tirerLesPresents, type PresentATirer, type PresentsTires } from "@/src/core/rules/presentsDuTour";
import type { SceneState } from "@/src/core/rules/scene";
import { amitieDansLaScene, archetypeCalcule, graineCalculee, marquerDites } from "@/src/core/rules/sceneLife";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { archetypeDeVie, metierDesEntrees } from "@/src/core/worldgen/lifeArchetype";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listRuntimeStatesForCampaign } from "@/src/server/repos/runtimeState";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { findEventDuTour, insertSessionEvent, listRecentEventsByKind, nextEventSeq } from "@/src/server/repos/sessions";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { planDuRecitPour } from "@/src/server/services/detailsDeLaPiece";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { addNarratedItem } from "@/src/server/services/narratedItems";
import { jouerJetDePnj } from "@/src/server/services/npcChecks";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { planDeLaPiece } from "@/src/server/services/scenePlan";
import { drawSketchForScene } from "@/src/server/services/sceneSketches";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { lireLaSceneDite, type SceneAuJournal } from "@/src/core/rules/texteDeScene";
import { direLaSceneDuTour } from "@/src/server/services/sceneDite";
import { direLaParole } from "@/src/server/services/parolesDuTour";
import { listNpcKnowledge } from "@/src/server/repos/npcKnowledge";
import { confidencesPossibles } from "@/src/core/psyche/aveux";
import type { PresentQuiParle } from "@/src/core/rules/parolesDuTour";
import { knownAsByTarget } from "@/src/server/services/turnContext";

type TypedClient = SupabaseClient<Database>;

/** La source du journal : « raconter autrement » relit ces faits, et le tour suivant n'en refait pas les gestes. */
export const PRESENTS_SOURCE = "presents";

/** Les événements relus pour connaître les derniers gestes : trois ou quatre tours. */
const EVENEMENTS_RELUS = 12;

/** Ces états laissent quelqu'un sans geste. */
const SANS_GESTE = new Set(["unconscious", "paralyzed", "petrified", "stunned", "incapacitated"]);

/** Un compagnon, un familier ou un mort-vivant suit son maître : ce n'est pas un habitant qui vaque. */
const SUIVENT = new Set(["familier", "compagnon", "mort-anime"]);

/** Personne ne répond à l'appel : la conteuse ne doit pas faire venir quelqu'un. */
const PERSONNE_NE_VIENT = "Personne ne répond à l'appel du personnage : personne de nouveau n'entre dans la scène.";

export interface PresentsDuTour {
  faits: string[];
  /** Quelqu'un est entré, ou un air a changé : l'écran relit la scène. */
  sceneARelire: boolean;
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
 * Coût (docs/QUOTAS.md) : la scène, puis huit lectures groupées, un événement
 * (et la météo quand l'heure a changé, `sceneDite.ts`) ;
 * la scène réécrite seulement si un air change (toutes les trois heures de jeu),
 * et rarement une fiche ou un inventaire. Remplace les écritures que le récit
 * structuré provoquait après coup.
 */
export async function presentsDuTour(supabase: TypedClient, p: ParamsPresentsDuTour): Promise<PresentsDuTour> {
  const rien: PresentsDuTour = { faits: [], sceneARelire: false };
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return rien;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene || scene.activeCombatId) return rien;

  const autres = presentsIci(scene).filter((x) => x.entityId !== p.playerEntityId);
  const ids = autres
    .filter((x) => !SUIVENT.has(x.disposition ?? "") && !(scene.assommes ?? []).some((a) => a.entityId === x.entityId))
    .map((x) => x.entityId);
  const [graine, presents, derniers] = await Promise.all([readGameSeed(supabase, p.campaignId), lireLesPresents(supabase, p, scene, ids), derniersGestes(supabase, p.sessionId)]);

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
  if (p.entre) {
    const lu = await planDeLaPiece(supabase, scene);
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
      phrases.push(venu.anchored ? `À l'appel du personnage, ${venu.entity.name} entre dans la scène.` : `À l'appel du personnage, une personne entre dans la scène : ${venu.sketch.name} (${venu.sketch.trait}).`);
      sceneARelire = true;
    } else {
      console.warn(`Personne n'a pu répondre à l'appel (${venu.reason})`);
      phrases.push(PERSONNE_NE_VIENT);
    }
  }

  // Le dé d'un présent se lance avant le récit, comme celui du personnage.
  const issue = await jouerLaTentative(supabase, p, tires, presents);

  // V4-22 : une parole au plus, choisie par le moteur ; ce qu'elle change est déjà écrit quand le récit la dit.
  const parole = p.seTaisent ? null : await direLaParole(supabase, p, { scene: apres, graine, presents, dejaAnnonces: derniers.annonces });
  if (parole) phrases.push(parole.texte);
  faits.push(...phrases);

  let dite: SceneAuJournal | null = null;
  try {
    dite = await direLaSceneDuTour(supabase, p, {
      graine,
      scene: apres,
      gestes: tires.faits,
      presents,
      // Une bête, un compagnon ou quelqu'un d'inconscient est là aussi : leur compte serait faux, il ne se dit pas.
      presences: appele || ids.length !== autres.length || presents.length !== ids.length + esquissesIci(scene).length ? null : presents.length,
      reperes,
      phrases,
      avant: derniers.scene,
    });
  } catch (erreur) {
    // Le tour et ses faits sont acquis : il manque seulement ce texte.
    console.error("Scène impossible à dire", erreur);
  }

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
        gestes: Object.fromEntries(tires.faits.map((f) => [f.id, f.geste])),
        ...(parole?.annonce ? { annonce: parole.annonce } : {}),
        ...(dite ? { scene: dite } : {}),
        // La scène dite les porte, et l'issue du jet a son propre événement, avec son texte. Sans elle, les faits se lisent quand même.
        changes_text: p.sansRecit && !dite ? faits : [],
        hints_text: [],
        ignored_text: [],
      } as unknown as Json,
    });
  }
  return { faits: issue ? [...faits, issue] : faits, sceneARelire };
}

/** Les faits des présents d'un tour déjà joué, relus du journal (« raconter », « raconter autrement »). */
export async function faitsDesPresents(supabase: TypedClient, sessionId: string, eventId: string): Promise<string[]> {
  const event = await findEventDuTour(supabase, sessionId, "rule_application", eventId);
  return phrases((event?.payload as { faits?: unknown } | null)?.faits);
}

const phrases = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : []);

/** Ce que les derniers tours ont montré : les gestes de chacun, les rendez-vous annoncés, et la dernière scène dite. */
async function derniersGestes(supabase: TypedClient, sessionId: string): Promise<{ gestes: Record<string, string[]>; annonces: Set<string>; scene: SceneAuJournal | null }> {
  const vus: Record<string, string[]> = {};
  const annonces = new Set<string>();
  let scene: SceneAuJournal | null = null;
  for (const e of await listRecentEventsByKind(supabase, sessionId, "rule_application", EVENEMENTS_RELUS)) {
    const payload = e.payload as { source?: unknown; gestes?: unknown; annonce?: unknown; scene?: unknown } | null;
    if (payload?.source !== PRESENTS_SOURCE) continue;
    // Du plus récent au plus ancien : la première lue est la dernière dite.
    scene ??= lireLaSceneDite(payload.scene);
    if (typeof payload.annonce === "string") annonces.add(payload.annonce);
    if (typeof payload.gestes !== "object" || payload.gestes === null) continue;
    for (const [id, geste] of Object.entries(payload.gestes)) if (typeof geste === "string") (vus[id] ??= []).push(geste);
  }
  return { gestes: vus, annonces, scene };
}

/** Les présents de la pièce qui peuvent agir, avec leur fiche ; puis les esquisses, sans fiche. */
async function lireLesPresents(supabase: TypedClient, p: ParamsPresentsDuTour, scene: SceneState, ids: string[]): Promise<PresentQuiParle[]> {
  const [entites, surnoms, blocs, attitudes, etats, facettes, savoirs] =
    ids.length === 0
      ? ([[], new Map<string, string>(), [], [], [], new Map<string, Set<string>>(), []] as const)
      : await Promise.all([
          listEntitiesByIds(supabase, ids),
          knownAsByTarget(supabase, p.playerEntityId),
          listBlocksByTypesForEntities(supabase, ids, ["personality", "infobox", "statblock", "inventory"]),
          listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: ids, targetEntityId: p.playerEntityId }),
          listRuntimeStatesForCampaign(supabase, { campaignId: p.campaignId, entityIds: ids }),
          listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: ids, userId: null }),
          listNpcKnowledge(supabase, { campaignId: p.campaignId, subjectId: p.playerEntityId, knowerIds: ids }),
        ]);

  const reels = ids.flatMap((id): PresentQuiParle[] => {
    const entite = entites.find((e) => e.id === id);
    // Une entité que la personne qui joue ne peut pas lire ne se nomme pas (règle 11).
    if (!entite) return [];
    const etat = zRuntimeState.safeParse(etats.find((e) => e.entity_id === id)?.state).data;
    if (etat?.conditions.some((c) => SANS_GESTE.has(c))) return [];
    const lire = (type: string) => blocs.filter((b) => b.entity_id === id && b.block_type === type);
    const fiche = zStatblockBlockData.safeParse(lire("statblock")[0]?.data).data;
    // Un loup ne croise pas les bras : les bêtes et les monstres n'ont pas de gestes d'habitant.
    if (fiche && !/^human/i.test(fiche.creature_type.trim())) return [];
    const personnalite = zPersonalityBlockData.safeParse(lire("personality")[0]?.data).data;
    const inventaire = zInventoryBlockData.safeParse(lire("inventory")[0]?.data).data;
    const infobox = lire("infobox").flatMap((b) => zInfoboxBlockData.safeParse(b.data).data?.entries ?? []);
    const travailleur = scene.life?.locationId === scene.locationId ? scene.life.workers.find((w) => w.entityId === id) : undefined;
    const attitude = attitudes.find((a) => a.source_entity_id === id);
    const ressenti = axesDepuisJson(attitude?.axes) ?? {};
    const amitie = amitieDansLaScene(scene, id, ressenti.friendship_hostility ?? null);
    return [
      {
        id,
        name: surnoms.get(id) ?? entite.name,
        archetype:
          travailleur?.archetype ??
          (travailleur?.seed !== undefined ? archetypeCalcule(scene, travailleur.seed) : null) ??
          archetypeDeVie({ routine: personnalite?.routine ?? null, metier: metierDesEntrees(infobox) }).key,
        poles: personnalite?.poles ?? [],
        motive: personnalite?.motive ?? null,
        ressenti: amitie === null ? ressenti : { ...ressenti, friendship_hostility: amitie },
        facade: axesDepuisJson(attitude?.shown_axes),
        objets: (inventaire?.items ?? []).flatMap((i) => (i.concealed || i.equipped === false ? [] : "ref" in i ? (i.ref.kind === "rule" ? [{ nom: i.ref.key }] : []) : [{ nom: i.label }])),
        // Un seul objet venu du récit par personne : sinon l'inventaire gonflerait à chaque tour.
        peutRecevoir: inventaire !== undefined && !inventaire.items.some((i) => i.id.startsWith("recit-")),
        parle: personnalite && parlerConnu(personnalite.speech) ? personnalite.speech : null,
        parlerDejaEntendu: facettes.get(id)?.has("speech") ?? false,
        humeur: scene.present.find((x) => x.entityId === id)?.disposition,
        aUneFiche: fiche !== undefined,
        // Ce que sa page montre déjà à la personne qui joue n'est plus une confidence.
        confidences: personnalite ? confidencesPossibles({ personality: personnalite, known: facettes.get(id) ?? new Set(), lisibles: { bloc: ["public", "players"].includes(lire("personality")[0]!.visibility_level) } }) : [],
        sait: savoirs.filter((k) => k.knowerId === id),
      },
    ];
  });

  const esquisses = esquissesIci(scene).map((s): PresentQuiParle => {
    const graine = graineCalculee(s.id);
    const amitie = amitieDansLaScene(scene, s.id, null);
    return {
      id: s.id,
      name: s.name,
      archetype: graine === null ? null : archetypeCalcule(scene, graine),
      poles: [],
      motive: null,
      ressenti: amitie === null ? {} : { friendship_hostility: amitie },
      facade: null,
      objets: [],
      peutRecevoir: true,
      parle: null,
      // Tirée à graine fixe, sa façon de parler reste la même ; elle se dit tant qu'on fait connaissance.
      parlerDejaEntendu: s.timesSpoken > 0,
      humeur: s.disposition,
      aUneFiche: false,
      confidences: [],
      sait: [],
    };
  });
  return [...reels, ...esquisses];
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

async function ecrireSaFaconDeParler(supabase: TypedClient, p: ParamsPresentsDuTour, parole: { id: string; parle: { register: string; tics: readonly string[] } }): Promise<boolean> {
  const [bloc] = await listBlocksByTypesForEntities(supabase, [parole.id], ["personality"]);
  const speech = { register: parole.parle.register, tics: [...parole.parle.tics] };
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
