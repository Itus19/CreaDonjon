import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { SceneState } from "@/src/core/rules/scene";
import { tenuEnMain } from "@/src/core/rules/composantes";
import { attackVerdict } from "@/src/core/rules/targeting";
import { unarmedStrike } from "@/src/core/rules/unarmedStrike";
import { getCampaignById, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { resolveCharacterActionContext, rollWeaponAttack, rollWeaponDamage } from "@/src/server/services/characterActions";
import { depenserReaction } from "@/src/server/services/opportunite";
import { serverRng } from "@/src/server/services/rng";
import { jouerTourDesPnj } from "@/src/server/services/soloNpcTurns";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";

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
  params: { campaignId: string; callerId: string; pnjParticipantId: string; frapper: boolean; locale: Locale }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusOpportunite }> {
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

  const faits = params.frapper ? await frapperAuPassage(supabase, { ...params, combat, pj: { ...pj, entity_id: pj.entity_id }, pnj, lignes, scene }) : [`${pj.label} laisse partir ${pnj.label}.`];
  const suite = await jouerTourDesPnj(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    pcEntityId: pj.entity_id,
    locale: params.locale,
    reprise: { pnjParticipantId: pnj.id, touche: false, bonusCaPj: 0, opportunite: { frappe: params.frapper, faits } },
  });
  return { ok: true, faits: suite };
}

async function frapperAuPassage(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; locale: Locale; combat: CombatRow; pj: CombatParticipantRow & { entity_id: string }; pnj: CombatParticipantRow; lignes: CombatParticipantRow[]; scene: SceneState }
): Promise<string[]> {
  await depenserReaction(supabase, p.pj, p.combat, p.callerId);
  const coup = await jetAuPassageDuPj(supabase, { campaignId: p.campaignId, locale: p.locale, entityId: p.pj.entity_id, label: p.pj.label, cible: { label: p.pnj.label, ac: p.pnj.ac } });
  const faits = [coup.phrase];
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
  return faits;
}

/**
 * V4-65 — les dés de l'attaque d'opportunité d'un personnage (solo et table) : l'arme de corps à corps qu'il tient,
 * sinon une autre arme de corps à corps équipée, sinon les mains nues ; puis ses dégâts s'il touche (règle 8).
 * Ne dépense rien et n'applique rien : l'appelant date la réaction et passe les dégâts au cœur commun.
 */
export async function jetAuPassageDuPj(
  supabase: TypedClient,
  p: { campaignId: string; locale: Locale; entityId: string; label: string; cible: { label: string; ac: number | null } }
): Promise<{ phrase: string; degats: number }> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) throw new Error(`Fiche introuvable pour l'attaque d'opportunité : ${p.entityId}`);
  const items = ctx.inventoryData?.items ?? [];
  const auContact = (i: (typeof items)[number]) => {
    const ref = "ref" in i ? i.ref : null;
    const arme = ref?.kind === "rule" ? ctx.weaponByKey[ref.key] : null;
    return arme !== null && arme !== undefined && !arme.isRanged;
  };
  const arme = items.find((i) => auContact(i) && tenuEnMain(i)) ?? items.find((i) => auContact(i) && i.equipped === true);

  const ca = p.cible.ac;
  let total: number;
  let naturel: number;
  let critique = false;
  let echec = false;
  let nom: string;
  let degats = 0;
  if (arme) {
    const jet = await rollWeaponAttack(supabase, { entityId: p.entityId, campaignId: p.campaignId, itemId: arme.id, advantage: "normal", locale: p.locale });
    if ("error" in jet || !jet.attack) throw new Error(`Attaque d'opportunité impossible : ${"error" in jet ? jet.error : "pas d'arme"}`);
    ({ total } = jet.attack);
    naturel = jet.attack.trace[0]?.value ?? total;
    critique = jet.attack.isCritical;
    echec = jet.attack.isCriticalFail;
    nom = jet.weaponLabel;
    if (attackVerdict(jet.attack, ca) !== "miss") {
      const d = await rollWeaponDamage(supabase, { entityId: p.entityId, campaignId: p.campaignId, itemId: arme.id, critical: critique, versatile: false, locale: p.locale });
      if ("error" in d) throw new Error(`Dégâts de l'attaque d'opportunité impossibles : ${d.error}`);
      degats = d.damage?.total ?? 0;
    }
  } else {
    const mains = unarmedStrike({ strMod: ctx.sheet.abilities.str.mod, proficiencyBonus: ctx.sheet.proficiencyBonus });
    naturel = serverRng.nextInt(20) + 1;
    total = naturel + mains.attackModifier;
    critique = naturel === 20;
    echec = naturel === 1;
    nom = "les mains nues";
    if (attackVerdict({ total, isCritical: critique, isCriticalFail: echec }, ca) !== "miss") degats = mains.damage;
  }
  const verdict = attackVerdict({ total, isCritical: critique, isCriticalFail: echec }, ca);
  const lu = verdict === null ? "" : ` contre CA ${ca} — ${verdict === "hit" ? "touché" : "raté"}`;
  const touche = verdict !== "miss" && degats > 0;
  return {
    phrase:
      `${p.label} frappe ${p.cible.label} au passage (attaque d'opportunité) avec ${nom} : ${total} (dé : ${naturel})${lu}${critique ? " — critique" : echec ? " — échec critique" : ""}.` +
      (touche ? ` Dégâts : ${degats}.` : ""),
    degats: touche ? degats : 0,
  };
}
