import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { coucheDuDessus, frapperUneCouche, frapperUnPan, nombreDePans, panDeboutLePlusProche, type ZonePosee } from "@/src/core/rules/zones";
import type { Point } from "@/src/core/rules/geometry";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { typeDeDegatsFr } from "@/src/core/rules/legendaires";
import { deleteFeatureEffect } from "@/src/server/repos/activeEffects";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { endFormsAndSummons } from "@/src/server/services/combatForms";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { ancreDeLaZone, lireLesZones, posOf } from "@/src/server/services/zonesLecture";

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
  /** V4-181 (esquisse A) : la couche du dessus d'un mur en couches (Mur prismatique), visée à la place d'un pan. */
  couche?: { id: string; label: string; typeDeDegats: string | null; sorts: string[] };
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
  const couches = zone.zone.wall.layers;
  if (couches) {
    // V4-181 : on vise toujours la couche du dessus, la première debout (de la rouge à la violette).
    const rangC = coucheDuDessus(zone.zone.wall, zone.couchesTombees ?? []);
    if (rangC === null || (typeof p.rang === "number" && p.rang !== rangC)) return null;
    const c = couches[rangC]!;
    const seuil = c.damage?.amount ?? 0;
    const subis = frapperUneCouche(zone.zone.wall, etatsDe(p.objet), rangC, { degats: [] });
    return {
      effet,
      zone,
      objet: p.objet,
      rang: rangC,
      ac: zone.zone.wall.layers_ac ?? 10,
      hp: seuil,
      restants: c.damage ? subis.restants : 0,
      label: `${effet.label}, couche ${c.label}`,
      couche: { id: c.id, label: c.label, typeDeDegats: c.damage?.type ?? null, sorts: c.spells ?? [] },
    };
  }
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
  if (pan.couche) return pan.couche.sorts.includes(spellKey) ? "ouvre" : null;
  if (mur?.destroyed_by?.includes(spellKey)) return "tombe";
  if (mur?.panels?.broken_by?.includes(spellKey)) return "ouvre";
  return null;
}

/**
 * Frapper le pan : les dégâts (immunités, vulnérabilités du mur) s'écrivent
 * en marque sur son objet de sort (le MJ directement, une joueuse par un
 * changement signé). Rend le fait à dire. V4-181 : sur un mur en couches, seule
 * la couche du dessus encaisse, et seulement les dégâts de son type ; sa
 * dernière couche tombée, le mur tombe (`tomber` : de quoi le retirer).
 */
export async function frapperLePanVise(
  supabase: TypedClient,
  p: {
    campaignId: string;
    pan: PanVise;
    coup: { degats: { type?: string; montant: number }[] } | { ouvrir: true };
    callerIsGm: boolean;
    tomber?: { combatId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string> };
  },
): Promise<string> {
  if (p.pan.couche) {
    const r = frapperUneCouche(p.pan.zone.zone.wall!, etatsDe(p.pan.objet), p.pan.rang, p.coup);
    await ecrireLesMarques(supabase, p, r.conditions);
    const typeLu = p.pan.couche.typeDeDegats ? typeDeDegatsFr(p.pan.couche.typeDeDegats) : null;
    if (r.murTombe) {
      const fin = p.tomber ? await faireTomberLeMur(supabase, { campaignId: p.campaignId, combatId: p.tomber.combatId, pan: p.pan, lignes: p.tomber.lignes, pcEntityIds: p.tomber.pcEntityIds, callerIsGm: p.callerIsGm }) : "";
      return `${p.pan.label} tombe, la dernière : le mur s'éteint.${fin ? ` ${fin}` : ""}`;
    }
    if (r.cede) {
      const suivante = p.pan.zone.zone.wall!.layers![p.pan.rang + 1];
      return `${p.pan.label} tombe${"ouvrir" in p.coup ? "" : ` (${r.subis} dégâts)`} : ses coups et ce qu'elle arrêtait cessent${suivante ? ` ; la couche ${suivante.label} est à présent dessus` : ""}.`;
    }
    if (!typeLu) return `${p.pan.label} : rien ne l'entame, seul le sort qui lui est propre la défait.`;
    return r.subis > 0 ? `${p.pan.label} : ${r.subis} dégâts (${typeLu}), il en faut encore ${r.restants}.` : `${p.pan.label} : aucun dégât de ${typeLu}, la couche tient (il en faut ${r.restants}).`;
  }
  const r = frapperUnPan(p.pan.zone.zone, etatsDe(p.pan.objet), p.pan.rang, p.coup);
  await ecrireLesMarques(supabase, p, r.conditions);
  if (r.cede) return `${p.pan.label} cède (${r.subis} dégâts) : une brèche s'ouvre, le passage et la vue y passent.`;
  return `${p.pan.label} : ${r.subis} dégâts, il lui reste ${r.restants} PV sur ${p.pan.hp}.`;
}

