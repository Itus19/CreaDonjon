import "server-only";
import { rangerLesFamiliers } from "@/src/core/rules/familier";
import { mortsQuiSuivent } from "@/src/core/rules/mortsAnimes";
import { convoquesDesMortsEntres } from "@/src/server/services/soloMortsAnimes";
import { convoquesDesCompagnonsEntres } from "@/src/server/services/soloCompagnon";
import { compagnonQuiSuit } from "@/src/core/rules/compagnonPrimitif";
import { auxCotes } from "@/src/core/rules/compagnie";
import { sceneEnPleinSoleil } from "@/src/server/services/pleinSoleil";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { agresseurCache, campsDuCombat, dernierGeste, garderLaSuiteDehors, surprisDuCombat, type LiensEnvers, type PresentAuCombat } from "@/src/core/rules/combatCamps";
import { rollInitiative } from "@/src/core/rules/combat";
import { jouerALInitiative } from "@/src/server/services/aLInitiative";
import { combineAdvantage } from "@/src/core/rules/action";
import { pieceCourante, presentsIci } from "@/src/core/rules/scenePresence";
import { archetypeCalcule } from "@/src/core/rules/sceneLife";
import { axesDepuisJson } from "@/src/core/psyche/perception";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zWorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import { espritDeCombat, type EspritDeCombat } from "@/src/core/rules/combatMinds";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { insertCombat, listCombatParticipants, listCombatsForCampaign, updateCombatParticipant } from "@/src/server/repos/combats";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listRelationsOfTypesFromSources } from "@/src/server/repos/relations";
import { zStatblockBlockData, type StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { ambientIn } from "@/src/core/rules/searchReach";
import type { SceneState } from "@/src/core/rules/scene";
import { planDeLaPiece } from "@/src/server/services/scenePlan";
import { lumiereAAllumer, lumiereDeLObjet, marqueDeLumiere, sansMarquesDeLumiere } from "@/src/core/rules/lumieres";
import { marqueDAmulette, porteurDeLAmulette, protectionDe } from "@/src/core/rules/declencheursDeMonstre";
import { creaturesDansLeurAntre, lieuEtParents, MARQUE_ANTRE, profilLegendaire, type ProfilLegendaire } from "@/src/core/rules/legendaires";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { addEntityParticipant, deleteCombatById, initiativeForParticipant, setCombatStatus } from "@/src/server/services/combats";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { finDuJournal, versJournal } from "@/src/server/services/finDuJournal";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

export interface CombatOuvert {
  combatId: string;
  /** La CA de la cible lue sur sa fiche, `null` si elle n'a pas pu entrer (pas de fiche). */
  cibleAc: number | null;
  /** Le fait pour le récit : qui contre qui, qui est surpris. */
  fait: string;
  /**
   * V3.2-68 : l'initiative du personnage, laissée à lancer depuis la pastille
   * du fil (`initiativeDuPj: "pastille"`) — son modificateur et son avantage,
   * surprise comprise. Absent : le serveur l'a déjà lancée.
   */
  initiativePj?: { mod: number; advantage: "normal" | "advantage" | "disadvantage" };
}

/**
 * ADR 0121 — Le moteur ouvre un combat en solo quand la personne qui joue
 * attaque un présent. Les camps viennent de `campsDuCombat`, la surprise de
 * `surprisDuCombat` (règle 2024 : désavantage à l'initiative), les CA et PV
 * des fiches (`addEntityParticipant`). Le serveur lance les initiatives des
 * PNJ ; celle du personnage aussi, sauf `initiativeDuPj: "pastille"`
 * (V3.2-68) : elle reste vide, et la personne qui joue la lance depuis le fil.
 *
 * Rien n'est ouvert : hors partie solo (seul un administrateur du monde écrit
 * un combat, migration 20261010120000), quand un combat tourne déjà, ou
 * quand la cible n'est pas un présent de la scène.
 *
 * Coût (docs/QUOTAS.md) : une fois par combat, quatre lectures groupées
 * (attitudes envers l'agresseur, envers la cible, tempéraments, visions du
 * monde pour le but et le moral de l'ADR 0122), deux pour savoir si
 * l'agresseur est caché (son état de jeu, les derniers tours du journal), puis une
 * écriture par participant. Rien à chaque tour.
 */
export async function ouvrirCombatSolo(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; actorEntityId: string; targetEntityId: string; callerId: string; locale: Locale; initiativeDuPj?: "pastille" }
): Promise<CombatOuvert | null> {
  const [admin, scene, combats] = await Promise.all([
    isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }),
    getSceneState(supabase, params.campaignId),
    listCombatsForCampaign(supabase, params.campaignId),
  ]);
  if (!admin || !scene || combats.some((c) => c.status === "running")) return null;
  const ici = presentsIci(scene).filter((p) => p.entityId !== params.actorEntityId);
  if (!ici.some((p) => p.entityId === params.targetEntityId)) return null;

  const ids = ici.map((p) => p.entityId);
  const [versAgresseur, versCible, temperaments, visions, entites] = await Promise.all([
    listAttitudesTowardTarget(supabase, { campaignId: params.campaignId, sourceEntityIds: ids, targetEntityId: params.actorEntityId }),
    listAttitudesTowardTarget(supabase, { campaignId: params.campaignId, sourceEntityIds: ids, targetEntityId: params.targetEntityId }),
    listBlocksByTypeForEntities(supabase, ids, "personality"),
    listBlocksByTypeForEntities(supabase, ids, "worldview"),
    listEntitiesByIds(supabase, [params.actorEntityId, ...ids]),
  ]);

  const liens = (rows: typeof versAgresseur, id: string): LiensEnvers | undefined => {
    const axes = axesDepuisJson(rows.find((r) => r.source_entity_id === id)?.axes);
    if (!axes) return undefined;
    return { amitie: axes.friendship_hostility, dette: axes.debt_independence, peur: axes.fear_assurance };
  };
  const temperament = (id: string) => {
    const bloc = temperaments.find((b) => b.entity_id === id);
    const parsed = bloc ? zPersonalityBlockData.safeParse(bloc.data) : null;
    return parsed?.success ? parsed.data : null;
  };
  const impulsivite = (id: string): number | undefined => temperament(id)?.poles.find((p) => p.key === "impulse_prudence")?.value;
  const convictions = (id: string) => {
    const bloc = visions.find((b) => b.entity_id === id);
    const parsed = bloc ? zWorldviewBlockData.safeParse(bloc.data) : null;
    return parsed?.success ? Object.fromEntries(parsed.data.poles.map((p) => [p.key, p.value])) : {};
  };
  const archetype = (id: string): string | null => {
    const seed = scene.life?.workers.find((w) => w.entityId === id)?.seed;
    return seed === undefined ? null : archetypeCalcule(scene, seed);
  };

  const presents: PresentAuCombat[] = ici.map((p) => {
    const envers: Record<string, LiensEnvers> = {};
    const a = liens(versAgresseur, p.entityId);
    const c = liens(versCible, p.entityId);
    if (a) envers[params.actorEntityId] = a;
    if (c) envers[params.targetEntityId] = c;
    const imp = impulsivite(p.entityId);
    return { id: p.entityId, zone: p.zone, archetype: archetype(p.entityId), envers, ...(imp !== undefined ? { impulsivite: imp } : {}) };
  });

  const graine = `${params.campaignId}:${scene.time.day}:${scene.time.hour}:${scene.time.minute}`;
  const campsBruts = campsDuCombat({
    agresseurId: params.actorEntityId,
    cibleId: params.targetEntityId,
    presents,
    // Une ville en agrégat autour de la scène : la garde y fait la loi.
    juridictionGarde: scene.life !== null && scene.life !== undefined,
    graine,
  });
  // V3.2-220 : le familier présent se range dans le camp de son maître.
  const camps = garderLaSuiteDehors(rangerLesFamiliers(
    campsBruts,
    [
      ...Object.entries(scene.familiers ?? {}).flatMap(([maitreId, f]) => (f.absent ? [] : [{ familierId: f.entityId, maitreId }])),
      // V4-195 : les morts-vivants animés qui obéissent encore se rangent de même dans le camp de leur maître.
      ...Object.keys(scene.mortsAnimes ?? {}).flatMap((maitreId) => mortsQuiSuivent(scene, maitreId).map((familierId) => ({ familierId, maitreId }))),
      // V4-197 : le compagnon primitif vivant se range de même dans le camp de son maître.
      ...Object.keys(scene.compagnons ?? {}).flatMap((maitreId) => {
        const familierId = compagnonQuiSuit(scene.compagnons, maitreId);
        return familierId ? [{ familierId, maitreId }] : [];
      }),
      // V4-354 : trois membres de la compagnie au plus se battent à ses côtés.
      ...Object.entries(scene.compagnies ?? {}).flatMap(([maitreId, c]) => auxCotes(c).flatMap((m) => (presents.some((x) => x.id === m.entityId) ? [{ familierId: m.entityId, maitreId }] : []))),
    ],
  ), new Set(Object.values(scene.compagnies ?? {}).flatMap((c) => c.membres.filter((m) => m.place === "following").map((m) => m.entityId))), [params.actorEntityId, params.targetEntityId]);
  // Reste de V3.2-66 : un agresseur caché (état Caché ou Invisible, ou une Discrétion réussie juste avant) surprend tout le camp d'en face.
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  const [etatAgresseur, journal] = await Promise.all([getEntityRuntimeState(supabase, params.actorEntityId, params.campaignId), finDuJournal(supabase, sessionId, (j) => dernierGeste(j) !== null)]);
  const cache = agresseurCache({
    conditions: etatAgresseur.conditions,
    journal: journal.map(versJournal),
  });
  const surpris = new Set(surprisDuCombat({ camps, agresseurId: params.actorEntityId, presents, agresseurCache: cache }));

  const combat = await insertCombat(supabase, { campaignId: params.campaignId, sessionId, name: null });

  // V3.2-127 (ADR 0132) : les positions de la scène, si elles sont celles de ce lieu et de cette pièce.
  const positionsDuPlan =
    scene.positions && scene.positions.locationId === scene.locationId && scene.positions.room === pieceCourante(scene) ? scene.positions.at : null;

  // En série : `addEntityParticipant` calcule l'ordre d'affichage d'après les lignes déjà écrites.
  let cibleAc: number | null = null;
  let initiativePj: CombatOuvert["initiativePj"];
  const entres: { id: string; participantId: string; label: string; conditions: unknown }[] = [];
  const auJet: string[] = [];
  // V4-190 : la Sensibilité au soleil pèse sur l'initiative (un test de Dextérité) ; la météo n'est lue qu'une fois, et seulement pour une créature sensible.
  let soleilLu: Promise<boolean> | null = null;
  const auSoleil = () => (soleilLu ??= sceneEnPleinSoleil(supabase, { campaignId: params.campaignId, scene }));
  let pjALInitiative = false;
  for (const [id, allie] of [...camps.agresseurs.map((i) => [i, true] as const), ...camps.defenseurs.map((i) => [i, false] as const)]) {
    const ligne = await addEntityParticipant(supabase, { combatId: combat.id, entityId: id, campaignId: params.campaignId, locale: params.locale, isAlly: allie });
    if (!ligne) continue;
    if (id === params.targetEntityId) cibleAc = ligne.ac;
    entres.push({ id, participantId: ligne.id, label: ligne.label, conditions: ligne.conditions });
    const init = await initiativeForParticipant(supabase, ligne, params.campaignId, params.locale, auSoleil);
    const avantage = surpris.has(id) ? combineAdvantage("disadvantage", init.advantage) : init.advantage;
    // V3.2-127 : chacun entre au combat là où il se tenait dans le plan de la pièce.
    const pos = positionsDuPlan?.[id];
    if (id === params.actorEntityId && params.initiativeDuPj === "pastille") {
      initiativePj = { mod: init.mod, advantage: avantage };
      if (pos) await updateCombatParticipant(supabase, ligne.id, { position: pos });
      continue;
    }
    await updateCombatParticipant(supabase, ligne.id, { initiative: rollInitiative(init.mod, serverRng, avantage), ...(pos ? { position: pos } : {}) });
    if (id === params.actorEntityId) pjALInitiative = true;
  }
  // V4-109 (A13) : le personnage joue l'Initiative : ce qui revient alors (Rage persistante), d'office ; après les jets
  // de tous (V4-197 : Pirouettes coordonnées ajoute son dé à l'Initiative des alliés déjà tirée).
  if (pjALInitiative) auJet.push(...(await jouerALInitiative(supabase, { entityId: params.actorEntityId, campaignId: params.campaignId, callerId: params.callerId, callerIsGm: true, locale: params.locale })));

  // V4-187 (esquisse A) : dans la pénombre ou le noir, un PNJ qui a une lumière dans son inventaire l'allume.
  const allumees = await allumerLesLumieresDesPnj(supabase, { scene, entres: entres.filter((e) => e.id !== params.actorEntityId) });

  // V4-115 (antre, esquisse A) : une créature que le wiki lie au lieu du combat y est dans son antre.
  const antres = await poserLesAntres(supabase, {
    worldId: params.worldId,
    lieuId: scene.locationId ?? null,
    entres: entres.filter((e) => e.id !== params.actorEntityId),
  });

  // V4-184 : le gardien protecteur entre avec le porteur de son amulette (la Protection le suit).
  const amulettes = await poserLesAmulettes(supabase, { worldId: params.worldId, camps, entres: entres.filter((e) => e.id !== params.actorEntityId) });

  // ADR 0122 : le but et le moral de chaque PNJ entré, fixés une fois pour tout le combat.
  const esprits: Record<string, EspritDeCombat> = {};
  for (const e of entres) {
    if (e.id === params.actorEntityId) continue;
    const present = presents.find((p) => p.id === e.id);
    const t = temperament(e.id);
    esprits[e.id] = espritDeCombat({
      id: e.id,
      archetype: present?.archetype ?? null,
      camp: camps.agresseurs.includes(e.id) ? "agresseur" : "defenseur",
      agresseurId: params.actorEntityId,
      cibleId: params.targetEntityId,
      envers: present?.envers ?? {},
      poles: Object.fromEntries((t?.poles ?? []).map((p) => [p.key, p.value])),
      convictions: convictions(e.id),
      aspirationsDeVie: (t?.aspirations ?? []).filter((a) => a.horizon === "life").reduce((s, a) => s + a.intensity, 0),
    });
  }

  // V4-195 : les morts-vivants animés entrés reçoivent leurs ordres comme des créatures convoquées.
  const mortsConvoques = [
    ...(scene.mortsAnimes ? await convoquesDesMortsEntres(supabase, { worldId: params.worldId, scene, combatId: combat.id, entres }) : []),
    // V4-197 : le compagnon primitif entre chiffré par le profil du moment, avec les PV qu'il garde.
    ...(scene.compagnons ? await convoquesDesCompagnonsEntres(supabase, { worldId: params.worldId, campaignId: params.campaignId, scene, combatId: combat.id, lignes: await listCombatParticipants(supabase, combat.id), locale: params.locale }) : []),
  ];

  await setCombatStatus(supabase, { combatId: combat.id, status: "running", actorUserId: params.callerId });
  await putSceneState(supabase, {
    campaignId: params.campaignId,
    state: { ...scene, ...(mortsConvoques.length > 0 ? { convoques: [...(scene.convoques ?? []), ...mortsConvoques] } : {}), activeCombatId: combat.id, combatMinds: { combatId: combat.id, agresseurId: params.actorEntityId, cibleId: params.targetEntityId, esprits } },
    updatedBy: params.callerId,
  });

  const nom = new Map(entites.map((e) => [e.id, e.name]));
  const liste = (lot: string[]) => lot.map((id) => nom.get(id) ?? "quelqu'un").join(", ");
  const surprisNoms = [...surpris].filter((id) => entres.some((e) => e.id === id));
  const fait =
    `Le combat commence : ${liste(camps.agresseurs)} contre ${liste(camps.defenseurs)}.` +
    (surprisNoms.length > 0 ? ` Pris par surprise${cache ? `, ${nom.get(params.actorEntityId) ?? "l'agresseur"} frappant depuis sa cachette` : ""} : ${liste(surprisNoms)}.` : "") +
    (camps.horsCombat.length > 0 ? ` Restent à l'écart : ${liste(camps.horsCombat.map((h) => h.id))}.` : "") +
    (auJet.length > 0 ? ` ${auJet.join(" ")}` : "") +
    allumees.map((l) => ` ${l.label} allume ${l.nom}.`).join("") +
    antres.map((a) => ` ${a.label} se bat dans son antre : ${a.budget} actions légendaires par round.`).join("") +
    amulettes.map((a) => ` ${a.porteur} porte l'amulette de ${a.gardien}.`).join("");
  return { combatId: combat.id, cibleAc, fait, ...(initiativePj ? { initiativePj } : {}) };
}

