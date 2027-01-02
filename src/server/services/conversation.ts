import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { blockLabel } from "@/src/core/ai/npcPortrait";
import { zIntrigueState } from "@/src/core/intrigues/progress";
import { templateByKey } from "@/src/core/intrigues/gabaritsDeSuite";
import { applyDelta } from "@/src/core/psyche/apply";
import { dispositionEnvers } from "@/src/core/psyche/disposition";
import type { RelationshipAxisKey } from "@/src/core/psyche/keys";
import {
  conversationSuivante,
  decider,
  contenuDeLaReponse,
  dresserLesSujets,
  echangesFaits,
  entiteDuSujet,
  estUnMarche,
  facetteDemandee,
  mensongeDecele,
  patienceDe,
  questionPosee,
  rangerLaConversation,
  sujetsDejaDemandes,
  type CleDeSujet,
  type Decision,
  type EchangeDuTour,
  type EntiteConnue,
  type Etape,
  type ResultatInfluence,
  type SavoirDuSujet,
  type SorteDeReplique,
  type Sujet,
} from "@/src/core/rules/conversation";
import { motDuPays, type Accent } from "@/src/core/plume/accents";
import type { Langue } from "@/src/core/plume/niveauDeLangue";
import { direAvecSaVoix, type VoixEcrites } from "@/src/core/plume/voix";
import { faconDeParler } from "@/src/core/rules/presentsDuTour";
import { composerLaReplique, faitDeLaReplique, maniereDe, tonDe } from "@/src/core/rules/repliques";
import type { ConversationVue } from "@/lib/solo/types";
import { modificateurJetPnj } from "@/src/core/rules/npcRolls";
import { absentNomme, demandeOu, legendeDite, type PresentQuiParle } from "@/src/core/rules/parolesDuTour";
import { lirePhraseDeConversation, peutOuvrirUneConversation, type PhraseDeConversation } from "@/src/core/rules/phraseDeConversation";
import { cerclesDe, savoirDuSujet, sujetsFixesDe, type EntiteDuMonde, type FaitsDesSujetsFixes, type IntrigueEnCours, type MondeDuSavoir, type PageDuSujet, type QuiRepond } from "@/src/core/rules/savoirDesSujets";
import { ecouteDe, peutLuiParler, saisitLesNuances } from "@/src/core/rules/barriereDeLaLangue";
import { versionTraduite } from "@/src/core/rules/traduction";
import { direQuIlArrange, direSelonLInterprete } from "@/src/i18n/barriereFr";
import { parleLaLangueDesSiens } from "@/src/core/rules/languesDUnePersonne";
import type { SceneState } from "@/src/core/rules/scene";
import { graineCalculee, paroleDeLaScene, villeDeLaScene, type SceneLife } from "@/src/core/rules/sceneLife";
import { facetteDeLoi } from "@/src/core/worldgen/loi";
import { apprendreLesNouvelles } from "@/src/core/worldgen/nouvelles";
import { sujetTuIci } from "@/src/core/worldgen/paroleEnVille";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { contestationsDites, direLeRegimeDIci } from "@/src/core/worldgen/politiqueEnVille";
import { nouvelleDuTrone, troneSuIci } from "@/src/core/worldgen/troneEnVille";
import { esquissesIci } from "@/src/core/rules/scenePresence";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zPriceListBlockData } from "@/src/core/schemas/blocks/priceList";
import { zQuestBlockData } from "@/src/core/schemas/blocks/quest";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { metierDesEntrees } from "@/src/core/worldgen/lifeArchetype";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { TEMOIGNAGES_LABEL, type Absent } from "@/src/core/worldgen/testimony";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { listBlocksByTypesForEntities, listBlocksOfTypeForWorld, type BlockRow } from "@/src/server/repos/blocks";
import { listEntitiesForWorld } from "@/src/server/repos/entities";
import { listDiscoveriesForUser } from "@/src/server/repos/entityDiscoveries";
import { listTrueNamesForEntities } from "@/src/server/repos/entityTrueNames";
import { insertNpcKnowledge } from "@/src/server/repos/npcKnowledge";
import { listAllRelationsForWorld, listNotablePagesForCity } from "@/src/server/repos/relations";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { accentEntendu } from "@/src/server/services/accents";
import { absentsDontParler } from "@/src/server/services/absents";
import { appliquerAveu } from "@/src/server/services/aveux";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { discoverEntity } from "@/src/server/services/discoveries";
import { ceQuOnDitDesSiens } from "@/src/i18n/naissancesFr";
import { prochesDontParler } from "@/src/server/services/famillesDeLaScene";
import { lireLesPresents, quiPeutParler } from "@/src/server/services/lesPresents";
import { revelerNomsDits } from "@/src/server/services/nomPourLaTable";
import { langueEnvers } from "@/src/server/services/niveauDeLangue";
import { legendesDeLaVille, vieDeLAbsent, type ParamsDeLaParole, type ParoleDite } from "@/src/server/services/parolesDuTour";
import { enseigneIci, jouerLeMarche, lireLeMarche, sousListe, sujetsDuMarche, type Marche, type MarcheJoue, type MondeDuMarche } from "@/src/server/services/monnaieDuSavoir";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { addAttitudeEvent } from "@/src/server/services/psyche";
import { raconterSaReputation } from "@/src/server/services/reputation";
import { serverRng } from "@/src/server/services/rng";
import { promoteSketch, revelerEsquissesNommees } from "@/src/server/services/sceneSketches";
import { readReglagesDeLaParole } from "@/src/server/services/tableSettings";
import { noterTemoignage } from "@/src/server/services/testimony";
import { firstParagraphByEntity, knownAsByTarget, lecteursDuTour, secretsByEntity } from "@/src/server/services/turnContext";
import { buildViewerForWorld } from "@/src/server/services/visibility";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-228 (ADR 0183, `specs/module-joueur-et-solo.md` §B4) — Parler à un présent
 * par sujets, sans modèle. Deux temps :
 *
 * 1. `preparerLaConversation`, avant le tour : la phrase (ou le choix dans la
 *    liste) est ramenée à une personne et à un sujet. Sujet non reconnu : la
 *    liste, sans jouer de tour. Reconnu : l'échange à jouer, et s'il faut
 *    d'abord l'action Influence.
 * 2. `jouerLEchange`, dans les suites du tour (`presentsDuTour.ts`) : la réponse
 *    décidée, ses effets, et ce que le journal garde.
 *
 * Règle 5 : l'écran ne reçoit que les sujets (libellé, neuf ou abordé) et la
 * réponse décidée. L'issue et l'étape vont dans le détail réservé au MJ.
 *
 * Coût (docs/QUOTAS.md) : rien pour une phrase qui ne parle à personne. Sinon,
 * quatre lectures pour reconnaître le sujet, puis une douzaine, groupées, pour
 * savoir ce que la personne en sait ; autant au moment de jouer. Les lectures
 * de famille, de légendes et de proches seulement pour leur sujet.
 */

