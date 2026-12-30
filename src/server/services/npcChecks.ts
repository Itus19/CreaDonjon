import "server-only";
import { fait, rangerLesFaits, ref, type FaitNarrable } from "@/src/core/plume/fait";
import { malusDEpuisement } from "@/src/core/rules/epuisement";
import { malusDuRetourDuPnj } from "@/src/server/services/malusDuRetour";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { dcForTier, type CheckTier } from "@/src/core/rules/checkDifficulty";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { sansTraces } from "@/src/core/rules/passageSansTrace";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { NPC_CHECK_ACTIONS, ddOppose, jetOppose, modificateurJetPnj, resoudreJetPnj, type NpcCheckAction } from "@/src/core/rules/npcRolls";
import { SKILL_ABILITIES, type Skill } from "@/src/core/rules/abilities";
import { combinerTous, profilDEtats, sauvegardeSelonEtats, testSelonEtats, type Avantage } from "@/src/core/rules/etats";
import { litLeSoleil, modificateursDesTraits, testAuSoleil } from "@/src/core/rules/situation";
import { sceneEnPleinSoleil } from "@/src/server/services/pleinSoleil";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { serverRng } from "@/src/server/services/rng";
import { PC_OBSERVATION_CHECKS, learnFromNpcCheckOnPc } from "@/src/server/services/npcKnowledge";

type TypedClient = SupabaseClient<Database>;

/** La source du journal : `turnContext` relit ces issues pour la narration suivante. */
export const NPC_CHECK_SOURCE = "npc_check";

/**
 * V3.2-52, V4-21 — Un présent tente une action de la liste fermée, tirée par
 * `presentsDuTour` ; le moteur lance le dé (règle 8) avec la fiche allégée du
 * PNJ et le DD du palier, puis journalise l'issue. Le récit la reçoit comme
 * fait établi et la raconte sans la juger.
 *
 * Le fait ne dit que l'action, le DD et le verdict : ni le dé ni le total,
 * qui trahiraient le modificateur de la fiche (règle 5, ADR 0118 §5).
 *
 * Coût (docs/QUOTAS.md) : seulement quand un présent tente quelque chose, deux
 * lectures (la fiche, le nom) et un événement de journal.
 */
