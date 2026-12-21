import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { enterScene, type ConvoqueEnScene, type SceneState } from "@/src/core/rules/scene";
import { statblockFromMonsterBlocks } from "@/src/core/rules/srdMapping";
import { attaquesDuConvoque, creatureProfile, nomsDuConvoque } from "@/src/core/rules/convocation";
import { CONTROLE_MINUTES, aReprendre, creatureAnimee, echusAuTemps, enMinutesDuMonde, nombreAAnimer, nombreAReprendre, reaffirmeDansLaPhrase, type MortAnime } from "@/src/core/rules/mortsAnimes";
import { zActionsBlockData, zStatBlockBlockData, type ActionsBlockData, type TraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { listCombatParticipants, updateCombatParticipant } from "@/src/server/repos/combats";
import { upsertAttitude } from "@/src/server/repos/psyche";
import { addEntityParticipant } from "@/src/server/services/combats";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { promoteToEntity } from "@/src/server/services/promotion";

type TypedClient = SupabaseClient<Database>;

/** La clé du sort dans le SRD 2024. */
export const ANIMATION_DES_MORTS = "animate-dead";
/** La disposition des morts-vivants animés dans la scène (comme `familier`) : ils suivent leur maître. */
export const DISPOSITION_MORT_ANIME = "mort-anime";

const NOMS = { skeleton: "Squelette", zombie: "Zombi" } as const;

/**
 * V4-195 (Animation des morts, choix de l'auteur du 21 décembre) — le sort lancé en solo.
 *
 * Chaque mort-vivant animé reçoit sa page du wiki (la fiche du squelette ou du zombi du SRD), entre dans la scène
 * auprès du personnage et le suit (`scene.mortsAnimes`). En combat, il entre aussi au combat dans son camp, à son
 * initiative, et obéit comme une créature convoquée (sans ordre, il esquive). Il obéit 24 heures ; une phrase qui
 * réaffirme l'emprise (« je garde le contrôle de mes squelettes ») reprend ceux qui obéissent encore, au lieu d'en
 * animer un nouveau.
 *
 * Coût : par créature animée, une page et son bloc ; en combat, une ligne et son initiative. Reprendre ne lit rien.
 */
export async function animerDesMortsSolo(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; scene: SceneState; pc: { id: string; nom: string }; slotLevel: number; texte: string; locale: Locale },
): Promise<{ scene: SceneState; faits: string[] }> {
  const miens = p.scene.mortsAnimes?.[p.pc.id] ?? [];
  const maintenant = enMinutesDuMonde(p.scene.time);
  const echeance = maintenant + CONTROLE_MINUTES;

  if (reaffirmeDansLaPhrase(p.texte) && miens.length > 0) {
    const repris = aReprendre(miens, p.scene.time, nombreAReprendre(p.slotLevel), echeance);
    if (repris.length === 0) return { scene: p.scene, faits: [`Aucun mort-vivant n'obéit encore à ${p.pc.nom} : Animation des morts ne reprend personne.`] };
    const ids = new Set(repris.map((m) => m.entityId));
    const liste = [...miens.filter((m) => !ids.has(m.entityId)), ...repris];
    return {
      scene: { ...p.scene, mortsAnimes: { ...(p.scene.mortsAnimes ?? {}), [p.pc.id]: liste } },
      faits: [`${p.pc.nom} réaffirme son emprise sur ${repris.length} mort${repris.length > 1 ? "s" : ""}-vivant${repris.length > 1 ? "s" : ""} : 24 heures de plus.`],
    };
  }

  const cle = creatureAnimee(p.texte);
  const entry = await getRuleEntryForWorld(supabase, p.worldId, cle, "fr");
  const stat = zStatBlockBlockData.safeParse(entry?.blocks.find((b) => b.blockType === "stat_block")?.data);
  if (!entry || !stat.success) return { scene: p.scene, faits: [`La fiche de la créature « ${NOMS[cle]} » manque au ruleset : Animation des morts n'anime rien.`] };
  const actions = entry.blocks.find((b) => b.blockType === "actions")?.data as ActionsBlockData | undefined;
  const fiche = statblockFromMonsterBlocks({ statBlock: stat.data, traits: entry.blocks.find((b) => b.blockType === "traits")?.data as TraitsBlockData | undefined, actions });

  const combatId = p.scene.activeCombatId ?? null;
  const lignes = combatId ? await listCombatParticipants(supabase, combatId) : [];
  const ligneDuPj = lignes.find((l) => l.entity_id === p.pc.id) ?? null;

  let scene = p.scene;
  const nouveaux: MortAnime[] = [];
  const convoques: ConvoqueEnScene[] = [];
  const total = nombreAAnimer(p.slotLevel);
  const rang = miens.length;
  for (let i = 0; i < total; i++) {
    const nom = `${NOMS[cle]} de ${p.pc.nom}${total + rang > 1 ? ` ${rang + i + 1}` : ""}`;
    const cree = await promoteToEntity(supabase, {
      worldId: p.worldId,
      createdBy: p.callerId,
      name: nom,
      entityKind: "character",
      visibilityLevel: "public",
      visibilityScopeId: null,
      blocks: [{ label: "Description", text: `Un mort-vivant (${NOMS[cle].toLowerCase()}) animé par ${p.pc.nom} avec Animation des morts. Il obéit à ses ordres mentaux pendant 24 heures, puis cesse d'obéir si le sort n'est pas relancé sur lui.` }],
      statblock: { label: "Fiche", data: fiche },
    });
    if (!cree.ok) continue;
    scene = enterScene(scene, { entityId: cree.entity.id, zone: "engaged", disposition: DISPOSITION_MORT_ANIME });
    nouveaux.push({ entityId: cree.entity.id, jusqua: echeance, cle });
    if (combatId && ligneDuPj) {
      const ligne = await addEntityParticipant(supabase, { combatId, entityId: cree.entity.id, campaignId: p.campaignId, locale: p.locale, isAlly: ligneDuPj.is_ally });
      if (!ligne) continue;
      if (ligneDuPj.initiative !== null) await updateCombatParticipant(supabase, ligne.id, { initiative: ligneDuPj.initiative });
      const c = convoqueDuMort({ stat: stat.data, actions, combatId, participantId: ligne.id, maitreId: p.pc.id, label: nom });
      if (c) convoques.push(c);
    }
  }
  if (nouveaux.length === 0) return { scene: p.scene, faits: ["Les pages des morts-vivants n'ont pas pu être créées : Animation des morts n'anime rien."] };
  scene = {
    ...scene,
    mortsAnimes: { ...(scene.mortsAnimes ?? {}), [p.pc.id]: [...miens, ...nouveaux] },
    ...(convoques.length > 0 ? { convoques: [...(scene.convoques ?? []), ...convoques] } : {}),
  };
  const qui = nouveaux.length > 1 ? `${nouveaux.length} ${NOMS[cle].toLowerCase()}s se relèvent` : `Un ${NOMS[cle].toLowerCase()} se relève`;
  return { scene, faits: [`${qui} et obéissent à ${p.pc.nom} pendant 24 heures${combatId ? " : ils agissent juste après lui, selon ses ordres (sans ordre, ils esquivent)" : " : ils le suivent"}.`] };
}