export type ConversationPreparee =
  | { kind: "sujets"; message: string; conversation: ConversationVue }
  /** Un sujet choisi dans la liste qui se joue comme un tour ordinaire (« Du travail », « Le commerce » sans carte). */
  | { kind: "tour" }
  | { kind: "echange"; echange: EchangeDuTour; /** Ce qu'elle dit en hésitant ; `null` : elle a déjà décidé. */ hesite: string | null };

interface QuiParle {
  worldId: string;
  campaignId: string;
  callerId: string;
  playerEntityId: string;
}

const MINUTES_D_UN_ECHANGE = 1;
const MINUTES_D_UNE_LEGENDE = 10;

/** Les entités dont on peut parler. Une carte et une quête sont des outils, pas des sujets. */
const DONT_ON_PARLE = new Set(["character", "npc", "location", "faction", "item", "creature", "event"]);

const PROCHES_DITS = 3;

interface Connaissances {
  entites: Map<string, EntiteDuMonde>;
  /** Ce que le personnage connaît de nom. */
  connues: EntiteDuMonde[];
  slugs: ReadonlyMap<string, string>;
}

async function lireLesConnaissances(supabase: TypedClient, p: QuiParle, presents: readonly PresentQuiParle[]): Promise<Connaissances> {
  const [lignes, decouvertes, surnoms] = await Promise.all([listEntitiesForWorld(supabase, p.worldId), listDiscoveriesForUser(supabase, p.campaignId, p.callerId), knownAsByTarget(supabase, p.playerEntityId)]);
  const entites = new Map(lignes.map((e) => [e.id, { id: e.id, name: surnoms.get(e.id) ?? e.name, kind: e.entity_kind }]));
  const ici = new Set(presents.map((x) => x.id));
  return { slugs: new Map(lignes.map((e) => [e.id, e.slug])), entites, connues: [...entites.values()].filter((e) => e.id !== p.playerEntityId && DONT_ON_PARLE.has(e.kind) && (decouvertes.has(e.id) || ici.has(e.id))) };
}

type ReglagesDeLaParole = { graine: number; voix: VoixEcrites; themesDurs?: boolean };

interface SavoirPret {
  reglages: ReglagesDeLaParole;
  qui: QuiRepond;
  monde: MondeDuSavoir;
  fixes: FaitsDesSujetsFixes;
  enQuete: ReadonlySet<string>;
  /** V4-275 : ce que le marché du savoir lit de plus, dans les mêmes lectures. */
  duMarche: Pick<MondeDuMarche, "pages" | "affaires">;
}

const deLaPage = (blocs: readonly BlockRow[], id: string, type: string) => blocs.filter((b) => b.entity_id === id && b.block_type === type);
const lisible = (b: BlockRow) => b.visibility_level === "public" || b.visibility_level === "players";

/** Le métier que tout le monde lui connaît : jamais celui que sa page réserve au MJ. */
const metierDe = (blocs: readonly BlockRow[], id: string, aSoi = false): string | null =>
  metierDesEntrees(deLaPage(blocs, id, "infobox").flatMap((b) => (aSoi || lisible(b) ? (zInfoboxBlockData.safeParse(b.data).data?.entries ?? []) : [])));

/** Ce qu'on a dit d'une page n'est pas ce qu'elle est : un témoignage ne se répète pas comme une description. */
const sansTemoignages = (blocs: readonly BlockRow[]) => blocs.filter((b) => b.block_type === "text" && blockLabel(b) !== TEMOIGNAGES_LABEL);