export async function jouerJetDePnj(
  supabase: TypedClient,
  params: {
    worldId: string;
    sessionId: string;
    npcId: string;
    action: NpcCheckAction;
    tier: CheckTier;
    callerId: string;
    /** V4-21 — son nom tel que le personnage le connaît ; absent, celui de sa page. */
    npcName?: string;
    /** V4-21 — ce qu'il tente, en clair (« soulever un fardeau trop lourd ») ; absent, le nom de l'action. */
    tente?: string;
    /** V3.2-80 — le jet jauge le personnage joué (repérer, fouiller, jauger, soigner) : ce que le PNJ apprend reste secret. */
    onPc?: { campaignId: string; pcEntityId: string; pcName: string };
    /** V4-105 (suite) — la partie : les états du PNJ (son état de jeu) pèsent sur son jet. Absente : aucun état lu. */
    campaignId?: string;
    /** V4-195 (Passage sans trace) : le personnage joué, que le PNJ piste peut-être. */
    pcEntityId?: string;
  }
): Promise<string | null> {
  // La fiche est un secret de MJ : en solo, la personne qui joue est MJ de son monde.
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return null;
  const [blocs, entites, runtime, definitions] = await Promise.all([
    listBlocksByTypeForEntities(supabase, [params.npcId], "statblock"),
    listEntitiesByIds(supabase, [params.npcId]),
    params.campaignId ? getEntityRuntimeState(supabase, params.npcId, params.campaignId) : null,
    definitionsDEtatsDeLaCampagne(supabase, params.campaignId),
  ]);
  const fiche = blocs.map((b) => zStatblockBlockData.safeParse(b.data)).find((p) => p.success)?.data;
  // Une esquisse ou un PNJ sans fiche allégée : pas de jet, la narration a déjà dit la tentative.
  if (!fiche) return null;

  const jet = NPC_CHECK_ACTIONS[params.action];
  const dc = dcForTier(params.tier);
  // V4-195 (Passage sans trace) : « ne laisse aucune trace » : pister le personnage qui porte le sort échoue, sans dé.
  // Coût (QUOTAS) : une lecture des effets du personnage, seulement quand un PNJ piste.
  if (params.action === "pister" && params.campaignId && params.pcEntityId) {
    const rows = await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [params.pcEntityId], participantIds: [] });
    const effets = rows.flatMap((r) => effectFromRow(r, params.pcEntityId!) ?? []);
    if (sansTraces(effets)) {
      const types: FaitNarrable[] = [];
      const dit = fait(types, { sorte: "piste_effacee", acteur: ref(params.npcId, params.npcName ?? entites[0]?.name ?? "Le PNJ"), moyen: { cle: "pass-without-trace", nom: "Passage sans trace" }, issue: "echec" });
      await insertSessionEvent(supabase, {
        sessionId: params.sessionId,
        seq: await nextEventSeq(supabase, params.sessionId),
        kind: "rule_application",
        actor: "system",
        actorUserId: null,
        payload: { __v: 1, source: NPC_CHECK_SOURCE, entity_id: params.npcId, changes_text: [dit], types: rangerLesFaits(types, [dit]), hints_text: [], ignored_text: [] } as unknown as Json,
      });
      return dit;
    }
  }
  // V4-105 (suite) — symétrie avec le personnage (CAP §2 ter) : Empoisonné, Effrayé… pèsent sur ses tests, Paralysé sur ses sauvegardes.
  const profil = profilDEtats({ conditions: (runtime?.conditions ?? []).map((key) => ({ key, sourceId: null })), definitions });
  const soleil = jet.kind === "save" ? null : await soleilDuPnj(supabase, fiche, params.campaignId);
  const selonEtats = jet.kind === "save" ? sauvegardeSelonEtats(profil, jet.key) : combinerTous(testSelonEtats(profil, { ability: SKILL_ABILITIES[jet.key] }).avantage, soleil?.avantage ?? "normal");
  // V4-94 : son Épuisement (état de jeu du PNJ) retranche 2 par niveau.
  // V4-175 : revenu d'entre les morts (Rappel à la vie), son malus aux Tests d20 ; lu seulement dans une partie.
  const retour = params.campaignId ? await malusDuRetourDuPnj(supabase, { campaignId: params.campaignId, entityId: params.npcId }) : 0;
  const issue = resoudreJetPnj(modificateurJetPnj(fiche, jet) + malusDEpuisement(runtime?.exhaustion ?? 0) + retour, dc, serverRng, selonEtats);
  const types: FaitNarrable[] = [];
  const commun = {
    acteur: ref(params.npcId, params.npcName ?? entites[0]?.name ?? "Le PNJ"),
    // V4-190 : le soleil est un fait du monde, la narration peut le dire (pas le dé ni le total).
    ...(soleil?.avantage === "disadvantage" ? { circonstances: ["plein_soleil" as const] } : {}),
  };
  const skillSurPj = params.onPc ? PC_OBSERVATION_CHECKS[params.action] : undefined;
  // V3.2-80 — un jet sur le personnage se lance en secret, comme le MJ le ferait : ni verdict ni DD pour la personne qui
  // joue. Le fait typé part au journal et dans la réponse du tour : il ne les porte pas non plus (règle 5).
  const dit = params.onPc && skillSurPj
    ? fait(types, { ...commun, sorte: "tentative_secrete", moyen: { cle: params.action, nom: jet.label.replace(" quelqu'un", "") }, cible: ref(params.onPc.pcEntityId, params.onPc.pcName, { estLePersonnage: true }) })
    : fait(types, { ...commun, sorte: "tentative", moyen: { cle: params.action, nom: params.tente ?? jet.label }, mesures: { dd: dc }, issue: issue.reussi ? "reussite" : "echec" });

  const event = await insertSessionEvent(supabase, {
    sessionId: params.sessionId,
    seq: await nextEventSeq(supabase, params.sessionId),
    kind: "rule_application",
    actor: "system",
    actorUserId: null,
    payload: { __v: 1, source: NPC_CHECK_SOURCE, entity_id: params.npcId, changes_text: [dit], types: rangerLesFaits(types, [dit]), hints_text: [], ignored_text: [] } as unknown as Json,
  });
  if (params.onPc && skillSurPj && issue.reussi) {
    await learnFromNpcCheckOnPc(supabase, {
      campaignId: params.onPc.campaignId,
      npcId: params.npcId,
      pcEntityId: params.onPc.pcEntityId,
      skill: skillSurPj,
      total: issue.total,
      dc,
      sourceEventId: event.id,
    });
  }
  return dit;
}