/**
 * V4-187 (esquisse A, choix de l'auteur) — dans la pénombre ou le noir, un PNJ
 * dont l'inventaire du wiki porte une torche, une lanterne à capuchon ou une
 * bougie l'allume de lui-même à l'ouverture du combat : la marque `lumiere:`
 * sur sa ligne, que la vue lit (sans action dépensée, sans objet consommé).
 * Met à jour `conditions` des entrées pour les écritures qui suivent (antre).
 *
 * Coût : une lecture des inventaires des PNJ entrés ; si l'un porte une
 * lumière et que la scène est en plein jour, une lecture du plan du lieu
 * (pièce intérieure : pénombre) ; une écriture par PNJ qui allume. Une fois par combat.
 */
async function allumerLesLumieresDesPnj(
  supabase: TypedClient,
  p: { scene: SceneState; entres: { id: string; participantId: string; label: string; conditions: unknown }[] },
): Promise<{ label: string; nom: string }[]> {
  if (p.entres.length === 0) return [];
  const sacs = await listBlocksByTypeForEntities(supabase, p.entres.map((e) => e.id), "inventory");
  const porteurs = p.entres.flatMap((e) => {
    const sac = zInventoryBlockData.safeParse(sacs.find((b) => b.entity_id === e.id)?.data);
    if (!sac.success) return [];
    const cles = sac.data.items.flatMap((i) => ("ref" in i && i.ref.kind === "rule" ? [i.ref.key] : []));
    const cle = lumiereAAllumer("dark", cles);
    return cle ? [{ e, cle }] : [];
  });
  if (porteurs.length === 0) return [];
  // Dehors en plein jour, une pièce intérieure reste dans la pénombre : le plan du lieu le dit (une lecture, seulement alors).
  const ambiante = p.scene.lighting === "bright" ? ambientIn("bright", (await planDeLaPiece(supabase, p.scene))?.exposure ?? "outdoor") : p.scene.lighting;
  const out: { label: string; nom: string }[] = [];
  for (const { e, cle } of porteurs) {
    const lumiere = lumiereDeLObjet(lumiereAAllumer(ambiante, [cle]));
    if (!lumiere) continue;
    const etats = Array.isArray(e.conditions) ? e.conditions.filter((c): c is string => typeof c === "string") : [];
    const avec = [...sansMarquesDeLumiere(etats), marqueDeLumiere(cle)];
    await updateCombatParticipant(supabase, e.participantId, { conditions: avec });
    e.conditions = avec;
    out.push({ label: e.label, nom: lumiere.nom });
  }
  return out;
}