/** Tout ce que la personne visée sait, et le monde où elle le sait. `cle` : ce qui ne se lit que pour un sujet. */
async function lireSonSavoir(supabase: TypedClient, p: QuiParle, t: { scene: SceneState; present: PresentQuiParle; presents: readonly PresentQuiParle[]; entites: Map<string, EntiteDuMonde>; cle: CleDeSujet | null }): Promise<SavoirPret> {
  const { scene, present } = t;
  const life = scene.life?.locationId === scene.locationId ? scene.life : undefined;
  const cityId = life?.cityId ?? null;
  const reelle = t.entites.has(present.id);
  const [reglages, relations, blocsDuMonde, blocs, vrais, viewer, pages, legendes] = await Promise.all([
    readReglagesDeLaParole(supabase, p.campaignId),
    listAllRelationsForWorld(supabase, p.worldId),
    listBlocksOfTypeForWorld(supabase, p.worldId, ["intrigue", "quest"]),
    listBlocksByTypesForEntities(supabase, [scene.locationId, ...(reelle ? [present.id] : [])], ["text", "infobox", "price_list"]),
    reelle ? listTrueNamesForEntities(supabase, [present.id]) : Promise.resolve([]),
    buildViewerForWorld(supabase, p.worldId, p.callerId),
    reelle && cityId ? listNotablePagesForCity(supabase, p.worldId, cityId) : Promise.resolve(new Map<string, string>()),
    t.cle === "news" ? legendesDeLaVille(supabase, p.worldId, scene) : Promise.resolve(null),
  ]);
  const { graine } = reglages;
  const lecteurs = lecteursDuTour(viewer, p.campaignId);
  const textes = sansTemoignages(blocs);
  const secrets = secretsByEntity(textes, lecteurs);

  const intrigues = blocsDuMonde.flatMap((b): IntrigueEnCours[] => {
    const lue = b.block_type === "intrigue" ? zIntrigueState.safeParse(b.data).data : undefined;
    const gabarit = lue?.status === "active" ? templateByKey(lue.templateKey) : undefined;
    if (!lue || !gabarit) return [];
    const tenus = gabarit.roles.flatMap((r) => (lue.roles[r.key] ? [{ id: lue.roles[r.key]!, kind: r.kind }] : []));
    return [{ dit: lue.dressing?.summary ?? gabarit.summary, meneurs: new Set(tenus.filter((r) => r.kind === "instigator" || r.kind === "accomplice").map((r) => r.id)), gens: new Set(tenus.map((r) => r.id)) }];
  });
  const affaires = blocsDuMonde.flatMap((b): MondeDuMarche["affaires"][number][] => {
    const lue = b.block_type === "intrigue" ? zIntrigueState.safeParse(b.data).data : undefined;
    const gabarit = lue ? templateByKey(lue.templateKey) : undefined;
    if (!lue || !gabarit) return [];
    const tenus = (sortes: readonly string[]) => gabarit.roles.flatMap((r) => (sortes.includes(r.kind) && lue.roles[r.key] ? [lue.roles[r.key]!] : []));
    return [{ seed: lue.seed, active: lue.status === "active", meneurs: tenus(["instigator"]), victimes: tenus(["target", "victim"]) }];
  });
  const quetes = blocsDuMonde.flatMap((b) => (b.block_type === "quest" && zQuestBlockData.safeParse(b.data).data?.state === "in_progress" ? [JSON.stringify(b.data)] : []));

  const veutLaFamille = reelle && cityId && life && (t.cle === null || t.cle === "family");
  const familles = veutLaFamille
    ? await prochesDontParler(supabase, { worldId: p.worldId, campaignId: p.campaignId, cityId, settlement: life.settlement, day: scene.time.day, presents: [{ id: present.id, nom: t.entites.get(present.id)!.name }], pages })
    : null;
  const proches = (familles?.proches.get(present.id) ?? []).slice(0, PROCHES_DITS).map((k) => ({ id: k.id, label: t.entites.get(pages.get(k.id) ?? "")?.name ?? k.label }));
  const foyer = familles?.foyers.get(present.id);

  const travailleIci = !reelle && life ? [{ from: present.id, type: "works_at", to: scene.locationId, secret: false }] : [];
  return {
    reglages,
    qui: {
      present,
      metier: metierDe(blocs, present.id, true) ?? (reelle ? null : present.name.split(",")[0]!.trim()),
      vraiNom: vrais[0]?.trueName ?? scene.sketches.find((s) => s.id === present.id)?.trueName ?? null,
      secret: secrets.get(present.id) ?? null,
    },
    monde: {
      graine,
      day: scene.time.day,
      hour: scene.time.hour,
      lieuId: scene.locationId,
      cityId,
      entites: t.entites,
      liens: [...travailleIci, ...relations.map((r) => ({ from: r.source_entity_id, type: String(r.relation_type), to: r.target_entity_id, secret: r.visibility_level !== "public" && r.visibility_level !== "players" }))].filter((l) => l.from !== p.playerEntityId && l.to !== p.playerEntityId),
      intrigues,
      presentIds: new Set(t.presents.map((x) => x.id)),
    },
    fixes: {
      lieu: { description: firstParagraphByEntity(textes.filter((b) => b.entity_id === scene.locationId), lecteurs.joueur).get(scene.locationId) ?? null, secret: secrets.get(scene.locationId) ?? null },
      nouvelles: [...contestationsDites(life?.settlement.history_present?.politics), ...(life?.news ?? []).flatMap((n) => (n.change === "event" && n.name ? [{ id: n.id, phrase: n.name, ...(n.genre ? { genre: n.genre } : {}) }] : []))],
      ...confidencesDIci(scene),
      legende: legendes ? legendeDite({ graine, informateurId: present.id, ...legendes }) : null,
      offres: deLaPage(blocs, scene.locationId, "price_list").flatMap((b) => (lisible(b) ? (zPriceListBlockData.safeParse(b.data).data?.offers.map((o) => o.label) ?? []) : [])),
      proches,
      ...(foyer ? { siens: ceQuOnDitDesSiens(foyer, reglages.themesDurs === true) } : {}),
      ...(t.cle === "news" && life ? troneDesNouvelles(scene, life, relations, t.entites) : {}),
    },
    enQuete: new Set([...t.entites.keys()].filter((id) => quetes.some((q) => q.includes(id)))),
    duMarche: { pages, affaires },
  };
}

/** V4-347 — la version vraie de ce que la ville où l'on est ne dit qu'à qui a sa confiance. Déjà dans la scène : aucune lecture. */
function confidencesDIci(scene: SceneState): Pick<FaitsDesSujetsFixes, "confidences"> {
  const parole = scene.fils ? paroleDeLaScene(scene) : null;
  if (!parole) return {};
  const confidences = scene.fils!.faits.flatMap((f) => (f.villeId === parole.cityId && f.enConfidence ? [{ id: f.id, phrase: f.enConfidence.phrase, tu: sujetTuIci(parole, { key: f.genre, cityId: f.origine ?? f.villeId }) !== null }] : []));
  return confidences.length > 0 ? { confidences } : {};
}

/** V4-347 — ce que le personnage vient d'apprendre en confidence : il pourra le porter ailleurs. */
function apresLaConfidence(scene: SceneState, effet: Etape["effet"]): SceneState {
  const nouvelle = effet?.genre === "confidence" ? scene.fils?.faits.find((f) => f.id === effet.faitId)?.enConfidence?.nouvelle : undefined;
  return nouvelle ? { ...scene, nouvellesSues: apprendreLesNouvelles(scene.nouvellesSues, [{ ...nouvelle, dites: [], voix: "market" }], scene.time.day * 24 + scene.time.hour) } : scene;
}

/**
 * V4-325 — qui gouverne la ville où l'on est, tel qu'on le sait ici (le
 * trouble de l'année arrive après son délai de route), et la page de l'État
 * dont elle fait partie, qui reçoit ce qu'on en apprend. Tout est déjà lu :
 * aucune requête de plus.
 */
function troneDesNouvelles(scene: SceneState, life: SceneLife, relations: readonly { source_entity_id: string; target_entity_id: string; relation_type: unknown }[], entites: ReadonlyMap<string, EntiteDuMonde>): Pick<FaitsDesSujetsFixes, "trone"> {
  const page = life.settlement.history_present?.throne;
  // V4-277 : et qui fait la loi, là où l'histoire le sait.
  const pouvoir = direLeRegimeDIci(life.settlement.history_present);
  if (!page && pouvoir === null) return {};
  const cityId = life.cityId ?? null;
  const etatId = cityId ? relations.find((r) => r.source_entity_id === cityId && r.relation_type === "part_of" && entites.get(r.target_entity_id)?.kind === "faction")?.target_entity_id : undefined;
  const etat = etatId ? { id: etatId, label: entites.get(etatId)!.name } : null;
  const trone = page ? nouvelleDuTrone(troneSuIci(page, scene.delaisDeNouvelles, cityId, scene.time.day * 24 + scene.time.hour), etat?.label ?? null) : null;
  return { trone: { dit: [trone, pouvoir].filter((x) => x !== null).join(" "), etat } };
}

async function lireLaPage(supabase: TypedClient, p: QuiParle, scene: SceneState, entiteId: string): Promise<PageDuSujet> {
  const absent: Absent = { id: entiteId, notableId: null, label: "" };
  const [blocs, viewer, vie] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [entiteId], ["text", "infobox", "personality"]),
    buildViewerForWorld(supabase, p.worldId, p.callerId),
    vieDeLAbsent(supabase, p.campaignId, scene, absent),
  ]);
  const lecteurs = lecteursDuTour(viewer, p.campaignId);
  const textes = sansTemoignages(blocs);
  return {
    metier: metierDe(blocs, entiteId),
    description: firstParagraphByEntity(textes, lecteurs.joueur).get(entiteId) ?? null,
    secret: secretsByEntity(textes, lecteurs).get(entiteId) ?? null,
    aspiration: deLaPage(blocs, entiteId, "personality").flatMap((b) => zPersonalityBlockData.safeParse(b.data).data?.aspirations ?? [])[0]?.text ?? null,
    vie,
  };
}

