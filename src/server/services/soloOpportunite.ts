import "server-only";
import { placesDuDemiDeplacement, suiteDeLOpportunite } from "@/src/core/rules/vengeurImplacable";
import type { Point } from "@/src/core/rules/geometry";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { SceneState } from "@/src/core/rules/scene";
import { getCampaignById, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { planDeLaPiece } from "@/src/server/services/scenePlan";
import { solDifficileDuLieu, terrainDuPjEnCombat } from "@/src/server/services/deplacementSolo";
import { tailleDe, TAILLE_PJ_PAR_DEFAUT } from "@/src/core/rules/tailles";
import { depenserReaction } from "@/src/server/services/opportunite";
import { jouerTourDesPnj } from "@/src/server/services/soloNpcTurns";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";

type TypedClient = SupabaseClient<Database>;

export type RefusOpportunite = "not_found" | "forbidden" | "plus_en_attente";

/**
 * V4-65 (esquisse B, choix de l'auteur) — la réponse du personnage à
 * l'attaque d'opportunité que la carte du fil lui offre : un PNJ fuit son
 * allonge, le tour des PNJ attend. « Frapper au passage » : le serveur lance
 * l'attaque avec l'arme de corps à corps qu'il tient (sinon une autre arme de
 * corps à corps équipée, sinon les mains nues), et ses dégâts (règle 8) ; la
 * réaction du personnage est datée sur sa ligne. « Le laisser partir » : rien.
 * Puis le tour des PNJ reprend (`jouerTourDesPnj`, `reprise.opportunite`).
 *
 * Seule la joueuse de la partie solo répond (le MJ de sa campagne).
 *
 * Coût : la partie, la scène, puis à la frappe la fiche du personnage, le jet
 * et ses dégâts (deux jets enregistrés), une écriture de sa ligne, les
 * écritures des PV ; ensuite ce que coûte la reprise du tour des PNJ.
 */
export async function repondreOpportunite(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    pnjParticipantId: string;
    frapper: boolean;
    locale: Locale;
    /** V4-197 (Vengeur implacable, esquisse A) : la place choisie pour le demi-déplacement, après un coup qui a arrêté le PNJ. */
    place?: string;
  }
): Promise<{ ok: true; faits: string[]; places?: PlaceOfferte[] } | { ok: false; reason: RefusOpportunite }> {
  const campagne = await getCampaignById(supabase, params.campaignId);
  if (!campagne) return { ok: false, reason: "not_found" };
  if (campagne.mode !== "solo" || campagne.gm_user_id !== params.callerId) return { ok: false, reason: "forbidden" };
  const scene = await getSceneState(supabase, params.campaignId);
  const pause = scene?.npcEnPause;
  if (!scene?.activeCombatId || !pause?.opportunite || pause.pnjParticipantId !== params.pnjParticipantId) return { ok: false, reason: "plus_en_attente" };
  const [combat, lignes, persos] = await Promise.all([getCombatById(supabase, pause.combatId), listCombatParticipants(supabase, pause.combatId), listCampaignCharacters(supabase, params.campaignId)]);
  const pcs = new Set(persos.filter((c) => c.is_pc).map((c) => c.entity_id));
  const pj = lignes.find((l) => l.entity_id !== null && pcs.has(l.entity_id));
  const pnj = lignes.find((l) => l.id === params.pnjParticipantId);
  if (!combat || !pj?.entity_id || !pnj) return { ok: false, reason: "plus_en_attente" };

  // V4-197 (Vengeur implacable, esquisse A) : le coup a déjà été joué ; la carte attend la place du demi-déplacement.
  const enCours = pause.demiDeplacement;
  let faits: string[];
  let frappe = params.frapper;
  if (enCours) {
    // La carte relue (« Frapper » encore) rend les places gardées, sans relancer de dé.
    if (params.place === undefined && params.frapper) return { ok: true, faits: enCours.faits, places: enCours.places };
    const choisie = enCours.places.find((pl) => pl.cle === (params.place ?? "rester"));
    if (!choisie) return { ok: false, reason: "plus_en_attente" };
    faits = [...enCours.faits];
    if (choisie.metres > 0) {
      await updateCombatParticipant(supabase, pj.id, { position: { x: choisie.x, y: choisie.y } });
      faits.push(`${pj.label} se déplace de ${String(choisie.metres).replace(".", ",")} m sans provoquer d'attaque d'Opportunité (${choisie.label.toLowerCase()}).`);
    }
    frappe = true;
  } else if (params.frapper) {
    const coup = await frapperAuPassage(supabase, { ...params, combat, pj: { ...pj, entity_id: pj.entity_id }, pnj, lignes, scene });
    faits = coup.faits;
    if (coup.demi > 0) {
      const places = await placesOffertes(supabase, { campaignId: params.campaignId, combatId: combat.id, scene, lignes, pj, pnj, metres: coup.demi, taille: coup.taille });
      if (places.length > 1) {
        await putSceneState(supabase, { campaignId: params.campaignId, state: { ...scene, npcEnPause: { ...pause, demiDeplacement: { faits, places } } }, updatedBy: params.callerId });
        return { ok: true, faits, places };
      }
    }
  } else faits = [`${pj.label} laisse partir ${pnj.label}.`];
  const suite = await jouerTourDesPnj(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    pcEntityId: pj.entity_id,
    locale: params.locale,
    reprise: { pnjParticipantId: pnj.id, touche: false, bonusCaPj: 0, opportunite: { frappe, faits } },
  });
  return { ok: true, faits: suite };
}