/** Le mort-vivant tel que le tour des PNJ joue une créature convoquée : ses attaques chiffrées, sans ordre au départ. */
export function convoqueDuMort(p: { stat: Parameters<typeof creatureProfile>[0]; actions: ActionsBlockData | undefined; combatId: string; participantId: string; maitreId: string; label: string }): ConvoqueEnScene | null {
  const profil = creatureProfile(p.stat, {});
  const lues = zActionsBlockData.safeParse(p.actions);
  const { attaques, parTour } = attaquesDuConvoque(lues.success ? lues.data.actions : [], profil, {}, null);
  return { combatId: p.combatId, participantId: p.participantId, maitreId: p.maitreId, noms: nomsDuConvoque(p.label, "Animation des morts").slice(0, 10), attaques: attaques.slice(0, 6), parTour: Math.max(1, Math.min(10, parTour)) };
}

/**
 * À chaque tour du solo : l'emprise échue (24 heures sans relance) prend fin. Le mort-vivant quitte la suite du
 * personnage, reste où il est, et devient hostile à son ancien maître (son attitude). En combat, sa ligne change de
 * camp et ne reçoit plus d'ordre. Coût : rien sans mort-vivant échu ; sinon une écriture d'attitude par créature,
 * et en combat une lecture des lignes et une écriture par ligne.
 */
