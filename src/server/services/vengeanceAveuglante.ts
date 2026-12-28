import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { isDying } from "@/src/core/rules/deathSaves";
import { distance } from "@/src/core/rules/geometry";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { poserOffreDeReaction, regleDeVengeance } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { activateFeature } from "@/src/server/services/featureActivation";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

const posDe = (l: CombatParticipantRow) => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);

/**
 * V4-197 (Vengeance aveuglante) — le personnage solo à terre, sur le point de faire son jet contre la mort : une activation
 * de sa fiche qui répond à cet instant (`event: "death_save"`, `subject: "self"`) se joue d'office, sa ressource encore là
 * (en solo, toujours à son avantage). Il se relève (le soin de l'activation), sa ligne de combat suit ; puis l'activation qui
 * la suit (`after_rule` `<règle>#<activation>`) frappe les adversaires debout dans sa zone, posée sur lui. Le jet n'a pas
 * lieu : son tour se joue ensuite comme d'habitude, ces phrases en tête.
 *
 * Rend les phrases du journal, `null` quand rien n'a joué (pas mourant, pas d'activation, ressource dépensée).
 * Coût (docs/QUOTAS.md) : une lecture de l'état de jeu par tour en partie ; la fiche, la scène et le combat seulement à terre.
 */
export async function vengeanceAvantLeJetSolo(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; callerId: string; locale: Locale }
): Promise<string[] | null> {
  const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  if (!isDying({ hp: etat.hp, deathSaves: etat.death_saves })) return null;
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) return null;
  const trouvee = ctx.sheet.features
    .flatMap((f) => (f.activation?.activations ?? []).map((a) => ({ f, a })))
    .find(({ a }) => a.trigger?.on === "event" && a.trigger.event === "death_save" && a.trigger.subject === "self");
  if (!trouvee) return null;
  const { f, a } = trouvee;
  const commun = { entityId: p.entityId, campaignId: p.campaignId, variantId: null, callerId: p.callerId, callerIsGm: true, locale: p.locale } as const;
  const releve = await activateFeature(supabase, { ...commun, ruleKey: f.key, activationId: a.id, targetParticipantIds: [] }); // sans `skipBudget` : son usage se date, l'éclat le suit (`after_rule`).
  if (!releve.ok) return null;
  const faits = [`${a.label.fr ?? a.id} : ${releve.changes.join(" ")}`.trim()];

  const scene = await getSceneState(supabase, p.campaignId);
  const lignes = scene?.activeCombatId ? await listCombatParticipants(supabase, scene.activeCombatId) : [];
  const moi = lignes.find((l) => l.entity_id === p.entityId);
  if (moi) {
    const apres = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
    await updateCombatParticipant(supabase, moi.id, { hpCurrent: apres.hp.current });
  }
  const eclat = (f.activation?.activations ?? []).find((x) => x.after_rule?.includes(`${f.key}#${a.id}`));
  if (!eclat || !moi) return faits;
  const ici = posDe(moi);
  const rayon = eclat.targets.area?.size ?? 0;
  // Les adversaires debout dans la zone ; sans plan, tous (comme une zone que personne n'a posée : le MJ tranche).
  const ennemis = lignes.filter((l) => l.id !== moi.id && l.is_ally !== moi.is_ally && !estObjetDeSort(l) && (l.hp_current ?? 1) > 0 && (() => {
    const la = posDe(l);
    return !ici || !la || distance(ici, la) <= rayon + 0.01;
  })());
  if (ennemis.length === 0) return faits;
  const frappe = await activateFeature(supabase, { ...commun, ruleKey: f.key, activationId: eclat.id, skipBudget: true, targetParticipantIds: ennemis.map((l) => l.id), ...(ici ? { area: { point: ici } } : {}) });
  faits.push(frappe.ok ? `${eclat.label.fr ?? eclat.id} : ${frappe.changes.join(" ")}`.trim() : `${eclat.label.fr ?? eclat.id} : sans effet (${frappe.reason}).`);
  return faits;
}

/** L'activation de la fiche qui répond au jet contre la mort : de soi (`self`), ou d'un allié à portée (`ally`). */
function activationDuJet(ctx: NonNullable<Awaited<ReturnType<typeof resolveCharacterActionContext>>>, sujet: "self" | "ally", regle?: string) {
  return ctx.sheet.features
    .filter((f) => regle === undefined || f.key === regle)
    .flatMap((f) => (f.activation?.activations ?? []).map((a) => ({ f, a })))
    .find(({ a }) => a.trigger?.on === "event" && a.trigger.event === "death_save" && a.trigger.subject === sujet);
}

/**
 * V4-197 (Vengeance aveuglante) — à la table, un personnage à 0 PV, mourant, commence son tour (son jet contre la mort
 * l'attend) : chaque personnage qui peut le relever reçoit l'offre sous SA ligne (`reaction:venger--<règle>:<mourant>`),
 * le mourant lui-même par l'activation `self`, un autre par l'activation `ally` à portée (sans plan : permise), la
 * ressource encore là. Rien n'est dépensé avant la réponse ; l'offre tombe au tour suivant comme les autres.
 *
 * Coût (QUOTAS) : l'état de jeu du personnage qui entre, s'il est à 0 PV ; puis la fiche et l'état de chaque autre
 * personnage du combat ; une écriture par offre posée.
 */