async function frapperAuPassage(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; locale: Locale; combat: CombatRow; pj: CombatParticipantRow & { entity_id: string }; pnj: CombatParticipantRow; lignes: CombatParticipantRow[]; scene: SceneState }
): Promise<{ faits: string[]; demi: number; taille: string | null }> {
  await depenserReaction(supabase, p.pj, p.combat, p.callerId);
  const coup = await jetAuPassageDuPj(supabase, { campaignId: p.campaignId, locale: p.locale, entityId: p.pj.entity_id, label: p.pj.label, cible: { label: p.pnj.label, ac: p.pnj.ac } });
  const faits = [coup.phrase];
  // V4-197 (Vengeur implacable) : le PNJ touché s'arrête là (marque Vitesse 0, lue par son déplacement), au contact du PJ.
  // Le demi-déplacement ne se dit que sur le plan, où la carte propose ses places (esquisse A).
  const demi = coup.surLaTouche?.moveHalf && p.pj.pos_x !== null && p.pj.pos_y !== null ? Math.floor((coup.surLaTouche.vitesseMetres / 2) * 10) / 10 : 0;
  const surLaTouche = coup.surLaTouche ? { ...coup.surLaTouche, moveHalf: demi > 0 } : undefined;
  const suite = suiteDeLOpportunite({ surLaTouche, assaillant: p.pj.label, cible: p.pnj.label });
  if (suite.phrase) faits.push(suite.phrase);
  if (suite.marque) {
    const etats = [...new Set([...(Array.isArray(p.pnj.conditions) ? p.pnj.conditions.filter((c): c is string => typeof c === "string") : []), suite.marque])];
    await updateCombatParticipant(supabase, p.pnj.id, { conditions: etats });
  }
  if (coup.degats > 0) {
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: p.campaignId,
      callerId: p.callerId,
      actor: null,
      scene: p.scene,
      spend: null,
      effects: [{ action: "deal_damage", who: `participant:${p.pnj.id}`, amount: coup.degats }],
      note: "Attaque d'opportunité",
      fromEventId: null,
      combatId: p.combat.id,
      participants: p.lignes,
    });
    faits.push(...changes);
  }
  return { faits, demi, taille: coup.surLaTouche?.taille ?? null };
}

export type PlaceOfferte = { cle: string; label: string; x: number; y: number; metres: number };

/**
 * V4-197 (Vengeur implacable, esquisse A) — les places du demi-déplacement, sur le plan de la pièce : rester,
 * s'écarter, rejoindre un allié, aller vers un autre ennemi. Rien sans plan ni positions. Coût : le plan de la pièce
 * (une lecture de blocs), la partie et le sol du lieu, puis le terrain du pas (fiches des autres lignes, effets du combat).
 */
async function placesOffertes(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; scene: SceneState; lignes: CombatParticipantRow[]; pj: CombatParticipantRow; pnj: CombatParticipantRow; metres: number; taille: string | null },
): Promise<PlaceOfferte[]> {
  const at: Record<string, Point> = {};
  for (const l of p.lignes) if (l.pos_x !== null && l.pos_y !== null) at[l.id] = { x: Number(l.pos_x), y: Number(l.pos_y) };
  if (!at[p.pj.id]) return [];
  const lu = await planDeLaPiece(supabase, p.scene);
  if (!lu?.plan) return [];
  // Le terrain de son pas, comme un pas du tour : le sol du lieu, les zones, l'espace des autres (barré ou difficile).
  const partie = await getCampaignById(supabase, p.campaignId);
  const lieuDifficile = partie ? await solDifficileDuLieu(supabase, { scene: p.scene, exposure: lu.exposure, worldId: partie.world_id, campaignId: p.campaignId }) : false;
  const terrain = await terrainDuPjEnCombat(supabase, {
    campaignId: p.campaignId,
    combatId: p.combatId,
    rows: p.lignes,
    pj: p.pj,
    at,
    taille: tailleDe(p.taille) ?? TAILLE_PJ_PAR_DEFAUT,
    allure: { mode: "marche", aTerre: false, traine: false, vitesses: {} },
    lieuDifficile,
  });
  const debout = p.lignes.filter((l) => l.id !== p.pj.id && !l.hidden_from_players && (l.hp_current === null || l.hp_current > 0));
  return placesDuDemiDeplacement({
    plan: lu.plan,
    at,
    pjId: p.pj.id,
    metres: p.metres,
    arrete: p.pnj.id,
    ennemis: debout.filter((l) => l.is_ally !== p.pj.is_ally).map((l) => ({ id: l.id, label: l.label })),
    allies: debout.filter((l) => l.is_ally === p.pj.is_ally).map((l) => ({ id: l.id, label: l.label })),
    terrain,
  }).map((pl) => ({ cle: pl.cle, label: pl.label, x: pl.point.x, y: pl.point.y, metres: pl.metres }));
}