/**
 * V4-115 (antre en solo, esquisse A) — le moteur décide qui est dans son antre : une créature dont la fiche
 * change dans son antre (« 4/Day in Lair », budget d'antre) et que le wiki lie au lieu du combat par
 * « situé dans » ou « possède », ou à l'un de ses lieux parents (« fait partie de »). Sa ligne reçoit la marque `dans_son_antre` ; budget et Résistances la lisent.
 *
 * Coût : une lecture des fiches des PNJ entrés ; seulement si l'une a un antre, une lecture de ses liens et
 * une par niveau de lieu parent (huit au plus) ;
 * une écriture par créature dans son antre. Une fois par combat.
 */
async function poserLesAntres(
  supabase: TypedClient,
  p: { worldId: string; lieuId: string | null; entres: { id: string; participantId: string; label: string; conditions: unknown }[] }
): Promise<{ label: string; budget: number }[]> {
  if (!p.lieuId || p.entres.length === 0) return [];
  const ids = p.entres.map((e) => e.id);
  const fiches = await listBlocksByTypeForEntities(supabase, ids, "statblock");
  const profils = new Map<string, ProfilLegendaire | null>();
  for (const b of fiches) {
    const fiche = zStatblockBlockData.safeParse(b.data);
    if (fiche.success) profils.set(b.entity_id, profilLegendaire({ nbActions: fiche.data.legendary_actions.length, traits: fiche.data.traits }));
  }
  const candidats = [...profils].filter(([, profil]) => profil?.antre).map(([id]) => id);
  if (candidats.length === 0) return [];
  const lus = await listRelationsOfTypesFromSources(supabase, { worldId: p.worldId, relationTypes: ["located_in", "owns"], sourceIds: candidats });
  const liens = lus.map((r) => ({ source: r.source_entity_id, target: r.target_entity_id }));
  // Les lieux parents, un niveau par lecture, tant qu'un lien de créature vise un lieu encore inconnu.
  const cibles = new Set(liens.map((l) => l.target));
  const parents = new Map<string, string>();
  let courant: string | undefined = p.lieuId;
  for (let i = 0; i < 8 && courant && !cibles.has(courant); i++) {
    const [haut] = await listRelationsOfTypesFromSources(supabase, { worldId: p.worldId, relationTypes: ["part_of"], sourceIds: [courant] });
    if (!haut || parents.has(haut.target_entity_id) || haut.target_entity_id === p.lieuId) break;
    parents.set(courant, haut.target_entity_id);
    courant = haut.target_entity_id;
  }
  const dedans = creaturesDansLeurAntre({ profils, liens, lieuIds: lieuEtParents(p.lieuId, parents) });
  const out: { label: string; budget: number }[] = [];
  for (const id of dedans) {
    const e = p.entres.find((x) => x.id === id);
    const antre = profils.get(id)?.antre;
    if (!e || !antre) continue;
    const etats = Array.isArray(e.conditions) ? e.conditions.filter((c): c is string => typeof c === "string") : [];
    await updateCombatParticipant(supabase, e.participantId, { conditions: [...etats.filter((c) => c !== MARQUE_ANTRE), MARQUE_ANTRE] });
    out.push({ label: e.label, budget: antre.budget });
  }
  return out;
}

