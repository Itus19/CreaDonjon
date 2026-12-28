import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { PendingRequest } from "@/src/core/schemas/runtimeState";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { tailleDe } from "@/src/core/rules/lutte";
import {
  FICHES_DE_FRAPPE,
  frappesDeLaPhrase,
  frappesMax,
  frappesPermises,
  porteUneTrousseDEmpoisonneur,
  verifierFrappes,
  SNEAK_ATTACK,
  MAIN_DU_MAGE,
  prochesDeLaMainDuMage,
  type FrappeMalicieuse,
  type RefusDeFrappe,
} from "@/src/core/rules/roublard";
import { getCombatParticipantById, listCombatParticipants } from "@/src/server/repos/combats";
import { estObjetDeSort, objetDeSortDe } from "@/src/core/rules/targeting";
import { distance } from "@/src/core/rules/geometry";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { activateFeature } from "@/src/server/services/featureActivation";
import { poserRepli } from "@/src/server/services/turnBudgetWrite";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-125 — Frappe malicieuse en solo (SRD 5.2.1, roublard 5 ; Frappe
 * malicieuse améliorée 11, Coups vicieux 14, Attaque furtive du Voleur 9).
 *
 * La phrase choisit les effets (« je le frappe en traître pour le faire
 * trébucher »), comme la Botte tactique : ils sont vérifiés À LA POSE de
 * l'attaque (fiche, maximum, trousse d'empoisonneur, taille de la cible, dés
 * disponibles), portés par la demande jusqu'aux dégâts, où leurs dés sortent
 * de l'Attaque sournoise ; ils se jouent quand l'Attaque sournoise est jouée.
 */

const RAISON_FR: Record<RefusDeFrappe, string> = {
  not_allowed: "sa fiche ne la permet pas",
  too_many: "une de trop",
  no_poisoner_kit: "il faut une trousse d'empoisonneur",
  target_too_large: "la cible est trop grande",
  not_enough_dice: "pas assez de dés d'Attaque sournoise",
};

/**
 * À la pose : les frappes de la phrase, gardées ou écartées (avec la raison,
 * dite au joueur). Rien n'est lu sans Frappe malicieuse sur la fiche ni sans
 * frappe dans la phrase ; sinon la ligne de la cible et sa fiche allégée.
 */
export async function frappesALaPose(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; text: string; targetId: string | null }
): Promise<{ frappes: FrappeMalicieuse[]; notes: string[] } | null> {
  const regles = p.ctx.sheet.features.map((f) => f.key);
  const choisies = frappesDeLaPhrase(p.text, frappesPermises(regles), frappesMax(regles) + 1);
  if (choisies.length === 0) return null;
  let tailleCible: string | null = null;
  if (p.targetId?.startsWith("participant:")) {
    const ligne = await getCombatParticipantById(supabase, p.targetId.slice("participant:".length));
    const [bloc] = ligne?.entity_id ? await listBlocksByTypeForEntities(supabase, [ligne.entity_id], "statblock") : [];
    const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    tailleCible = tailleDe(fiche?.success ? fiche.data.size : null);
  }
  const verdict = verifierFrappes(choisies, {
    regles,
    niveau: actorNumbersFor(p.ctx, SNEAK_ATTACK)["class.level"] ?? 1,
    trousseDEmpoisonneur: porteUneTrousseDEmpoisonneur((p.ctx.inventoryData?.items ?? []) as { ref?: { kind?: string; key?: string }; name?: string; label?: string }[]),
    tailleCible,
  });
  const notes = [
    ...(verdict.gardees.length > 0 ? [`Frappe malicieuse : ${verdict.gardees.map((f) => FICHES_DE_FRAPPE[f].nom).join(", ")}, si l'Attaque sournoise est jouée`] : []),
    ...verdict.ecartees.map((e) => `${FICHES_DE_FRAPPE[e.frappe].nom} écarté : ${RAISON_FR[e.raison]}`),
  ];
  return { frappes: verdict.gardees, notes };
}

/**
 * V4-197 (Omniprésence) — la seconde cible du Croc-en-jambe en solo : l'ennemi debout le plus proche de la main du mage
 * du roublard, à 1,50 m d'elle sur le plan. Sans main du mage au combat, aucune ; une main sans place sur le plan (le
 * solo sans plan) laisse le premier autre ennemi debout, comme la table laisse le MJ trancher. Coût : les lignes du
 * combat (une lecture), seulement avec l'aptitude.
 */