async function ecrireLesMarques(supabase: TypedClient, p: { campaignId: string; pan: PanVise; callerIsGm: boolean }, conditions: readonly string[]): Promise<void> {
  if (p.callerIsGm) await updateCombatParticipant(supabase, p.pan.objet.id, { conditions: conditions as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "participant", id: p.pan.objet.id, conditions: [...conditions] }] });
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
  const dite = await frapperLePanVise(supabase, { campaignId: p.campaignId, pan, coup: { ouvrir: true }, callerIsGm: true, tomber: { combatId: combat.id, lignes, pcEntityIds: pcIds } });
  // V4-181 : sur un mur en couches, la couche du dessus est défaite (le sort qui la défait a été lancé ailleurs, ou jugé à la main).
  const phrase = pan.couche ? dite : `${pan.label} s'effondre : une brèche s'ouvre, le passage et la vue y passent.`;
  await journalCombatEvent(supabase, combat, { target: "participant", targetId: objet.id, before: null, after: null, note: phrase, actorUserId: p.userId, actor: "gm" });
  return { ok: true, phrase };
}

/**
 * V4-181 (esquisse A) — en solo, un sort lancé sur un mur (« je lance Dissipation de la magie
 * sur le mur ») : s'il défait la couche du dessus, ouvre un pan ou fait tomber le mur, le
 * moteur l'applique ; sinon `null` et le sort se joue comme d'habitude. Coût (QUOTAS) : les
 * lignes du combat et ses effets (deux lectures), seulement quand la cible est un objet de sort.
 */
export async function sortSurUnMurEnSolo(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; actorEntityId: string; targetId: string; spellKey: string },
): Promise<{ label: string; jouer: () => Promise<string> } | null> {
  if (!p.targetId.startsWith("participant:")) return null;
  const lignes = await listCombatParticipants(supabase, p.combatId);
  const objet = lignes.find((l) => `participant:${l.id}` === p.targetId);
  const moi = lignes.find((l) => l.entity_id === p.actorEntityId);
  const depuis = moi ? posOf(moi) : null;
  if (!objet || !depuis || !estObjetDeSort(objet)) return null;
  const pcEntityIds = new Set([p.actorEntityId]);
  const pan = await lirePanVise(supabase, { campaignId: p.campaignId, combatId: p.combatId, lignes, pcEntityIds, callerIsGm: true, objet, rang: { depuis } });
  const effet = pan ? effetDuSortSurLeMur(pan, p.spellKey) : null;
  if (!pan || !effet) return null;
  return {
    label: pan.label,
    jouer: () =>
      effet === "tombe"
        ? faireTomberLeMur(supabase, { campaignId: p.campaignId, combatId: p.combatId, pan, lignes, pcEntityIds, callerIsGm: true })
        : frapperLePanVise(supabase, { campaignId: p.campaignId, pan, coup: { ouvrir: true }, callerIsGm: true, tomber: { combatId: p.combatId, lignes, pcEntityIds } }),
  };
}