/**
 * V4-184 — le porteur de l'amulette de chaque gardien protecteur entré (une fiche qui a la Protection) : l'allié que le
 * wiki dit la posséder (« possède » vers le gardien), sinon l'allié le plus dangereux qui n'est pas une créature
 * artificielle (`porteurDeLAmulette`). Sa ligne reçoit la marque `amulette:<ligne du gardien>`. Le personnage n'en est
 * jamais porteur ici (sa Protection contre les coups des PNJ n'est pas jouée).
 *
 * Coût : une lecture des fiches des PNJ entrés ; seulement s'il y a un gardien, une lecture des liens « possède » de
 * ses alliés et une écriture par porteur. Une fois par combat.
 */
async function poserLesAmulettes(
  supabase: TypedClient,
  p: { worldId: string; camps: { agresseurs: readonly string[]; defenseurs: readonly string[] }; entres: { id: string; participantId: string; label: string; conditions: unknown }[] }
): Promise<{ gardien: string; porteur: string }[]> {
  if (p.entres.length < 2) return [];
  const fiches = new Map<string, StatblockBlockData>();
  for (const b of await listBlocksByTypeForEntities(supabase, p.entres.map((e) => e.id), "statblock")) {
    const f = zStatblockBlockData.safeParse(b.data);
    if (f.success) fiches.set(b.entity_id, f.data);
  }
  const gardiens = p.entres.filter((e) => protectionDe(fiches.get(e.id)?.reactions ?? []) !== null);
  if (gardiens.length === 0) return [];
  const campDe = (id: string) => (p.camps.agresseurs.includes(id) ? "a" : p.camps.defenseurs.includes(id) ? "d" : null);
  const liens = await listRelationsOfTypesFromSources(supabase, { worldId: p.worldId, relationTypes: ["owns"], sourceIds: p.entres.map((e) => e.id) });
  const fp = (cr: string | undefined) => {
    const [a, b] = (cr ?? "0").split("/").map(Number);
    return b ? a! / b : (a ?? 0);
  };
  const out: { gardien: string; porteur: string }[] = [];
  for (const g of gardiens) {
    const allies = p.entres
      .filter((e) => e.id !== g.id && campDe(e.id) !== null && campDe(e.id) === campDe(g.id))
      .map((e) => ({
        e,
        id: e.id,
        possedeLeGardien: liens.some((l) => l.source_entity_id === e.id && l.target_entity_id === g.id),
        fp: fp(fiches.get(e.id)?.challenge_rating),
        artificiel: /construct|artificiel/i.test(fiches.get(e.id)?.creature_type ?? ""),
      }));
    const porteur = porteurDeLAmulette(allies);
    if (!porteur) continue;
    const etats = Array.isArray(porteur.e.conditions) ? porteur.e.conditions.filter((c): c is string => typeof c === "string") : [];
    const avec = [...etats, marqueDAmulette(g.participantId)];
    await updateCombatParticipant(supabase, porteur.e.participantId, { conditions: avec });
    porteur.e.conditions = avec;
    out.push({ gardien: g.label, porteur: porteur.e.label });
  }
  return out;
}