async function secondeCibleSolo(supabase: TypedClient, p: { ctx: CharacterActionContext; combatId: string; cibleId: string }): Promise<{ id: string; label: string } | null> {
  const lignes = await listCombatParticipants(supabase, p.combatId);
  const soi = lignes.find((l) => l.entity_id === p.ctx.entityId);
  const main = soi ? objetDeSortDe(lignes, soi.id, MAIN_DU_MAGE) : null;
  if (!soi || !main) return null;
  const ennemis = lignes.filter((l) => l.id !== p.cibleId && l.id !== soi.id && l.is_ally !== soi.is_ally && !estObjetDeSort(l) && (l.hp_current ?? 1) > 0);
  const place = main.pos_x !== null && main.pos_y !== null ? { x: Number(main.pos_x), y: Number(main.pos_y) } : null;
  const loin = (l: (typeof ennemis)[number]) => (place && l.pos_x !== null && l.pos_y !== null ? distance({ x: Number(l.pos_x), y: Number(l.pos_y) }, place) : Number.POSITIVE_INFINITY);
  const proches = prochesDeLaMainDuMage(ennemis, main).sort((a, b) => loin(a) - loin(b));
  return proches[0] ? { id: proches[0].id, label: proches[0].label } : null;
}

/**
 * Aux dégâts, une fois l'Attaque sournoise jouée : chaque frappe est jouée
 * comme la variante de l'activation Frappe malicieuse (sauvegarde de la cible
 * lancée par le serveur, état, effet qui dure), sans coût d'action ; le Repli
 * pose en plus « pas d'attaque d'opportunité ce tour-ci ». Coût : une
 * activation par frappe (la fiche, le combat, les lignes, les écritures).
 */
export async function jouerFrappes(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; pending: PendingRequest; campaignId: string; callerId: string; locale: Locale }
): Promise<string[]> {
  const frappes = p.pending.cunning_strikes ?? [];
  if (frappes.length === 0) return [];
  const cible = p.pending.target_id?.startsWith("participant:") ? p.pending.target_id.slice("participant:".length) : null;
  // Une cible tombée à 0 PV par le coup : plus rien à lui imposer.
  const ligne = cible ? await getCombatParticipantById(supabase, cible) : null;
  if (ligne && (ligne.hp_current ?? 1) <= 0) return [];
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const faits: string[] = [];
  for (const f of frappes) {
    const fiche = FICHES_DE_FRAPPE[f];
    // Attaque furtive (Voleur 9) : rester Caché, rien à jouer de plus que ne pas révéler (la résolution le lit).
    if (f === "stealth-attack") {
      faits.push(`Attaque furtive : ${p.pending.actor_name} reste caché.`);
      continue;
    }
    const surCible = fiche.sauvegarde !== null;
    if (surCible && !cible) {
      faits.push(`${fiche.nom} : la cible n'est pas une ligne du combat, à jouer à la main.`);
      continue;
    }
    const r = await activateFeature(supabase, {
      entityId: p.ctx.entityId,
      campaignId: p.campaignId,
      ruleKey: "rogue-cunning-strike",
      activationId: "cunning-strike",
      variantId: f,
      targetParticipantIds: surCible && cible ? [cible] : [],
      callerId: p.callerId,
      callerIsGm,
      locale: p.locale,
      skipBudget: true,
    });
    if (!r.ok) {
      faits.push(`${fiche.nom} non jouée (${r.reason}).`);
      continue;
    }
    faits.push(`${fiche.nom} : ${r.changes.length > 0 ? r.changes.join(" ") : "jouée"}`);
    // V4-197 (Omniprésence) : en solo, le Croc-en-jambe vise d'office aussi l'ennemi le plus proche de la main du mage
    // du roublard, à 1,50 m d'elle (le plan le dit) ; sans main posée ni place, pas de seconde cible.
    if (f === "trip" && p.ctx.sheet.tripSecondTarget && ligne) {
      const seconde = await secondeCibleSolo(supabase, { ctx: p.ctx, combatId: ligne.combat_id, cibleId: ligne.id });
      if (seconde) {
        const r2 = await activateFeature(supabase, {
          entityId: p.ctx.entityId,
          campaignId: p.campaignId,
          ruleKey: "rogue-cunning-strike",
          activationId: "cunning-strike",
          variantId: "trip",
          targetParticipantIds: [seconde.id],
          callerId: p.callerId,
          callerIsGm,
          locale: p.locale,
          skipBudget: true,
        });
        faits.push(r2.ok ? `Omniprésence, ${fiche.nom} sur ${seconde.label} : ${r2.changes.length > 0 ? r2.changes.join(" ") : "jouée"}` : `Omniprésence non jouée (${r2.reason}).`);
      }
    }
    if (f === "withdraw") await poserRepli(supabase, { campaignId: p.campaignId, actor: { entityId: p.ctx.entityId }, callerIsGm });
  }
  return faits;
}
