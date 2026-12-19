import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { coupAuContactDemande, lancerUnExemplaire, PREFIXE_IMPROVISEE } from "@/src/core/rules/armesEtArmures";
import { poserAuSol } from "@/src/core/rules/auSol";
import { choseABriserNommee, frapperLaChose, profilDeLaChose, type ChoseABriser } from "@/src/core/rules/chosesABriser";
import type { ProfilDObjet } from "@/src/core/rules/armesEtArmures";
import { drawThingQuality } from "@/src/core/rules/fineDc";
import type { Point } from "@/src/core/rules/geometry";
import { objetDeLaScene, rangerObjet } from "@/src/core/rules/objetDuMonde";
import { pieceCourante, type SceneState } from "@/src/core/rules/scene";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { listCombatParticipants, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { armeDuPersonnage, itemLabel, type CharacterActionContext } from "@/src/server/services/characterActions";
import { modifierLeSac } from "@/src/server/services/sacEcriture";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-189 — l'emploi des armes en jeu solo, suite de V4-93 : briser un objet (« je frappe la porte »), une arme à
 * distance qui frappe au contact (arme improvisée), l'arme lancée qui reste au sol. Le moteur tranche, les dés
 * viennent du serveur (règle 8) ; le journal dit le fait, l'IA le raconte (ADR 0148).
 */

/**
 * Une arme à distance sans Lancer avec laquelle la phrase frappe (« je le cogne avec mon arc ») devient une arme
 * improvisée (`improvised:<objet>`) ; sinon le choix ne change pas. Rien n'est lu.
 */
export function avecCoupAuContact<C extends { kind: string; actionId?: string }>(ctx: CharacterActionContext, choice: C, texte: string): C {
  if (choice.kind !== "weapon_attack" || !choice.actionId || choice.actionId.startsWith(PREFIXE_IMPROVISEE)) return choice;
  const tenue = armeDuPersonnage(ctx, choice.actionId);
  if ("error" in tenue || !tenue.weapon.isRanged || tenue.weapon.properties.includes("thrown") || !coupAuContactDemande(texte)) return choice;
  return { ...choice, actionId: `${PREFIXE_IMPROVISEE}${choice.actionId}` };
}

/** La chose que vise une attaque sans créature pour cible, et son profil ; `null` : la phrase n'en nomme aucune. */
export interface ChoseVisee {
  chose: ChoseABriser;
  profil: ProfilDObjet;
  /** Les PV qui lui restent, avant ce coup. */
  restants: number;
}

/** Le profil de la chose nommée, sa qualité tirée comme son DD fin (même graine : la porte solide reste solide). */
function profilDansLaScene(scene: SceneState, chose: ChoseABriser): ProfilDObjet {
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  const seed = deriveSeed(life?.settlement.seed ?? 0, scene.locationId, pieceCourante(scene) ?? "", chose.genre, chose.nom);
  return profilDeLaChose(chose, drawThingQuality(chose.genre, life?.settlement.wealth ?? "correcte", seed));
}

/**
 * À la pose d'une attaque sans créature visée : la chose que la phrase nomme (porte, coffre, cadenas), avec sa CA.
 * Coût (docs/QUOTAS.md) : la scène, seulement quand la phrase nomme une chose à briser.
 */
export async function choseVisee(supabase: TypedClient, p: { campaignId: string; text: string }): Promise<ChoseVisee | null> {
  const chose = choseABriserNommee(p.text);
  if (!chose) return null;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return null;
  const profil = profilDansLaScene(scene, chose);
  const objet = objetDeLaScene(scene.objetsDuMonde, { locationId: scene.locationId, piece: pieceCourante(scene), nom: chose.nom }, true);
  return { chose, profil, restants: objet.degrade ? 0 : Math.max(0, profil.hp - (objet.degats ?? 0)) };
}

/**
 * Le coup a porté sur la chose : ses dégâts subis montent dans la scène ; à 0 PV elle cède (ses fermetures ne
 * tiennent plus, Réparation peut l'effacer). Rend le fait du journal et la scène d'avant (« Annuler ce tour »).
 * Coût : une lecture et une écriture de la scène.
 */
export async function frapperLaChoseVisee(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; chose: ChoseABriser; coup: readonly { type?: string; montant: number }[] },
): Promise<{ fait: string; sceneAvant: SceneState | null }> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return { fait: `Le coup sur ${p.chose.libelle} n'a pas pu être retenu : la scène est introuvable.`, sceneAvant: null };
  // Une chose neuve qu'on frappe est tenue pour fermée (on ne brise pas une porte ouverte).
  const objet = objetDeLaScene(scene.objetsDuMonde, { locationId: scene.locationId, piece: pieceCourante(scene), nom: p.chose.nom }, true);
  const r = frapperLaChose(objet, p.chose, profilDansLaScene(scene, p.chose), p.coup);
  if (r.objet !== objet) await putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, objetsDuMonde: rangerObjet(scene.objetsDuMonde, r.objet) }, updatedBy: p.callerId });
  return { fait: r.fait, sceneAvant: scene };
}

