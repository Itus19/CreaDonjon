import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { nomsDesLanguesPour } from "@/src/server/services/languesDuRuleset";
import type { Database } from "@/src/types/database";
import type { Skill } from "@/src/core/rules/abilities";
import { attitudeDnd, classerDemande, comprendLaPersonne, estUneInfluence, faitSansTest, influenceEnAttente, influenceExigeDEtreCompris, lireDemande, testDInfluence, type AttitudeDnd } from "@/src/core/rules/influence";
import { etudeDeLaCreature } from "@/src/core/rules/etudier";
import { typeDeCreatureSrd } from "@/src/core/rules/targetRestriction";
import { amitieDansLaScene } from "@/src/core/rules/sceneLife";
import { offreDeLArgent } from "@/src/core/worldgen/condition";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { apaiseeParLeSort, attitudeApaisee } from "@/src/core/rules/apaisement";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { getCombatParticipantById, listCombatParticipants } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { offreFaceAuManque } from "@/src/server/services/conditionDesGens";
import { DEMANDES_FR, SKILL_LABELS_FR } from "@/src/i18n/fr";

type TypedClient = SupabaseClient<Database>;

const ATTITUDE_FR: Record<AttitudeDnd, string> = { amicale: "amicale", indifferente: "indifférente", hostile: "hostile" };

/** Le bloc de stats d'une fiche du wiki : son Intelligence et son type. */
async function profilDuPnj(supabase: TypedClient, npcId: string): Promise<{ intelligence: number | null; type: string | null; langues: string | null }> {
  const [bloc] = await listBlocksByTypeForEntities(supabase, [npcId], "statblock");
  const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  return lu?.success ? { intelligence: lu.data.abilities.int, type: typeDeCreatureSrd(lu.data.creature_type), langues: lu.data.languages ?? null } : { intelligence: null, type: null, langues: null };
}

export type InfluenceALaPose =
  | { kind: "sans_test"; fait: string }
  /** V4-183 : l'essai n'a pas lieu (elle ne comprend pas ; trop tôt après un échec) : dit, rien n'est payé. */
  | { kind: "refus"; fait: string }
  /** `demande` : la demande lue, notée à la résolution si le test échoue (24 heures d'attente). */
  | { kind: "test"; dd: number; avantage: "advantage" | "disadvantage" | "normal"; note: string; demande: string | null; /** V4-377 : la ligne « Langues » de sa fiche. */ langues: string | null };

/**
 * V4-90 — un test de Charisme (ou de Dressage) du personnage solo sur un
 * présent de la scène est l'action Influence (option A de l'auteur) : la
 * demande, lue par le lexique fermé, croisée avec son attitude (axe amitié ;
 * en combat, son camp ; V4-35 : l'accueil de sa ville tant qu'ils ne se connaissent pas) et, en combat, son but et son moral. Accord ou refus
 * sans test ; sinon le DD et l'avantage de la règle 2024. `null` : pas une
 * influence (autre compétence, Dressage sur un humanoïde). Coût : le bloc de
 * stats du présent, son attitude envers le personnage, la scène ; en combat,
 * les lignes du combat. V4-221 : et, quand la phrase offre de l'argent, sa
 * condition matérielle (`offreFaceAuManque`).
 */
