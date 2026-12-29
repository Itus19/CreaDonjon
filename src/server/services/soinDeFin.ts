import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { candidatsAuSoin, CIBLE_RAYON_DU_SOIN, CIBLE_SOIN_DE_FIN, clesDuSoinEnAttente, regleDeSoin, sansLeSoinEnAttente, soigneALaFin, soinNommeDansLaPhrase, soinsEnAttente, type CandidatAuSoin } from "@/src/core/rules/soinDeFin";
import { metresDeLEffet } from "@/src/core/rules/fauvesDuCoup";
import { phraseDeSoinBloque, soinsBloques } from "@/src/core/rules/soinsBloques";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { cleDOffre, poserOffreDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { getActiveCombatForCampaign, getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import type { SceneState } from "@/src/core/rules/scene";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { applySignedEngineChange, type EngineChangeLine } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;
/** V4-248 : cette ligne ne peut pas regagner de PV pour l'instant. */
const empeche = (l: CombatParticipantRow) => Array.isArray(l.conditions) && soinsBloques(l.conditions.filter((c): c is string => typeof c === "string"));
const posDe = (l: CombatParticipantRow) => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);

/**
 * V4-197 (Illusion guérisseuse, esquisse A) — à la fin d'effets (`expireFeatureEffects`), AVANT que leur objet de sort
 * ne soit renvoyé : un effet qui porte `on_end.heal_near_own_object` soigne une créature au choix de son porteur
 * (`candidatsAuSoin`). En solo, le plus blessé, sauf si une phrase en a nommé un (`scene.soinsChoisis`). À la table,
 * une demande au porteur : l'offre `soigner--<règle>` et la liste figée des lignes possibles sur sa ligne, le plus
 * blessé coché ; la réponse soigne (`soignerUneLigne`), et sans réponse avant la fin du tour, le plus blessé l'est
 * (`soinsSansReponse`). Coût : rien sans un tel effet ; sinon la partie, l'état de jeu des PJ à portée, une écriture.
 * Rend les phrases du journal.
 */
export async function soignerALaFin(
  supabase: TypedClient,
  p: { campaignId: string; finis: readonly ActiveDurableEffect[]; participants: readonly CombatParticipantRow[]; pcIds: ReadonlySet<string>; gm: boolean; ownEntityId?: string; callerId: string },
): Promise<string[]> {
  const phrases: string[] = [];
  const estPj = (l: CombatParticipantRow) => l.entity_id !== null && p.pcIds.has(l.entity_id);
  const candidat = async (l: CombatParticipantRow): Promise<CandidatAuSoin> => {
    if (!estPj(l)) return { cle: l.id, pv: l.hp_current, pvMax: l.hp_max, pos: posDe(l) };
    const etat = await getEntityRuntimeState(supabase, l.entity_id!, p.campaignId);
    return { cle: l.id, pv: etat.hp.current, pvMax: l.hp_max, pos: posDe(l) };
  };
  let campagne: Awaited<ReturnType<typeof getCampaignById>> | undefined;
  for (const effet of p.finis) {
    const montant = metresDeLEffet(effet.modifiers, CIBLE_SOIN_DE_FIN);
    if (montant === undefined || !effet.ruleKey) continue;
    const ligne = effet.bearer.startsWith("participant:") ? p.participants.find((l) => `participant:${l.id}` === effet.bearer) : p.participants.find((l) => l.entity_id === effet.bearer);
    if (!ligne) continue;
    const objet = p.participants.find((o) => estObjetDeSort(o) && o.summoned_by === ligne.id && o.rule_key === effet.ruleKey);
    const allies = objet ? p.participants.filter((l) => l.id !== ligne.id && l.is_ally === ligne.is_ally && !estObjetDeSort(l) && !empeche(l) && posDe(l) !== null) : [];
    const entree = { porteur: await candidat(ligne), allies: await Promise.all(allies.map(candidat)), objet: objet ? posDe(objet) : null, rayonM: metresDeLEffet(effet.modifiers, CIBLE_RAYON_DU_SOIN) ?? 1.5 };
    const soin = Math.round(montant);
    campagne ??= await getCampaignById(supabase, p.campaignId);
    if (!campagne) continue;
    const parDefaut = soigneALaFin(entree);
    if (campagne.mode !== "solo") {
      // La table : la demande au porteur, posée sous sa ligne pour le tour en cours.
      const combat = ligne.combat_id ? await getCombatById(supabase, ligne.combat_id) : null;
      const possibles = candidatsAuSoin(entree).map((c) => c.cle);
      if (!combat || combat.status !== "running" || !parDefaut) continue;
      const stamp = turnStamp(combat.round, combat.turn_index);
      const usage = poserOffreDeReaction(turnUsageOf(ligne.turn_usage), { regle: regleDeSoin(effet.ruleKey), sourceId: parDefaut }, stamp);
      const avecAttente = { ...usage, once: { ...usage.once, ...clesDuSoinEnAttente({ ruleKey: effet.ruleKey, stamp, montant: soin, ids: possibles }) } };
      if (p.gm || ligne.entity_id === p.ownEntityId) await updateCombatParticipant(supabase, ligne.id, { turnUsage: avecAttente as unknown as Json });
      else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "turn_usage", id: ligne.id, turn_usage: avecAttente }] });
      phrases.push(`${effet.label} prend fin : ${ligne.label} choisit qui récupère ${soin} PV.`);
      continue;
    }
    // Le solo : le nom dit par une phrase, s'il est à portée ; sinon le plus blessé.
    const scene = await getSceneState(supabase, p.campaignId);
    const nomme = ligne.entity_id ? scene?.soinsChoisis?.[ligne.entity_id] : undefined;
    const possibles = new Set(candidatsAuSoin(entree).map((c) => c.cle));
    const choisi = nomme && nomme.effet === effet.instanceId ? p.participants.find((l) => possibles.has(l.id) && l.label === nomme.nom) : undefined;
    const soigne = choisi ?? (parDefaut ? p.participants.find((l) => l.id === parDefaut) : undefined);
    if (!soigne) continue;
    const pris = await soignerUneLigne(supabase, { campaignId: p.campaignId, ligne: soigne, soin, estPj: estPj(soigne), direct: p.gm || (soigne.entity_id !== null && soigne.entity_id === p.ownEntityId), callerId: p.callerId, note: `${effet.label} prend fin : ${soin} PV rendus` });
    phrases.push(pris ? `${effet.label} prend fin : ${soigne.label} récupère ${soin} PV.` : `${effet.label} prend fin. ${phraseDeSoinBloque(soigne.label)}`);
  }
  return phrases;
}

