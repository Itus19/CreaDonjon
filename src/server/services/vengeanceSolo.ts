import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { isDying } from "@/src/core/rules/deathSaves";
import { distance } from "@/src/core/rules/geometry";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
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
  const commun = { entityId: p.entityId, campaignId: p.campaignId, variantId: null, callerId: p.callerId, callerIsGm: true, locale: p.locale, skipBudget: true } as const;
  const releve = await activateFeature(supabase, { ...commun, ruleKey: f.key, activationId: a.id, targetParticipantIds: [] });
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
  const frappe = await activateFeature(supabase, { ...commun, ruleKey: f.key, activationId: eclat.id, targetParticipantIds: ennemis.map((l) => l.id), ...(ici ? { area: { point: ici } } : {}) });
  faits.push(frappe.ok ? `${eclat.label.fr ?? eclat.id} : ${frappe.changes.join(" ")}`.trim() : `${eclat.label.fr ?? eclat.id} : sans effet (${frappe.reason}).`);
  return faits;
}