/** Elle feint envers le personnage, ou dissimule par tempérament. */
const DISSIMULE = -34;
const dissimule = (x: PresentQuiParle) => x.facade !== null || x.poles.some((q) => q.key === "frankness_concealment" && q.value <= DISSIMULE);

interface Jugement {
  decision: Decision;
  savoir: SavoirDuSujet;
  conge: boolean;
}

function juger(t: { scene: SceneState; pc: string; present: PresentQuiParle; cle: CleDeSujet; savoir: SavoirDuSujet; influence?: ResultatInfluence }): Jugement {
  const conv = t.scene.conversations?.find((c) => c.avec === t.present.id);
  const disposition = dispositionEnvers(t.present.ressenti);
  const patience = patienceDe({ interet: t.present.ressenti.interest_indifference ?? 0, disposition });
  const conge = patience !== null && echangesFaits(conv, t.scene.time) >= patience;
  const decision = decider({ savoir: t.savoir, dites: conv?.dites ?? [], cle: t.cle, disposition, dissimule: dissimule(t.present), influence: t.influence ?? null, langueDesSiens: parleLaLangueDesSiens(t.scene, t.pc, t.present) });
  return { conge, savoir: t.savoir, decision: conge ? { issue: "refuse", sorte: "prendre_conge", etape: null } : decision };
}

type PourLeMarche = { scene: SceneState; present: PresentQuiParle; entites: Map<string, EntiteDuMonde>; connues: readonly EntiteDuMonde[]; pret: SavoirPret };
const mondeDuMarche = (p: QuiParle, t: PourLeMarche): MondeDuMarche => ({ scene: t.scene, present: t.present, playerEntityId: p.playerEntityId, graine: t.pret.reglages.graine, cityId: t.pret.monde.cityId, entites: t.entites, connues: t.connues, liens: t.pret.monde.liens, ...t.pret.duMarche });

const LISTE = new Intl.ListFormat("fr", { type: "disjunction" });

function montrerLesSujets(t: { present: PresentQuiParle; nom: string; pret: SavoirPret; connues: readonly EntiteDuMonde[]; scene: SceneState; salut: string | null; marche: Marche | null; seulement?: readonly CleDeSujet[] }): Extract<ConversationPreparee, { kind: "sujets" }> {
  const { present, pret } = t;
  const cercle = cerclesDe(present, pret.monde);
  const connues: EntiteConnue[] = t.connues
    .filter((e) => e.id !== present.id && e.id !== t.scene.locationId)
    .map((e) => ({ id: e.id, name: e.name, present: pret.monde.presentIds.has(e.id), enQuete: pret.enQuete.has(e.id) }));
  const abordes = new Set([...sujetsDejaDemandes(present.sait), ...(t.scene.conversations?.find((c) => c.avec === present.id)?.abordes ?? [])]);
  const tous = dresserLesSujets({ fixes: [...sujetsFixesDe(pret.qui, pret.fixes, pret.monde), ...(t.marche ? sujetsDuMarche(t.marche) : [])], connues, duSavoir: new Set(connues.filter((e) => cercle(e.id) !== null).map((e) => e.id)), abordes });
  // Deux noms possibles : eux seuls, même si la personne n'en sait rien (elle le dira).
  const vises = t.seulement ?? [];
  const sujets = vises.length > 0 ? vises.map((cle): Sujet => tous.find((s) => s.cle === cle) ?? { cle, libelle: connues.find((e) => `ent-${e.id}` === cle)?.name ?? cle, etat: abordes.has(cle) ? "aborde" : "neuf" }) : tous;
  return { kind: "sujets", message: `${t.salut ? `${t.salut} ` : ""}De quoi parler avec ${t.nom} : ${LISTE.format(sujets.map((s) => s.libelle))} ? Aucun tour n'est passé.`, conversation: { npc: { id: present.id, nom: t.nom }, sujets, sansTour: true, ...(t.salut ? { salut: t.salut } : {}) } };
}

/**
 * Avant le tour : la phrase ou le choix ouvre-t-il un échange ? `null` : non, le
 * tour se joue comme avant. `avecModele` : un modèle peut répondre à une question
 * ouverte que le lexique ne reconnaît pas ; au cran « sans récit », c'est la liste.
 */