/**
 * Reste de V3.2-66 — une demande abandonnée avant tout jet (remplacée par un
 * autre geste, ou jouée sans jet) qui avait ouvert un combat : ce combat n'a
 * jamais eu lieu. Il part, et la scène l'oublie. Un combat déjà engagé (son
 * jet d'initiative lancé : l'attaque qui suit ne porte plus
 * `combat_opened_id`) n'est jamais touché ici.
 *
 * Coût : la scène et le combat (deux lectures), puis la suppression et une
 * écriture de scène ; seulement quand la demande abandonnée en portait un.
 */
export async function retirerCombatNonEngage(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; combatId: string | undefined }
): Promise<boolean> {
  if (!params.combatId) return false;
  const [scene, combats] = await Promise.all([getSceneState(supabase, params.campaignId), listCombatsForCampaign(supabase, params.campaignId)]);
  const combat = combats.find((c) => c.id === params.combatId);
  if (!combat || combat.status !== "running") return false;
  await deleteCombatById(supabase, combat.id);
  if (scene && scene.activeCombatId === combat.id) {
    const state = { ...scene, activeCombatId: null };
    if (state.combatMinds?.combatId === combat.id) delete state.combatMinds;
    await putSceneState(supabase, { campaignId: params.campaignId, state, updatedBy: params.callerId });
  }
  return true;
}