/**
 * V3.2-82 — Le DD d'un jet opposé : le personnage ment à un PNJ de la scène,
 * se cache de lui ou lui fait les poches ; le PNJ lance sa Perspicacité ou sa
 * Perception (dé du serveur, règle 8) et son total devient le DD. Le dé et le
 * modificateur ne quittent jamais le serveur : seul le DD part, comme tout DD.
 *
 * `null` (le palier habituel s'applique) : une compétence sans opposition, ou
 * un PNJ sans fiche allégée. La fiche se lit avec le client de l'appelant :
 * à une table, une joueuse ne la lit pas (RLS) et garde le palier.
 *
 * Coût (docs/QUOTAS.md) : une lecture, seulement pour ces trois compétences
 * quand la cible est un présent de la scène.
 */
export async function ddOpposeDuPnj(
  supabase: TypedClient,
  params: { npcId: string; skill: Skill; /** V4-105 : la partie, pour lire ses états (Empoisonné, Effrayé…). */ campaignId?: string | null }
): Promise<{ dc: number; label: string; /** V4-190 : son jet au désavantage, en plein soleil. */ auSoleil?: true } | null> {
  const jet = jetOppose(params.skill);
  if (!jet || jet.kind !== "skill") return null;
  const [blocs, runtime, definitions] = await Promise.all([
    listBlocksByTypeForEntities(supabase, [params.npcId], "statblock"),
    params.campaignId ? getEntityRuntimeState(supabase, params.npcId, params.campaignId) : null,
    definitionsDEtatsDeLaCampagne(supabase, params.campaignId),
  ]);
  const fiche = blocs.map((b) => zStatblockBlockData.safeParse(b.data)).find((p) => p.success)?.data;
  if (!fiche) return null;
  const profil = profilDEtats({ conditions: (runtime?.conditions ?? []).map((key) => ({ key, sourceId: null })), definitions });
  const soleil = await soleilDuPnj(supabase, fiche, params.campaignId ?? undefined);
  const dc = ddOppose(fiche, params.skill, serverRng, combinerTous(testSelonEtats(profil, { ability: SKILL_ABILITIES[jet.key] }).avantage, soleil?.avantage ?? "normal"));
  return dc === null ? null : { dc, label: jet.label, ...(soleil?.avantage === "disadvantage" ? { auSoleil: true } : {}) };
}

/**
 * V4-190 — la Sensibilité au soleil d'un PNJ sur ses tests hors combat : désavantage dehors, en plein jour
 * (`sceneEnPleinSoleil`). `null` : ses traits ne disent rien du soleil (rien n'est lu), ou pas de partie.
 */
async function soleilDuPnj(supabase: TypedClient, fiche: { traits?: readonly { name: string }[] }, campaignId: string | undefined): Promise<{ avantage: Avantage; raisons: string[] } | null> {
  const traits = modificateursDesTraits(fiche.traits);
  if (!campaignId || !litLeSoleil(traits, ["check"])) return null;
  return testAuSoleil(traits, await sceneEnPleinSoleil(supabase, { campaignId }));
}