export async function offrirLesVengeancesAuDebutDuTour(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; lignes: readonly CombatParticipantRow[]; entrant: CombatParticipantRow; pcEntityIds: ReadonlySet<string>; locale: Locale }
): Promise<string[]> {
  if (p.combat.status !== "running" || !p.entrant.entity_id || !p.pcEntityIds.has(p.entrant.entity_id) || (p.entrant.hp_current ?? 1) > 0) return [];
  const etat = await getEntityRuntimeState(supabase, p.entrant.entity_id, p.campaignId);
  if (!isDying({ hp: etat.hp, deathSaves: etat.death_saves })) return [];
  const la = posDe(p.entrant);
  const stamp = turnStamp(p.combat.round, p.combat.turn_index);
  const faits: string[] = [];
  for (const l of p.lignes) {
    if (!l.entity_id || !p.pcEntityIds.has(l.entity_id)) continue;
    const soi = l.id === p.entrant.id;
    if (!soi && (l.hp_current ?? 0) <= 0) continue;
    const ctx = await resolveCharacterActionContext(supabase, l.entity_id, p.campaignId, p.locale);
    const trouvee = ctx ? activationDuJet(ctx, soi ? "self" : "ally") : undefined;
    if (!ctx || !trouvee) continue;
    const { f, a } = trouvee;
    const portee = a.trigger?.on === "event" ? a.trigger.range?.value : undefined;
    const ici = posDe(l);
    if (!soi && portee !== undefined && ici && la && distance(ici, la) > portee + 0.01) continue;
    const cout = a.cost.resources[0];
    if (cout) {
      const sien = soi ? etat : await getEntityRuntimeState(supabase, l.entity_id, p.campaignId);
      const max = ctx.sheet.resources.find((r) => r.key === cout.key)?.max ?? 0;
      if ((sien.resources[cout.key] ?? 0) >= max) continue;
    }
    const usage = poserOffreDeReaction(turnUsageOf(l.turn_usage), { regle: regleDeVengeance(f.key), sourceId: p.entrant.id }, stamp);
    await updateCombatParticipant(supabase, l.id, { turnUsage: usage as unknown as Json });
    faits.push(soi ? `${l.label} peut se relever avant son jet contre la mort (${a.label.fr ?? a.id}).` : `${l.label} peut relever ${p.entrant.label} avant son jet contre la mort (${a.label.fr ?? a.id}).`);
  }
  return faits;
}

/**
 * La réponse « Relever » à la table : l'offre est déjà prise par l'appelant. Le mourant (encore à 0 PV) est relevé par
 * l'activation de qui répond, visant sa ligne (le soin de la moitié du maximum écrit la ligne et l'état de jeu) ; puis
 * l'éclat (`after_rule`) frappe les adversaires debout autour de lui, la zone posée sur sa place. Sans plan, tous les
 * adversaires debout (le MJ tranche). Coût : la fiche de qui répond, deux activations.
 */
export async function vengerALaTable(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; reacteur: CombatParticipantRow; source: CombatParticipantRow; regle: string; pcEntityIds: ReadonlySet<string>; callerId: string; callerIsGm: boolean; locale: Locale }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: "not_found" | "plus_en_attente" }> {
  if (!p.reacteur.entity_id) return { ok: false, reason: "not_found" };
  if ((p.source.hp_current ?? 1) > 0) return { ok: false, reason: "plus_en_attente" };
  const ctx = await resolveCharacterActionContext(supabase, p.reacteur.entity_id, p.campaignId, p.locale);
  // Relever sa propre ligne passe par l'activation qui vise une créature quand la fiche l'a (la ligne s'écrit avec l'état).
  const trouvee = ctx ? (activationDuJet(ctx, "ally", p.regle) ?? activationDuJet(ctx, "self", p.regle)) : undefined;
  if (!trouvee) return { ok: false, reason: "plus_en_attente" };
  const { f, a } = trouvee;
  const commun = { entityId: p.reacteur.entity_id, campaignId: p.campaignId, variantId: null, callerId: p.callerId, callerIsGm: p.callerIsGm, locale: p.locale } as const;
  const releve = await activateFeature(supabase, { ...commun, ruleKey: f.key, activationId: a.id, targetParticipantIds: a.targets.kind === "self" ? [] : [p.source.id] });
  if (!releve.ok) return { ok: false, reason: "plus_en_attente" };
  const faits = [`${a.label.fr ?? a.id} : ${releve.changes.join(" ")}`.trim()];
  const eclat = (f.activation?.activations ?? []).find((x) => x.after_rule?.some((r) => r.startsWith(`${f.key}#`)));
  if (!eclat) return { ok: true, faits };
  const camp = (l: CombatParticipantRow) => (l.entity_id !== null && p.pcEntityIds.has(l.entity_id)) || l.is_ally === true;
  const centre = posDe(p.source);
  const rayon = eclat.targets.area?.size ?? 0;
  const ennemis = p.lignes.filter((l) => !camp(l) && !estObjetDeSort(l) && (l.hp_current ?? 1) > 0 && (() => {
    const la = posDe(l);
    return !centre || !la || distance(centre, la) <= rayon + 0.01;
  })());
  if (ennemis.length === 0) return { ok: true, faits };
  const frappe = await activateFeature(supabase, { ...commun, ruleKey: f.key, activationId: eclat.id, skipBudget: true, targetParticipantIds: ennemis.map((l) => l.id), ...(centre ? { area: { point: centre } } : {}) });
  faits.push(frappe.ok ? `${eclat.label.fr ?? eclat.id} : ${frappe.changes.join(" ")}`.trim() : `${eclat.label.fr ?? eclat.id} : sans effet (${frappe.reason}).`);
  return { ok: true, faits };
}