/** Rend `soin` PV à une ligne, sans dépasser son maximum : directement (MJ, son personnage) ou par un changement signé. `false` : ses soins sont bloqués. */
export async function soignerUneLigne(
  supabase: TypedClient,
  p: { campaignId: string; ligne: CombatParticipantRow; soin: number; estPj: boolean; direct: boolean; callerId: string; note: string },
): Promise<boolean> {
  const signes: EngineChangeLine[] = [];
  // V4-248 : ses soins sont bloqués, rien ne lui est rendu.
  if (empeche(p.ligne)) return false;
  if (p.estPj && p.ligne.entity_id) {
    const etat = await getEntityRuntimeState(supabase, p.ligne.entity_id, p.campaignId);
    const apres = Math.min(p.ligne.hp_max ?? Number.MAX_SAFE_INTEGER, etat.hp.current + p.soin);
    if (p.direct) {
      await applyRuntimeStateChange(supabase, { entityId: p.ligne.entity_id, campaignId: p.campaignId, patch: { hp: { current: apres } }, note: p.note, actor: "system", actorUserId: p.callerId });
      await updateCombatParticipant(supabase, p.ligne.id, { hpCurrent: apres });
    } else signes.push({ kind: "runtime", id: p.ligne.entity_id, hp: apres });
  } else {
    const apres = Math.min(p.ligne.hp_max ?? Number.MAX_SAFE_INTEGER, (p.ligne.hp_current ?? 0) + p.soin);
    if (p.direct) await updateCombatParticipant(supabase, p.ligne.id, { hpCurrent: apres });
    else signes.push({ kind: "participant", id: p.ligne.id, hp: apres });
  }
  if (signes.length > 0) await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: signes });
  return true;
}