export async function influenceALaPose(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; pcEntityId: string; npcId: string; skill: Skill; text: string; qui: string; cible: string; /** V4-183 : les langues du personnage (clés du SRD). */ langues?: readonly string[]; /** V4-228 : elle hésite à répondre sur un sujet : la demande est connue, et le test dû. */ surUnSujet?: boolean },
): Promise<InfluenceALaPose | null> {
  const profil = await profilDuPnj(supabase, p.npcId);
  if (!estUneInfluence(p.skill, profil.type)) return null;
  const [attitudes, scene] = await Promise.all([
    listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: [p.npcId], targetEntityId: p.pcEntityId }),
    getSceneState(supabase, p.campaignId),
  ]);
  const axe = (attitudes[0]?.axes as Record<string, unknown> | undefined)?.friendship_hostility;
  let camp: "ennemi" | "allie" | null = null;
  let ligneDuPnj: string | null = null;
  if (scene?.activeCombatId) {
    const lignes = await listCombatParticipants(supabase, scene.activeCombatId);
    const pnj = lignes.find((l) => l.entity_id === p.npcId);
    const pj = lignes.find((l) => l.entity_id === p.pcEntityId);
    if (pnj && pj) camp = pnj.is_ally === pj.is_ally ? "allie" : "ennemi";
    ligneDuPnj = pnj?.id ?? null;
  }
  // V4-195 (Apaisement des émotions, l'indifférence) : apaisée, une créature hostile se lit Indifférente.
  // Coût (QUOTAS) : une lecture des effets qu'elle porte (sa fiche, sa ligne en combat).
  const effetsDuPnj = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [p.npcId], participantIds: ligneDuPnj ? [ligneDuPnj] : [] });
  const apaisee = apaiseeParLeSort(effetsDuPnj.flatMap((r) => effectFromRow(r, r.entity_id ?? `participant:${r.combat_participant_id}`) ?? []));
  const attitude = attitudeApaisee(attitudeDnd({ amitie: amitieDansLaScene(scene, p.npcId, typeof axe === "number" ? axe : null), camp }), apaisee);
  const esprit = scene?.combatMinds?.esprits[p.npcId];
  const demande = p.surUnSujet ? "renseigner" : lireDemande(p.text, DEMANDES_FR);
  // V4-183 : tromper ou persuader une créature qui ne comprend pas le personnage n'a pas lieu.
  if (influenceExigeDEtreCompris(p.skill) && comprendLaPersonne(profil.langues, p.langues ?? ["common"], await nomsDesLanguesPour(supabase, p.campaignId, p.langues)) === false) {
    return { kind: "refus", fait: `${p.cible} ne comprend pas ce que ${p.qui} lui dit : ni ${SKILL_LABELS_FR[p.skill]} ni prière n'y peuvent rien sans une langue commune.` };
  }
  // V4-183 : après un échec, la même demande de la même manière attend (24 heures, données du SRD).
  const attente = scene ? influenceEnAttente(scene.influencesRatees, { cible: p.npcId, demande, skill: p.skill }, scene.time) : null;
  if (attente) {
    const h = attente.jusqua;
    return { kind: "refus", fait: `${p.cible} a déjà repoussé cette demande de ${p.qui} (${SKILL_LABELS_FR[p.skill]}) : pas avant le jour ${h.day}, ${String(h.hour).padStart(2, "0")} h ${String(h.minute).padStart(2, "0")}, de la même manière.` };
  }
  const classe = classerDemande(demande, { attitude, combat: camp && esprit ? { but: esprit.but, etat: esprit.etat } : null });
  if (!p.surUnSujet && classe.disposition !== "hesitante") return { kind: "sans_test", fait: faitSansTest({ qui: p.qui, cible: p.cible, disposition: classe.disposition, raison: classe.raison }) };
  const test = testDInfluence({ intelligence: profil.intelligence, attitude });
  // V4-221 : le manque rend l'argent plus tentant ; une ligne rouge ne cède jamais. Une menace n'est pas une offre.
  const offre = p.skill !== "intimidation" && offreDeLArgent(p.text) ? await offreFaceAuManque(supabase, { worldId: p.worldId, scene, npcId: p.npcId }) : null;
  if (offre?.kind === "ligne_rouge") return { kind: "sans_test", fait: `${p.cible} refuse net l'argent de ${p.qui} : c'est une ligne que cette personne ne franchit pour rien au monde.` };
  const tentation = offre?.bonus ?? 0;
  const pourquoi = test.avantage === "advantage" ? " : avantage" : test.avantage === "disadvantage" ? " : désavantage" : "";
  const manque = tentation > 0 ? ` ; l'argent tente cette personne (DD abaissé de ${tentation})` : "";
  return { kind: "test", ...test, dd: test.dd - tentation, note: `pour influencer ${p.cible}, qui hésite (${ATTITUDE_FR[attitude]}${pourquoi})${manque}`, demande, langues: profil.langues };
}

/**
 * V4-90 — Étudier une créature : la compétence de savoir de son type (le
 * moteur la choisit, table « Domaines de savoir »). `null` : pas une étude.
 * La cible est un présent (`entity:`) ou une ligne du combat (`participant:`,
 * lue pour sa fiche du wiki). Coût : une ligne au plus, un bloc de stats.
 */
export async function etudeALaPose(supabase: TypedClient, p: { targetId: string; skill: Skill }): Promise<{ competence: Skill; changee: boolean } | null> {
  let npcId: string | null = null;
  if (p.targetId.startsWith("entity:")) npcId = p.targetId.slice("entity:".length);
  else if (p.targetId.startsWith("participant:")) npcId = (await getCombatParticipantById(supabase, p.targetId.slice("participant:".length)))?.entity_id ?? null;
  if (!npcId) return null;
  const profil = await profilDuPnj(supabase, npcId);
  return etudeDeLaCreature({ demandee: p.skill, typeDeCreature: profil.type });
}