const pos = (l: Pick<CombatParticipantRow, "pos_x" | "pos_y"> | undefined): Point | undefined => (l && l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : undefined);

/**
 * L'arme lancée a quitté la main : elle n'est plus équipée (un exemplaire d'une pile passe sur sa propre ligne) et
 * reste au sol, près de sa cible sur le plan, sinon aux pieds du personnage, jusqu'à « Ramasser » (V4-180).
 * Rend le fait du journal, le sac et la scène d'avant. Coût : le sac (une lecture, une écriture), la scène (une
 * lecture, une écriture) ; en combat, les lignes du combat pour la place de la cible.
 */
export async function lancerLArmeAuSol(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; itemId: string; targetId: string | null },
): Promise<{ fait: string | null; inventaireAvant: CharacterActionContext["inventoryData"]; sceneAvant: SceneState | null }> {
  const avant = p.ctx.inventoryData;
  const item = avant?.items.find((i) => i.id === p.itemId);
  const scene = await getSceneState(supabase, p.campaignId);
  if (!item || !scene) return { fait: null, inventaireAvant: avant, sceneAvant: scene };
  const label = itemLabel(item, p.ctx.ruleNameByKey) || "l'arme";
  let auSol: string | null = null;
  const ecrit = await modifierLeSac(supabase, {
    entityId: p.ctx.entityId,
    actorUserId: p.callerId,
    changer: (inv) => {
      const r = lancerUnExemplaire(inv, p.itemId, () => crypto.randomUUID());
      auSol = r?.auSol ?? null;
      return r?.inventaire ?? inv;
    },
  });
  if (!ecrit || "error" in ecrit || auSol === null) {
    console.error("V4-189 : l'arme lancée n'a pas quitté la main", p.ctx.entityId, p.itemId, ecrit && "error" in ecrit ? ecrit.error : "sac introuvable");
    return { fait: `Le sac n'a pas pu changer après le lancer (${label}) : l'arme est à déséquiper à la main.`, inventaireAvant: avant, sceneAvant: scene };
  }
  let point: Point | undefined;
  if (scene.activeCombatId) {
    const lignes = await listCombatParticipants(supabase, scene.activeCombatId);
    const cible = p.targetId?.startsWith("participant:")
      ? lignes.find((l) => `participant:${l.id}` === p.targetId)
      : p.targetId?.startsWith("entity:")
        ? lignes.find((l) => `entity:${l.entity_id}` === p.targetId)
        : undefined;
    point = pos(cible) ?? pos(lignes.find((l) => l.entity_id === p.ctx.entityId));
  }
  await putSceneState(supabase, { campaignId: p.campaignId, state: poserAuSol(scene, p.ctx.entityId, [{ itemId: auSol, label, ...(point ? { point } : {}) }]), updatedBy: p.callerId });
  return { fait: `Lancer : ${label} quitte la main de ${p.ctx.entityName} et reste au sol près de sa cible, jusqu'à « Ramasser ».`, inventaireAvant: avant, sceneAvant: scene };
}

/**
 * V4-189 — à la table, l'arme lancée quitte la main (déséquipée, ou un exemplaire de la pile mis à part) : la table
 * n'a pas de sol sur son plan, la reprendre se fait en la rééquipant dans le sac. Coût : une écriture du sac, après
 * le jet seulement.
 */
export async function lancerALaTable(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; callerId: string; itemId: string; cible: string },
): Promise<string | null> {
  const item = p.ctx.inventoryData?.items.find((i) => i.id === p.itemId);
  if (!item) return null;
  const label = itemLabel(item, p.ctx.ruleNameByKey) || "l'arme";
  let lancee = false;
  const ecrit = await modifierLeSac(supabase, {
    entityId: p.ctx.entityId,
    actorUserId: p.callerId,
    changer: (inv) => {
      const r = lancerUnExemplaire(inv, p.itemId, () => crypto.randomUUID());
      lancee = r !== null;
      return r?.inventaire ?? inv;
    },
  });
  if (!ecrit || "error" in ecrit || !lancee) {
    console.error("V4-189 : l'arme lancée à la table n'a pas quitté la main", p.ctx.entityId, p.itemId, ecrit && "error" in ecrit ? ecrit.error : "sac introuvable");
    return `Le sac n'a pas pu changer après le lancer (${label}) : l'arme est à déséquiper à la main.`;
  }
  return `Lancer : ${label} reste au sol près de ${p.cible} ; une fois ramassée, la rééquiper dans le sac.`;
}