export async function preparerLaConversation(
  supabase: TypedClient,
  p: QuiParle & { text: string; sujet: { npcId: string; cle: CleDeSujet | null } | null; avecModele: () => Promise<boolean> }
): Promise<ConversationPreparee | null> {
  if (!p.sujet && !peutOuvrirUneConversation(p.text)) return null;
  const [admin, scene] = await Promise.all([isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }), getSceneState(supabase, p.campaignId)]);
  if (!admin || !scene || scene.activeCombatId) return null;
  const presents = await lireLesPresents(supabase, p, scene, quiPeutParler(scene, p.playerEntityId));
  if (presents.length === 0) return null;
  const { entites, connues } = await lireLesConnaissances(supabase, p, presents);

  const lue: PhraseDeConversation | null = p.sujet
    ? { npcId: p.sujet.npcId, cles: p.sujet.cle ? [p.sujet.cle] : [], vague: false }
    : lirePhraseDeConversation(p.text, { presents, ouverteAvec: conversationOuverte(scene), connues, lieuId: scene.locationId });
  const present = presents.find((x) => x.id === lue?.npcId);
  if (!lue || !present) return null;
  // V4-378 : sans langue commune, aucun sujet ne passe : le tour se joue, et `direLaParole` dit ce qu'il en reste.
  const ecoute = ecouteDe(scene, p.playerEntityId, present);
  if (!peutLuiParler(ecoute)) return p.sujet ? { kind: "tour" } : null;
  const nuances = saisitLesNuances(ecoute);
  // Une clé reçue de l'écran ne vaut que pour ce que le personnage connaît.
  const cles = lue.cles.filter((c) => { const id = entiteDuSujet(c); return id === null || connues.some((e) => e.id === id); });

  if (cles.length !== 1) {
    if (!p.sujet && cles.length === 0) {
      if (lue.vague && (await p.avecModele())) return null;
      // « Où est le forgeron ? » : un habitant que le personnage ne connaît pas de nom se demande encore ainsi (V4-22).
      if (demandeOu(p.text) && absentNomme(p.text, await absentsDontParler(supabase, { ...p, scene, presentIds: presents.map((x) => x.id) }), presents)) return null;
    }
    const pret = await lireSonSavoir(supabase, p, { scene, present, presents, entites, cle: null });
    const marche = nuances ? await lireLeMarche(supabase, p, mondeDuMarche(p, { scene, present, entites, connues, pret })) : null;
    // Aborder quelqu'un sans rien demander : la personne salue, et attend.
    const salue = cles.length === 0 && conversationOuverte(scene) !== present.id;
    const [accent, langue] = salue ? await Promise.all([accentEntendu(supabase, { worldId: p.worldId, scene, personneId: present.id }), langueEnvers(supabase, { ...p, scene, present, graine: pret.reglages.graine })]) : [null, null];
    const salut = langue ? faitDeLaReplique({ nom: present.name, sorte: "saluer", ...repliqueDe({ reglages: pret.reglages, accent, langue, present, scene, cle: null, sorte: "saluer", entites }) }) : null;
    return montrerLesSujets({ present, nom: present.name, pret, connues, scene, salut, marche, ...(cles.length > 1 ? { seulement: cles } : {}) });
  }

  const cle = cles[0]!;
  // Demander du travail joue le tour : `quetesDuTour` (V4-24) offre une quête, refuse, ou n'a rien à confier.
  const tourOrdinaire = p.sujet ? ({ kind: "tour" } as const) : null;
  if (cle === "quest") return tourOrdinaire;
  // V4-378 : un secret ne se marchande pas à demi-mot.
  if (!nuances && (cle === "offer" || cle === "ask" || estUnMarche(cle))) return tourOrdinaire;
  if (cle === "offer" || cle === "ask") {
    // V4-275 : ce qu'on propose et ce qu'on demande se choisit dans une seconde liste, sans passer de tour.
    const pret = await lireSonSavoir(supabase, p, { scene, present, presents, entites, cle: null });
    const liste = sousListe(cle, await lireLeMarche(supabase, p, mondeDuMarche(p, { scene, present, entites, connues, pret })), cle === "ask" && (await enseigneIci(supabase, p)));
    if (!liste) return tourOrdinaire;
    return { kind: "sujets", message: liste.note, conversation: { npc: { id: present.id, nom: present.name }, sujets: liste.sujets, note: liste.note, sansTour: true } };
  }
  if (estUnMarche(cle)) return { kind: "echange", echange: { npcId: present.id, cle, minutes: MINUTES_D_UN_ECHANGE }, hesite: null };
  const savoir = await savoirSur(supabase, p, { scene, present, presents, entites, cle });
  // Rien à la carte : la phrase garde le chemin qu'elle avait.
  if (cle === "trade" && savoir.etapes.length === 0) return tourOrdinaire;
  const { decision } = juger({ scene, pc: p.playerEntityId, present, cle, savoir });
  return { kind: "echange", echange: { npcId: present.id, cle, minutes: decision.issue === "dit" && decision.etape?.longue ? MINUTES_D_UNE_LEGENDE : MINUTES_D_UN_ECHANGE }, hesite: decision.issue === "hesite" ? faitDeLaReplique({ nom: present.name, sorte: "hesiter", ...(await repliqueLue(supabase, p, { present, scene, cle, sorte: "hesiter", entites })) }) : null };
}

interface AReplique {
  present: PresentQuiParle;
  scene: SceneState;
  cle: CleDeSujet | null;
  sorte: SorteDeReplique;
  entites: ReadonlyMap<string, EntiteDuMonde>;
  dit?: string | null;
  nue?: boolean;
  vers?: string | null;
  /** V4-311 : les tournures lues récemment dans la partie. */
  dejaDites?: readonly string[];
}

async function repliqueLue(supabase: TypedClient, p: QuiParle, t: AReplique) {
  const reglages = await readReglagesDeLaParole(supabase, p.campaignId);
  const [accent, langue] = await Promise.all([accentEntendu(supabase, { worldId: p.worldId, scene: t.scene, personneId: t.present.id }), langueEnvers(supabase, { ...p, scene: t.scene, present: t.present, graine: reglages.graine })]);
  return repliqueDe({ ...t, reglages, accent, langue });
}

/** La réplique d'une personne, avec sa façon de parler, son niveau de langue (V4-318), l'attitude qu'elle montre (V4-229), son accent (V4-310) et sa voix (V4-309). */
function repliqueDe(p: AReplique & { reglages: ReglagesDeLaParole; accent: Accent | null; langue: Langue }): { replique: string; incise: string | null; tournure: string } {
  const { present } = p;
  const { graine } = p.reglages;
  const conv = p.scene.conversations?.find((c) => c.avec === present.id);
  const echange = echangesFaits(conv, p.scene.time);
  const maniere = maniereDe({ graine, pnj: present.id, register: present.parle?.register ?? null });
  const { texte, tournure } = composerLaReplique({
    graine,
    pnj: present.id,
    cle: p.cle,
    echange,
    sorte: p.sorte,
    maniere,
    ton: tonDe(present),
    tics: present.parle?.tics ?? [],
    dit: p.dit ?? null,
    ...(p.nue ? { nue: true } : {}),
    vers: p.vers ?? null,
    derniere: conv?.tournure ?? null,
    ...(p.dejaDites ? { dejaDites: p.dejaDites } : {}),
    langue: p.langue,
  });
  const graineDite = deriveSeed(graine, "voix-dite", present.id, p.cle ?? "", String(echange), p.sorte);
  const { voix } = p.reglages;
  // Qui parle familièrement laisse échapper un mot de chez soi.
  const mot = p.accent && maniere === "familier" && voix !== "non" ? motDuPays({ mots: p.accent.mots, sorte: p.sorte, graine: graineDite, legeres: voix === "legeres" }) : null;
  const dite = direAvecSaVoix({
    texte,
    // Une esquisse n'a pas de fiche : la sienne se retire à l'identique, comme dans `presentsDuTour`.
    facon: (present.parle ?? faconDeParler(graine, present.id, present.archetype)).voice ?? null,
    noms: [present.name, ...[...p.entites.values()].map((e) => e.name), ...(p.vers ? [p.vers] : [])],
    accent: p.accent,
    reglage: voix,
    populaire: p.langue.niveau === "populaire",
    graine: graineDite,
    // Un salut ou une hésitation ne passent pas de tour : la voix se dit avec la première vraie réponse.
    premiere: echange === 0 && p.sorte !== "saluer" && p.sorte !== "hesiter",
  });
  return { replique: mot ? `${mot} ${dite.texte}` : dite.texte, incise: dite.incise, tournure };
}

/** La dernière personne à qui l'on a parlé, tant que la conversation dure. */
const conversationOuverte = (scene: SceneState): string | null => {
  const derniere = scene.conversations?.at(-1);
  return derniere && echangesFaits(derniere, scene.time) > 0 ? derniere.avec : null;
};

type Lecture = { scene: SceneState; present: PresentQuiParle; presents: readonly PresentQuiParle[]; entites: Map<string, EntiteDuMonde>; cle: CleDeSujet };