export async function echeancesDesMortsAnimes(supabase: TypedClient, p: { campaignId: string; scene: SceneState; pc: { id: string; nom: string } }): Promise<{ scene: SceneState; faits: string[] }> {
  const miens = p.scene.mortsAnimes?.[p.pc.id] ?? [];
  const echus = echusAuTemps(miens, p.scene.time);
  if (echus.length === 0) return { scene: p.scene, faits: [] };
  const ids = new Set(echus.map((m) => m.entityId));
  for (const m of echus) {
    await upsertAttitude(supabase, { campaignId: p.campaignId, sourceEntityId: m.entityId, targetEntityId: p.pc.id, axes: { friendship_hostility: -100 } });
  }
  const combatId = p.scene.activeCombatId ?? null;
  const lignesEchues = new Set<string>();
  if (combatId) {
    const lignes = await listCombatParticipants(supabase, combatId);
    const pj = lignes.find((l) => l.entity_id === p.pc.id);
    for (const l of lignes) {
      if (!l.entity_id || !ids.has(l.entity_id)) continue;
      lignesEchues.add(l.id);
      if (pj) await updateCombatParticipant(supabase, l.id, { isAlly: !pj.is_ally });
    }
  }
  const restent = miens.filter((m) => !ids.has(m.entityId));
  const scene: SceneState = {
    ...p.scene,
    present: p.scene.present.map((x) => (ids.has(x.entityId) ? { ...x, disposition: "hostile" } : x)),
    mortsAnimes: { ...(p.scene.mortsAnimes ?? {}), [p.pc.id]: restent },
    ...(lignesEchues.size > 0 ? { convoques: (p.scene.convoques ?? []).filter((c) => !lignesEchues.has(c.participantId)) } : {}),
  };
  return { scene, faits: [`${echus.length > 1 ? `${echus.length} morts-vivants cessent` : "Un mort-vivant cesse"} d'obéir à ${p.pc.nom} : 24 heures ont passé sans que le sort soit relancé. ${echus.length > 1 ? "Ils deviennent hostiles" : "Il devient hostile"}.`] };
}

/**
 * À l'ouverture d'un combat : chaque mort-vivant entré avec son maître reçoit sa place parmi les créatures convoquées
 * (ses attaques chiffrées d'après la fiche de sa sorte, sans ordre au départ). Coût : une lecture de règle par sorte.
 */
export async function convoquesDesMortsEntres(
  supabase: TypedClient,
  p: { worldId: string; scene: SceneState; combatId: string; entres: readonly { id: string; participantId: string; label: string }[] },
): Promise<ConvoqueEnScene[]> {
  const sortes = new Map<string, { stat: Parameters<typeof creatureProfile>[0]; actions: ActionsBlockData | undefined } | null>();
  const convoques: ConvoqueEnScene[] = [];
  const maintenant = enMinutesDuMonde(p.scene.time);
  for (const [maitreId, liste] of Object.entries(p.scene.mortsAnimes ?? {})) {
    for (const m of liste) {
      if (m.jusqua <= maintenant) continue;
      const entre = p.entres.find((e) => e.id === m.entityId);
      if (!entre) continue;
      if (!sortes.has(m.cle)) {
        const entry = await getRuleEntryForWorld(supabase, p.worldId, m.cle, "fr");
        const stat = zStatBlockBlockData.safeParse(entry?.blocks.find((b) => b.blockType === "stat_block")?.data);
        sortes.set(m.cle, entry && stat.success ? { stat: stat.data, actions: entry.blocks.find((b) => b.blockType === "actions")?.data as ActionsBlockData | undefined } : null);
      }
      const sorte = sortes.get(m.cle);
      if (!sorte) continue;
      const c = convoqueDuMort({ ...sorte, combatId: p.combatId, participantId: entre.participantId, maitreId, label: entre.label });
      if (c) convoques.push(c);
    }
  }
  return convoques;
}
