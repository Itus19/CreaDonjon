import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Skill } from "@/src/core/rules/abilities";
import { attitudeDnd, classerDemande, estUneInfluence, faitSansTest, lireDemande, testDInfluence, type AttitudeDnd } from "@/src/core/rules/influence";
import { etudeDeLaCreature } from "@/src/core/rules/etudier";
import { typeDeCreatureSrd } from "@/src/core/rules/targetRestriction";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { getCombatParticipantById, listCombatParticipants } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { DEMANDES_FR } from "@/src/i18n/fr";

type TypedClient = SupabaseClient<Database>;

const ATTITUDE_FR: Record<AttitudeDnd, string> = { amicale: "amicale", indifferente: "indifférente", hostile: "hostile" };

/** Le bloc de stats d'une fiche du wiki : son Intelligence et son type. */
async function profilDuPnj(supabase: TypedClient, npcId: string): Promise<{ intelligence: number | null; type: string | null }> {
  const [bloc] = await listBlocksByTypeForEntities(supabase, [npcId], "statblock");
  const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  return lu?.success ? { intelligence: lu.data.abilities.int, type: typeDeCreatureSrd(lu.data.creature_type) } : { intelligence: null, type: null };
}

export type InfluenceALaPose =
  | { kind: "sans_test"; fait: string }
  | { kind: "test"; dd: number; avantage: "advantage" | "disadvantage" | "normal"; note: string };

/**
 * V4-90 — un test de Charisme (ou de Dressage) du personnage solo sur un
 * présent de la scène est l'action Influence (option A de l'auteur) : la
 * demande, lue par le lexique fermé, croisée avec son attitude (axe amitié ;
 * en combat, son camp) et, en combat, son but et son moral. Accord ou refus
 * sans test ; sinon le DD et l'avantage de la règle 2024. `null` : pas une
 * influence (autre compétence, Dressage sur un humanoïde). Coût : le bloc de
 * stats du présent, son attitude envers le personnage, la scène ; en combat,
 * les lignes du combat.
 */
export async function influenceALaPose(
  supabase: TypedClient,
  p: { campaignId: string; pcEntityId: string; npcId: string; skill: Skill; text: string; qui: string; cible: string },
): Promise<InfluenceALaPose | null> {
  const profil = await profilDuPnj(supabase, p.npcId);
  if (!estUneInfluence(p.skill, profil.type)) return null;
  const [attitudes, scene] = await Promise.all([
    listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: [p.npcId], targetEntityId: p.pcEntityId }),
    getSceneState(supabase, p.campaignId),
  ]);
  const axe = (attitudes[0]?.axes as Record<string, unknown> | undefined)?.friendship_hostility;
  let camp: "ennemi" | "allie" | null = null;
  if (scene?.activeCombatId) {
    const lignes = await listCombatParticipants(supabase, scene.activeCombatId);
    const pnj = lignes.find((l) => l.entity_id === p.npcId);
    const pj = lignes.find((l) => l.entity_id === p.pcEntityId);
    if (pnj && pj) camp = pnj.is_ally === pj.is_ally ? "allie" : "ennemi";
  }
  const attitude = attitudeDnd({ amitie: typeof axe === "number" ? axe : null, camp });
  const esprit = scene?.combatMinds?.esprits[p.npcId];
  const demande = lireDemande(p.text, DEMANDES_FR);
  const classe = classerDemande(demande, { attitude, combat: camp && esprit ? { but: esprit.but, etat: esprit.etat } : null });
  if (classe.disposition !== "hesitante") return { kind: "sans_test", fait: faitSansTest({ qui: p.qui, cible: p.cible, disposition: classe.disposition, raison: classe.raison }) };
  const test = testDInfluence({ intelligence: profil.intelligence, attitude });
  const pourquoi = test.avantage === "advantage" ? " : avantage" : test.avantage === "disadvantage" ? " : désavantage" : "";
  return { kind: "test", ...test, note: `pour influencer ${p.cible}, qui hésite (${ATTITUDE_FR[attitude]}${pourquoi})` };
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