async function savoirSur(supabase: TypedClient, p: QuiParle, t: Lecture): Promise<SavoirDuSujet> {
  const entite = entiteDuSujet(t.cle);
  const [pret, page] = await Promise.all([lireSonSavoir(supabase, p, t), entite && entite !== t.present.id && t.entites.has(entite) ? lireLaPage(supabase, p, t.scene, entite) : Promise.resolve(null)]);
  const savoir = savoirDuSujet({ qui: pret.qui, cle: t.cle, page, fixes: pret.fixes, monde: pret.monde });
  // V4-378 : à demi compris, on n'en tire que ce qui se dit à tout le monde.
  return saisitLesNuances(ecouteDe(t.scene, p.playerEntityId, t.present)) ? savoir : { ...savoir, etapes: savoir.etapes.filter((e) => e.couche === "ouverte") };
}

export interface EchangeJoue extends ParoleDite {
  /** Ce que le journal garde pour tout le monde. */
  auJournal: { npc: string; cle: CleDeSujet; sorte: string; texte: string; tournure: string };
  /** V4-230 : ce que l'écran montre après l'échange ; il se lit sur la réplique, vraie ou fausse. */
  pourLaListe: SuiteDeLEchange;
  /** L'issue réelle et l'étape : pour le MJ seul. */
  pourLeMj: Record<string, unknown>;
  sceneARelire: boolean;
}

/** Ce qui suit un échange, avant de relire la liste (`suiteDeLaConversation`). */
export interface SuiteDeLEchange {
  npcId: string;
  /** La personne vient de prendre congé. */
  conge: boolean;
  /** Les pages que la réponse a complétées ou fait connaître. */
  appris: string[];
}

/** Joue l'échange du tour : la décision, la réplique et leurs effets, tous liés au tour (« Annuler ce tour » les défait). */
export async function jouerLEchange(supabase: TypedClient, p: ParamsDeLaParole, t: { scene: SceneState; presents: readonly PresentQuiParle[]; echange: EchangeDuTour; dejaDites?: readonly string[] }): Promise<EchangeJoue | null> {
  const { cle } = t.echange;
  let { scene, presents } = t;
  let present = presents.find((x) => x.id === t.echange.npcId);
  if (!present) return null;

  // Une personne calculée qui dit qui elle est reçoit sa page et son nom, comme quand on la garde.
  const seNomme = cle === "self" && graineCalculee(present.id) !== null && esquissesIci(scene).some((s) => s.id === t.echange.npcId) && dispositionEnvers(present.ressenti) !== "fermee";
  if (seNomme) {
    const ancree = await promoteSketch(supabase, { campaignId: p.campaignId, worldId: p.worldId, sessionId: p.sessionId, sketchId: present.id, callerId: p.callerId });
    const apres = ancree.ok ? await getSceneState(supabase, p.campaignId) : null;
    if (ancree.ok && apres) {
      scene = apres;
      presents = await lireLesPresents(supabase, p, scene, quiPeutParler(scene, p.playerEntityId));
      present = presents.find((x) => x.id === ancree.entity.id) ?? present;
    }
  }

  const { entites, connues } = await lireLesConnaissances(supabase, p, presents);
  if (estUnMarche(cle)) return jouerUnMarche(supabase, p, { scene, present, presents, entites, connues, cle, ...(t.dejaDites ? { dejaDites: t.dejaDites } : {}) });
  const savoir = await savoirSur(supabase, p, { scene, present, presents, entites, cle });
  const juge = juger({ scene, pc: p.playerEntityId, present, cle, savoir, ...(t.echange.influence ? { influence: t.echange.influence } : {}) });
  const { conge } = juge;
  // Une hésitation que personne n'a tenté de lever reste un refus.
  const decision: Decision = juge.decision.issue === "hesite" ? { ...juge.decision, issue: "refuse" } : juge.decision;
  const { etape } = decision;

  const entite = entiteDuSujet(cle);
  const sujet = entite ? (entites.get(entite)?.name ?? "") : "";
  // Ce qui s'écrit à la troisième personne sur sa fiche se rapporte, et ne se met pas dans sa bouche.
  const brut = contenuDeLaReponse(decision, savoir);
  // V4-379 : qui l'on paie pour traduire arrange ce qui touche les siens ; la vérité reste au moteur, et au MJ.
  const par = ecouteDe(scene, p.playerEntityId, present)?.par ?? null;
  const nouvelle = etape ?? savoir.etapes.find((e) => e.dit === brut);
  const traduite = brut !== null && decision.issue !== "ment" && par?.sorte === "interprete" ? versionTraduite(par.groupe, nouvelle?.genre) : null;
  const contenu = traduite && brut !== null ? direSelonLInterprete(brut, traduite) : brut;
  const rapporte = decision.issue === "dit" && etape?.brut ? contenu : null;
  const replique = await repliqueLue(supabase, p, { present, scene, cle, sorte: decision.sorte, entites, dit: rapporte ? null : contenu, vers: savoir.renvoi?.vers ?? null, ...(t.dejaDites ? { dejaDites: t.dejaDites } : {}) });
  const texte = faitDeLaReplique({ nom: present.name, sorte: decision.sorte, ...replique, rapporte });
  const parole = decision.rappel === undefined ? contenu : null;
  const dites = parole !== null;
  const appris: string[] = [];
  if (etape && parole) appris.push(...(await apprendre(supabase, p, { present, cle, entite, sujet, etape, parole, menti: decision.issue === "ment", entites, lieuId: scene.locationId, cityId: villeDeLaScene(scene) })));
  if (!dites && decision.sorte === "renvoyer" && savoir.renvoi?.id) {
    await decouvrir(supabase, p, [savoir.renvoi.id]);
    appris.push(savoir.renvoi.id);
  }

  const aSaPage = entites.has(present.id);
  // Lu avant que cette question ne se retienne.
  const premier = (cle === "self" || cle === "job") && ![...sujetsDejaDemandes(present.sait)].some((c) => c === "self" || c === "job");
  if (aSaPage && !conge) await retenir(supabase, p, { present, cle, sujet, rang: etape?.rang ?? 0 });
  if (aSaPage) {
    if (conge) await changerLAttitude(supabase, p, present, "friendship_hostility", -2, "a insisté pour continuer une conversation finie");
    else if (decision.issue === "refuse" && etape?.couche === "gardee") await changerLAttitude(supabase, p, present, "trust_distrust", -2, "a posé une question de trop");
    else if (premier) await changerLAttitude(supabase, p, present, "interest_indifference", 2, "s'est intéressé à sa vie");
  }

  let decele: { tromperie: number; intuition: number } | null = null;
  if (decision.issue === "ment") decele = await jugerLeMensonge(supabase, p, present.id);
  const arrange = traduite && par?.id ? await jugerLeMensonge(supabase, p, par.id) : null;
  const vuClair = arrange !== null && mensongeDecele({ tromperie: arrange.tromperie, intuitionPassive: arrange.intuition });
  const sonneFaux = decele !== null && mensongeDecele({ tromperie: decele.tromperie, intuitionPassive: decele.intuition });

  // Les effets ci-dessus ont pu écrire la scène (un nom révélé) : elle se relit juste avant d'y ranger la conversation.
  const fraiche = await getSceneState(supabase, p.campaignId);
  if (fraiche) {
    const avant = fraiche.conversations?.find((c) => c.avec === present.id);
    const suite = conversationSuivante(avant, { avec: present.id, maintenant: fraiche.time, cle, conge, dite: (decision.issue === "dit" || decision.issue === "ment") && etape ? { etape: etape.rang, menti: decision.issue === "ment" } : null, sansFiche: !aSaPage, tournure: replique.tournure });
    await putSceneState(supabase, { campaignId: p.campaignId, state: { ...apresLaConfidence(fraiche, decision.issue === "dit" && parole ? etape?.effet : undefined), conversations: rangerLaConversation(fraiche.conversations, suite) }, updatedBy: p.callerId });
  }

  return {
    texte: [texte, sonneFaux ? "Quelque chose sonne faux." : "", vuClair ? direQuIlArrange(par!.nom!) : ""].filter(Boolean).join(" "),
    auJournal: { npc: present.id, cle, sorte: decision.sorte, texte, tournure: replique.tournure },
    pourLeMj: { issue: decision.issue, couche: etape?.couche ?? null, etape: etape?.rang ?? null, ...(t.echange.influence ? { influence: t.echange.influence } : {}), ...(traduite ? { traduction: { par: par!.id, ...traduite, vrai: brut, ...(arrange ?? {}), decele: vuClair } } : {}), ...(decele ? { mensonge: { ...decele, decele: sonneFaux } } : {}) },
    pourLaListe: { npcId: present.id, conge, appris: [...new Set(appris)] },
    // Le wiki de la colonne se relit avec la scène (docs/CABLAGE.md C5).
    sceneARelire: seNomme || cle === "self" || appris.length > 0,
  };
}