/**
 * La fin du tour où la demande a été faite, sans réponse : la créature cochée (la plus blessée) est soignée, et la
 * demande retirée. Appelé à la bascule (`advanceCombatTurnWithPcStart`), par le MJ. Coût : rien sans demande en
 * attente ; sinon une écriture de la ligne et celles du soin.
 */
export async function soinsSansReponse(
  supabase: TypedClient,
  p: { campaignId: string; combat: { round: number; turn_index: number }; lignes: readonly CombatParticipantRow[]; pcIds: ReadonlySet<string>; callerId: string },
): Promise<string[]> {
  const stamp = turnStamp(p.combat.round, p.combat.turn_index);
  const phrases: string[] = [];
  for (const ligne of p.lignes) {
    const usage = turnUsageOf(ligne.turn_usage);
    const echus = soinsEnAttente(usage.once).filter((s) => s.stamp !== stamp);
    if (echus.length === 0) continue;
    let once: Record<string, string> = { ...usage.once };
    for (const s of echus) {
      once = sansLeSoinEnAttente(once, s.ruleKey);
      const offre = cleDOffre({ regle: regleDeSoin(s.ruleKey), sourceId: s.ids[0] ?? "" });
      once = Object.fromEntries(Object.entries(once).filter(([k]) => k !== offre));
    }
    await updateCombatParticipant(supabase, ligne.id, { turnUsage: { ...usage, once } as unknown as Json });
    for (const s of echus) {
      const soigne = p.lignes.find((l) => l.id === s.ids[0]);
      if (!soigne) continue;
      const pris = await soignerUneLigne(supabase, { campaignId: p.campaignId, ligne: soigne, soin: s.montant, estPj: soigne.entity_id !== null && p.pcIds.has(soigne.entity_id), direct: true, callerId: p.callerId, note: `${ligne.label} : ${s.montant} PV rendus` });
      phrases.push(`${ligne.label} n'a pas choisi : ${pris ? `${soigne.label} récupère ${s.montant} PV.` : phraseDeSoinBloque(soigne.label)}`);
    }
  }
  return phrases;
}

/**
 * Le solo (esquisse A) : « quand la réplique finira, je soignerai Ysolde » — tant qu'un effet du personnage soigne en
 * finissant, une phrase qui nomme un combattant de son camp le retient (`scene.soinsChoisis`). Coût : rien sans un tel
 * effet ; sinon les lignes du combat en cours. Rend la scène et la phrase du journal.
 */
export async function soinNommeEnSolo(
  supabase: TypedClient,
  p: { ctx: Pick<CharacterActionContext, "entityId" | "activeEffects">; text: string; campaignId: string; scene: SceneState },
): Promise<{ scene: SceneState; fait: string } | null> {
  const effet = p.ctx.activeEffects.find((e) => e.ruleKey && e.modifiers.some((m) => m.target === CIBLE_SOIN_DE_FIN));
  if (!effet?.ruleKey || !/soign/i.test(p.text)) return null;
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat) return null;
  const lignes = await listCombatParticipants(supabase, combat.id);
  const moi = lignes.find((l) => l.entity_id === p.ctx.entityId);
  const noms = lignes.filter((l) => moi && l.is_ally === moi.is_ally && !estObjetDeSort(l)).map((l) => l.label);
  const nom = soinNommeDansLaPhrase(p.text, noms);
  if (!nom) return null;
  return { scene: { ...p.scene, soinsChoisis: { ...(p.scene.soinsChoisis ?? {}), [p.ctx.entityId]: { effet: effet.instanceId, nom } } }, fait: `${effet.label} : à sa fin, le soin ira à ${nom}, si cette personne est à portée.` };
}
