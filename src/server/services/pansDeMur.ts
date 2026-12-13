import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { frapperUnPan, nombreDePans, panDeboutLePlusProche, type ZonePosee } from "@/src/core/rules/zones";
import type { Point } from "@/src/core/rules/geometry";
import { deleteFeatureEffect } from "@/src/server/repos/activeEffects";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { endFormsAndSummons } from "@/src/server/services/combatForms";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { ancreDeLaZone, lireLesZones } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-179 (esquisse A de l'auteur) — un pan de mur visé comme une créature :
 * l'objet du sort du mur est la cible, `rang` le pan le long du tracé. Un mur
 * sans pans ne se vise que pour le faire tomber (`destroyed_by` : la
 * Désintégration contre un Mur de force), au rang 0.
 */
export interface PanVise {
  effet: ActiveDurableEffect;
  zone: ZonePosee;
  objet: CombatParticipantRow;
  rang: number;
  /** La CA du pan ; `null` pour un mur sans pans (seul un sort qui le fait tomber le vise). */
  ac: number | null;
  hp: number;
  restants: number;
  label: string;
}

const etatsDe = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

/**
 * Le pan visé, ou `null` si l'objet n'est pas un mur qu'on brise, si le rang
 * n'existe pas, ou si le pan est déjà une brèche. Coût (QUOTAS) : les effets
 * du combat (une lecture), seulement quand un pan est visé.
 */
export async function lirePanVise(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combatId: string;
    lignes: readonly CombatParticipantRow[];
    pcEntityIds: ReadonlySet<string>;
    callerIsGm: boolean;
    objet: CombatParticipantRow;
    /** Le rang visé ; ou, en solo, le pan debout le plus proche de ce point (le personnage qui frappe). */
    rang: number | { depuis: Point };
  },
): Promise<PanVise | null> {
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combatId, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  const effet = scene.effets.find((e) => e.zone?.wall && ancreDeLaZone({ ...e, zone: e.zone }, p.lignes, p.pcEntityIds) === p.objet.id);
  const zone = effet ? scene.zones.find((z) => z.instanceId === effet.instanceId) : undefined;
  if (!effet || !zone || !zone.zone.wall) return null;
  const pans = zone.zone.wall.panels;
  const rang = typeof p.rang === "number" ? p.rang : pans ? panDeboutLePlusProche(zone, p.rang.depuis) : 0;
  if (rang === null) return null;
  if (!pans) {
    if (!zone.zone.wall.destroyed_by || rang !== 0) return null;
    return { effet, zone, objet: p.objet, rang: 0, ac: null, hp: 0, restants: 0, label: effet.label };
  }
  if (rang >= nombreDePans(zone) || (zone.breches ?? []).includes(rang)) return null;
  const subis = frapperUnPan(zone.zone, etatsDe(p.objet), rang, { degats: [] });
  return { effet, zone, objet: p.objet, rang, ac: pans.ac, hp: pans.hp, restants: subis.restants, label: `${effet.label}, pan ${rang + 1}` };
}

/** Le sort fait-il tomber ce mur (le mur entier), ou ouvre-t-il ce pan d'un coup ? */
export function effetDuSortSurLeMur(pan: PanVise, spellKey: string): "tombe" | "ouvre" | null {
  const mur = pan.zone.zone.wall;
  if (mur?.destroyed_by?.includes(spellKey)) return "tombe";
  if (mur?.panels?.broken_by?.includes(spellKey)) return "ouvre";
  return null;
}

/**
 * Frapper le pan : les dégâts (immunités, vulnérabilités du mur) s'écrivent
 * en marque sur son objet de sort (le MJ directement, une joueuse par un
 * changement signé). Rend le fait à dire.
 */
export async function frapperLePanVise(
  supabase: TypedClient,
  p: { campaignId: string; pan: PanVise; coup: { degats: { type?: string; montant: number }[] } | { ouvrir: true }; callerIsGm: boolean },
): Promise<string> {
  const r = frapperUnPan(p.pan.zone.zone, etatsDe(p.pan.objet), p.pan.rang, p.coup);
  if (p.callerIsGm) await updateCombatParticipant(supabase, p.pan.objet.id, { conditions: r.conditions as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "participant", id: p.pan.objet.id, conditions: r.conditions }] });
  if (r.cede) return `${p.pan.label} cède (${r.subis} dégâts) : une brèche s'ouvre, le passage et la vue y passent.`;
  return `${p.pan.label} : ${r.subis} dégâts, il lui reste ${r.restants} PV sur ${p.pan.hp}.`;
}

/** Le mur entier tombe (Désintégration contre un Mur de force) : son effet finit et son objet de sort quitte le plan. */
export async function faireTomberLeMur(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; pan: PanVise; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean },
): Promise<string> {
  const e = p.pan.effet;
  if (p.callerIsGm) await deleteFeatureEffect(supabase, e.instanceId);
  else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "effect_remove", id: e.instanceId }] });
  const porteur = p.lignes.find((l) => porteurDeLaLigne(l, p.pcEntityIds) === e.bearer || `participant:${l.id}` === e.bearer);
  if (porteur && e.ruleKey) await endFormsAndSummons(supabase, { campaignId: p.campaignId, combatId: p.combatId, bearerParticipantId: porteur.id, sourceRuleKey: e.ruleKey, callerIsGm: p.callerIsGm });
  return `${e.label} tombe d'un coup.`;
}

export type FaireTomberRefus = "not_found" | "not_running" | "not_gm" | "no_panel";

/**
 * V4-181 — l'effondrement d'un pan (Mur de pierre : « ce qui peut en outre
 * provoquer l'effondrement de pans contigus, à l'appréciation du MJ ») : la
 * personne qui mène fait tomber un pan debout, sans jet. Réservé au MJ.
 * Coût (QUOTAS) : au geste seulement ; le combat, ses lignes, les personnages,
 * les effets (quatre lectures), une écriture et une ligne de journal.
 */
export async function faireTomberUnPan(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; userId: string; objetId: string; rang: number },
): Promise<{ ok: true; phrase: string } | { ok: false; reason: FaireTomberRefus }> {
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat || combat.campaign_id !== p.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  if ((await checkCombatAccess(supabase, { userId: p.userId, campaignId: p.campaignId, combatId: p.combatId })) !== "ok") return { ok: false, reason: "not_gm" };
  const lignes = await listCombatParticipants(supabase, combat.id);
  const objet = lignes.find((l) => l.id === p.objetId);
  if (!objet) return { ok: false, reason: "not_found" };
  const pcIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const pan = await lirePanVise(supabase, { campaignId: p.campaignId, combatId: combat.id, lignes, pcEntityIds: pcIds, callerIsGm: true, objet, rang: p.rang });
  if (!pan || pan.ac === null) return { ok: false, reason: "no_panel" };
  await frapperLePanVise(supabase, { campaignId: p.campaignId, pan, coup: { ouvrir: true }, callerIsGm: true });
  const phrase = `${pan.label} s'effondre : une brèche s'ouvre, le passage et la vue y passent.`;
  await journalCombatEvent(supabase, combat, { target: "participant", targetId: objet.id, before: null, after: null, note: phrase, actorUserId: p.userId, actor: "gm" });
  return { ok: true, phrase };
}