/**
 * V4-275 — Proposer ce qu'on sait, ou demander contre du renom. Une personne
 * fermée n'écoute pas ; à bout de patience, elle prend congé. Le reste est
 * décidé et écrit par `monnaieDuSavoir.ts`, puis dit ici avec sa voix.
 */
async function jouerUnMarche(
  supabase: TypedClient,
  p: ParamsDeLaParole,
  t: { scene: SceneState; present: PresentQuiParle; presents: readonly PresentQuiParle[]; entites: Map<string, EntiteDuMonde>; connues: readonly EntiteDuMonde[]; cle: CleDeSujet; dejaDites?: readonly string[] }
): Promise<EchangeJoue> {
  const { scene, present, entites, cle } = t;
  const { conge } = juger({ scene, pc: p.playerEntityId, present, cle, savoir: { connait: true, etapes: [], renvoi: null, versionFausse: null } });
  const ferme = dispositionEnvers(present.ressenti) === "fermee";
  let marche: MarcheJoue | null = null;
  if (!conge && !ferme) {
    const pret = await lireSonSavoir(supabase, p, { scene, present, presents: t.presents, entites, cle: null });
    marche = await jouerLeMarche(supabase, p, mondeDuMarche(p, { scene, present, entites, connues: t.connues, pret }), cle, async (id) => (await lireLaPage(supabase, p, scene, id)).secret);
  }
  const sorte: SorteDeReplique = conge ? "prendre_conge" : marche ? "renseigner" : "refuser";
  const replique = await repliqueLue(supabase, p, { present, scene, cle, sorte, entites, dit: marche?.dit ?? null, nue: marche !== null, ...(t.dejaDites ? { dejaDites: t.dejaDites } : {}) });
  const texte = [faitDeLaReplique({ nom: present.name, sorte, ...replique }), marche?.suite].filter((x) => x).join(" ");
  const appris = marche?.decouvre ? [marche.decouvre] : [];
  await decouvrir(supabase, p, appris);
  const aSaPage = entites.has(present.id);
  if (aSaPage && marche?.attitude) await changerLAttitude(supabase, p, present, marche.attitude.axe, marche.attitude.delta, marche.attitude.cause);

  const fraiche = await getSceneState(supabase, p.campaignId);
  if (fraiche) {
    const suite = conversationSuivante(fraiche.conversations?.find((c) => c.avec === present.id), { avec: present.id, maintenant: fraiche.time, cle, conge, dite: null, sansFiche: !aSaPage, tournure: replique.tournure });
    const rangee = { ...fraiche, conversations: rangerLaConversation(fraiche.conversations, suite) };
    await putSceneState(supabase, { campaignId: p.campaignId, state: marche ? marche.surLaScene(rangee) : rangee, updatedBy: p.callerId });
  }
  return {
    texte,
    auJournal: { npc: present.id, cle, sorte, texte, tournure: replique.tournure },
    pourLeMj: { marche: marche?.pourLeMj ?? { issue: conge ? "conge" : "ferme" } },
    pourLaListe: { npcId: present.id, conge, appris },
    sceneARelire: true,
  };
}

async function decouvrir(supabase: TypedClient, p: ParamsDeLaParole, ids: readonly string[]): Promise<void> {
  for (const entityId of new Set(ids)) if (entityId !== p.playerEntityId) await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId, level: "mentioned", sourceEventId: p.eventId });
}

/**
 * V4-230 — La conversation telle que l'écran la montre après un échange : la liste
 * relue (un nom appris y est un sujet neuf), ce qui vient d'entrer au wiki, ou la
 * personne qui a pris congé. Ni couche, ni issue, ni patience (règle 5).
 */
export async function suiteDeLaConversation(supabase: TypedClient, p: QuiParle, t: SuiteDeLEchange): Promise<ConversationVue | null> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene || scene.activeCombatId) return null;
  const presents = await lireLesPresents(supabase, p, scene, quiPeutParler(scene, p.playerEntityId));
  const present = presents.find((x) => x.id === t.npcId);
  if (!present || !peutLuiParler(ecouteDe(scene, p.playerEntityId, present))) return null;
  const { entites, connues, slugs } = await lireLesConnaissances(supabase, p, presents);
  const pages = t.appris.flatMap((id) => (id !== p.playerEntityId && slugs.has(id) ? [{ nom: entites.get(id)!.name, slug: slugs.get(id)! }] : []));
  const appris = pages.length > 0 ? { appris: pages } : {};
  if (t.conge) return { npc: { id: present.id, nom: present.name }, sujets: [], conge: true, ...appris };
  const pret = await lireSonSavoir(supabase, p, { scene, present, presents, entites, cle: null });
  const { npc, sujets } = montrerLesSujets({ present, nom: present.name, pret, connues, scene, salut: null, marche: saisitLesNuances(ecouteDe(scene, p.playerEntityId, present)) ? await lireLeMarche(supabase, p, mondeDuMarche(p, { scene, present, entites, connues, pret })) : null }).conversation;
  return { npc, sujets, ...appris };
}

/** Ce qui vient d'être dit entre au wiki du personnage, attribué, vrai ou faux ; les noms cités deviennent connus. Rend les pages touchées. */
async function apprendre(
  supabase: TypedClient,
  p: ParamsDeLaParole,
  t: { present: PresentQuiParle; cle: CleDeSujet; entite: string | null; sujet: string; etape: Etape; parole: string; menti: boolean; entites: ReadonlyMap<string, EntiteDuMonde>; lieuId: string; cityId: string | null }
): Promise<string[]> {
  const { present, cle, etape, menti } = t;
  const commun = { worldId: p.worldId, campaignId: p.campaignId, callerId: p.callerId };
  const nommes = menti ? [] : [...etape.nomme];
  // Un mensonge ne nomme personne de vrai : rien de ce que l'étape taisait ne se découvre.
  if (!menti) {
    await decouvrir(supabase, p, etape.nomme);
    if (etape.effet?.genre === "aveu") await appliquerAveu(supabase, { ...commun, sessionEventId: p.eventId, npcId: present.id, repere: etape.effet.repere, presentIds: [present.id] });
    if (etape.effet?.genre === "reputation") await raconterSaReputation(supabase, { ...commun, pcEntityId: p.playerEntityId, npcId: present.id, deedId: etape.effet.deedId, sessionEventId: p.eventId });
    // V4-347 : on lui a dit que c'est puni : il connaît désormais cette loi.
    if (etape.effet?.genre === "confidence" && etape.effet.tu && t.cityId) await revealFacets(supabase, { campaignId: p.campaignId, entityId: t.cityId, facets: [facetteDeLoi("sedition")], sourceEventId: p.eventId });
    if (etape.sorte === "se_presenter") {
      const [vrai] = t.entites.has(present.id) ? await listTrueNamesForEntities(supabase, [present.id]) : [];
      if (vrai) await revelerNomsDits(supabase, { texte: t.parole, trueNames: [vrai], userId: p.callerId });
      else if (!t.entites.has(present.id)) await revelerEsquissesNommees(supabase, { campaignId: p.campaignId, callerId: p.callerId, texte: t.parole });
      if (t.entites.has(present.id)) await decouvrir(supabase, p, [present.id]);
      return [...nommes, present.id];
    }
    if (etape.effet) return nommes;
  }

  // Sur quelle page cela s'écrit : celle dont on parle ; celle du proche, qui la reçoit s'il n'en a pas ; la sienne ; celle du lieu.
  const proche = !menti ? etape.proche : undefined;
  const surLaPage = !menti ? etape.surLaPage : undefined;
  const page = proche ? null : surLaPage ? surLaPage.id : t.entite ?? (cle === "place" ? t.lieuId : cle === "self" || cle === "job" || cle === "family" ? (t.entites.has(present.id) ? present.id : null) : null);
  if (!proche && !page) return nommes;
  const absent: Absent = proche ? { id: proche.id, notableId: proche.id, label: proche.label, deQui: present.id } : { id: page!, notableId: null, label: surLaPage?.label ?? t.sujet };
  const note = await noterTemoignage(supabase, { ...commun, sessionId: p.sessionId, sessionEventId: p.eventId, propose: { informant_id: present.id, about_id: absent.id, claim: t.parole }, informants: [{ id: present.id, name: present.name }], absents: [absent] });
  if (note.ok) return [note.entityId, ...nommes];
  console.warn(`Réponse non notée au wiki (${note.raison})`);
  return nommes;
}

/** Elle se souvient qu'on lui a demandé cela, une fois par étape ; elle peut le répéter (V4-22). */
async function retenir(supabase: TypedClient, p: ParamsDeLaParole, t: { present: PresentQuiParle; cle: CleDeSujet; sujet: string; rang: number }): Promise<void> {
  const facet = facetteDemandee(t.cle, t.rang);
  if (t.present.sait.some((k) => k.facet === facet)) return;
  await insertNpcKnowledge(supabase, {
    campaignId: p.campaignId,
    subjectId: p.playerEntityId,
    facts: [{ knowerId: t.present.id, facet, claim: questionPosee(t.present.name, t.cle, t.sujet), isTrue: true, source: "told", toldById: null }],
    sourceEventId: p.eventId,
  });
}

/** Même trace qu'un geste vu (V3.2-157), pour que « Annuler ce tour » la défasse ; d'origine `system` : le volet n'en dit rien. */
async function changerLAttitude(supabase: TypedClient, p: ParamsDeLaParole, present: PresentQuiParle, axis: RelationshipAxisKey, delta: number, cause: string): Promise<void> {
  const avant = present.ressenti[axis] ?? 0;
  await insertAiProposal(supabase, {
    worldId: p.worldId,
    campaignId: p.campaignId,
    sessionEventId: p.eventId,
    kind: "set_attitude",
    targetEntityId: present.id,
    payload: { ressenti: { axis, toward: delta > 0 ? "more" : "less", weight: "broutille", cause }, pc: p.playerEntityId, avant, apres: applyDelta(avant, delta), delta, signale: false } as unknown as Json,
    status: "applied",
    autoApplied: true,
    appliedAt: new Date().toISOString(),
  });
  const ecrit = await addAttitudeEvent(supabase, { sourceEntityId: present.id, targetEntityId: p.playerEntityId, summary: cause, deltas: { [axis]: delta }, occurredAtIngame: null, origin: "system", sessionEventId: p.eventId });
  if (!ecrit.ok) console.error("Attitude après un échange non écrite", present.id, ecrit.reason);
}

/** Sa Tromperie, lancée par le serveur (règle 8), contre l'Intuition passive du personnage. */
async function jugerLeMensonge(supabase: TypedClient, p: ParamsDeLaParole, npcId: string): Promise<{ tromperie: number; intuition: number } | null> {
  const [blocs, ctx] = await Promise.all([listBlocksByTypesForEntities(supabase, [npcId], ["statblock"]), resolveCharacterActionContext(supabase, p.playerEntityId, p.campaignId, "fr")]);
  if (!ctx) return null;
  const fiche = zStatblockBlockData.safeParse(blocs[0]?.data).data;
  return { tromperie: serverRng.nextInt(20) + 1 + (fiche ? modificateurJetPnj(fiche, { kind: "skill", key: "deception", label: "Tromperie" }) : 0), intuition: ctx.sheet.passives.insight.value };
}

