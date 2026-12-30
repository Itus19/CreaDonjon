import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { Point } from "@/src/core/rules/geometry";
import { objetDeSortDe } from "@/src/core/rules/targeting";
import { murEntreLanceurEtCibles, varianteNommee } from "@/src/core/rules/zones";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { listCombatParticipants, listCombatsForCampaign, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { activateFeature } from "@/src/server/services/featureActivation";
import { effetsDuCombat } from "@/src/server/services/marquesEtTransferts";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { poserUnMur } from "@/src/server/services/poserUnMur";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { posOf } from "@/src/server/services/zonesLecture";
import { apparitionDesZonesDeLObjet } from "@/src/server/services/zonesALaTable";
import { getCampaign } from "@/src/server/services/campaigns";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-179 (esquisse C) — en solo, un sort qui se pose comme un objet de sort
 * portant une zone qui dure (Mur de feu, Mur de force, Silence, Ténèbres,
 * Toile d'araignée) est posé par le moteur, puisque personne ne touche le
 * plan : l'activation du sort (le même chemin que la table, sans emplacement
 * ni budget, `castSpell` les a déjà payés) convoque l'objet et pose l'effet ;
 * puis l'objet va sur les cibles nommées, et un mur se dresse entre le
 * lanceur et elles, le côté actif tourné vers elles.
 *
 * `null` : ce n'est pas un tel sort, ou rien ne se pose sur un plan (hors
 * combat, ou sans positions) ; l'appelant garde alors son chemin d'avant.
 *
 * Coût (QUOTAS) : au lancer seulement, la fiche du sort, les combats et les
 * lignes, l'activation (ses lectures et écritures), les effets du combat,
 * puis la pose (celle de `poserUnMur`, ou une écriture de la ligne).
 */
export async function poserLaZoneEnSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; spellKey: string; spellLabel: string; slotLevel: number; campaignId: string | null; callerId: string; locale: Locale; texte: string; cibleIds: readonly string[] },
): Promise<{ facts: string[] } | null> {
  if (!p.campaignId) return null;
  const resolu = await resolveEntryBlocksInRuleset(supabase, p.ctx.rulesetId, p.spellKey);
  const lu = zActivationBlockData.safeParse(resolu?.blocksByType.get("activation"));
  if (!lu.success) return null;
  // V4-195 (Lumière, Flamme éternelle) : l'activation qui pose l'objet du sort, quand le sort en a d'autres.
  const sePose = (a: (typeof lu.data.activations)[number]) => [a.effects, ...(a.variants ?? []).map((v) => v.effects)].some((l) => l.some((e) => e.action === "summon" && e.creature === p.spellKey));
  const activation = lu.data.activations.find(sePose) ?? lu.data.activations[0];
  if (!activation) return null;
  const variante = varianteNommee(activation.variants ?? [], p.texte);
  const effets = (activation.variants ?? []).find((v) => v.id === variante)?.effects ?? activation.effects;
  const seConvoque = effets.some((e) => e.action === "summon" && e.creature === p.spellKey);
  const zoneId = effets.find((e) => e.action === "apply_effect")?.effect;
  const def = lu.data.durable_effects.find((d) => d.id === zoneId);
  if (!seConvoque || def?.zone?.anchor !== "spell_object") return null;

  const combat = (await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running") ?? null;
  const lignes = combat ? await listCombatParticipants(supabase, combat.id) : [];
  const pj = lignes.find((l) => l.entity_id === p.ctx.entityId);
  const ici = pj ? posOf(pj) : null;
  if (!combat || !pj || !ici) return null;

  const gm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const r = await activateFeature(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    ruleKey: p.spellKey,
    activationId: activation.id,
    variantId: variante,
    targetParticipantIds: [],
    callerId: p.callerId,
    callerIsGm: gm,
    locale: p.locale,
    spell: { slotLevel: p.slotLevel, free: true },
    skipBudget: true,
    concentrationTenue: true,
  });
  if (!r.ok) return { facts: [`${p.spellLabel} ne se pose pas sur le plan (${r.reason}) : son effet reste au récit.`] };

  const apres = await listCombatParticipants(supabase, combat.id);
  const objet = objetDeSortDe(apres, pj.id, p.spellKey);
  const pcIds = new Set([p.ctx.entityId]);
  const effet = (await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: combat.id, participants: apres, pcEntityIds: pcIds, callerIsGm: true }))
    .filter((e) => e.ruleKey === p.spellKey && e.bearer === p.ctx.entityId && e.zone)
    .at(-1);
  if (!objet || !effet?.zone) return { facts: [`${p.spellLabel} est lancé, mais le moteur n'a pas trouvé où le poser : son effet reste au récit.`] };

  const visees = ciblesPosees(apres, p.cibleIds, pj);
  const nomsDesVisees = visees.map((v) => v.ligne.label);
  if (effet.zone.wall) {
    // Sans cible nommée, le mur se dresse face à l'adversaire le plus proche.
    const face = visees.length > 0 ? visees : plusProcheAdversaire(apres, pj, ici);
    const geste = murEntreLanceurEtCibles(effet.zone.wall, effet.zone.area, ici, face.map((v) => v.pos));
    if (!geste) return { facts: [`${p.spellLabel} est lancé, mais sans cible ni adversaire en vue le moteur ne sait où le dresser : il reste au récit.`] };
    const pose = await poserUnMur(supabase, { campaignId: p.campaignId, combatId: combat.id, userId: p.callerId, zoneId: effet.instanceId, geste: { ...geste, retournes: "lanceur" } });
    if (!pose.ok) return { facts: [`${p.spellLabel} ne se pose pas sur le plan (${pose.reason}).`] };
    const contre = face.map((v) => v.ligne.label);
    const actif = effet.zone.wall.active_side ? (effet.zone.area.shape === "line" ? `, ${cotes(effet.zone.hits?.some((h) => h.where === "active_side") ?? false)} tourné vers ${listeFr(contre)}` : ` autour de ${listeFr(contre)}`) : "";
    const dresse = effet.zone.area.shape === "line" ? `${p.spellLabel} se dresse entre ${pj.label} et ${listeFr(contre)}${actif}.` : `${p.spellLabel} se dresse${actif || ` autour de ${listeFr(contre)}`}.`;
    return { facts: [dresse, ...pose.phrases.map((x) => `${x}.`)] };
  }
  // Une zone posée sur un point (Silence, Ténèbres, Toile) : sur les cibles nommées, sinon sur le lanceur.
  const centre = visees.length > 0 ? centreDe(visees.map((v) => v.pos)) : ici;
  await updateCombatParticipant(supabase, objet.id, { position: centre });
  const pose = `${p.spellLabel} est posé ${visees.length > 0 ? `sur ${listeFr(nomsDesVisees)}` : `autour de ${pj.label}`}.`;
  // V4-181 : son apparition frappe qui s'y trouve déjà (Brume mortelle : sauvegarde de Constitution).
  let apparition: string[] = [];
  try {
    const campagne = await getCampaign(supabase, p.campaignId);
    const lignesPosees = apres.map((l) => (l.id === objet.id ? { ...l, pos_x: centre.x, pos_y: centre.y } : l));
    if (campagne) apparition = await apparitionDesZonesDeLObjet(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, combat, lignes: lignesPosees, pcEntityIds: pcIds, objetId: objet.id, callerId: p.callerId, callerIsGm: gm });
  } catch (e) {
    console.error("V4-181 : l'apparition de la zone n'a pas été jouée en solo", p.spellKey, e);
  }
  return { facts: [pose, ...apparition.map((x) => `${x}.`)] };
}

function ciblesPosees(lignes: readonly CombatParticipantRow[], ids: readonly string[], pj: CombatParticipantRow): { ligne: CombatParticipantRow; pos: Point }[] {
  return ids.flatMap((id) => {
    const ligne = id.startsWith("participant:") ? lignes.find((l) => l.id === id.slice("participant:".length)) : lignes.find((l) => l.entity_id === id.replace(/^entity:/, ""));
    const pos = ligne && ligne.id !== pj.id ? posOf(ligne) : null;
    return ligne && pos ? [{ ligne, pos }] : [];
  });
}

function plusProcheAdversaire(lignes: readonly CombatParticipantRow[], pj: CombatParticipantRow, ici: Point): { ligne: CombatParticipantRow; pos: Point }[] {
  const adversaires = lignes.flatMap((l) => {
    const pos = l.is_ally !== pj.is_ally && (l.hp_current ?? 1) > 0 && !l.summoned_by ? posOf(l) : null;
    return pos ? [{ ligne: l, pos, d: Math.hypot(pos.x - ici.x, pos.y - ici.y) }] : [];
  });
  adversaires.sort((a, b) => a.d - b.d);
  return adversaires.slice(0, 1).map(({ ligne, pos }) => ({ ligne, pos }));
}

function centreDe(points: readonly Point[]): Point {
  return { x: Math.round((points.reduce((s, q) => s + q.x, 0) / points.length) * 100) / 100, y: Math.round((points.reduce((s, q) => s + q.y, 0) / points.length) * 100) / 100 };
}

function cotes(brulant: boolean): string {
  return brulant ? "le côté brûlant" : "son côté actif";
}

function listeFr(noms: readonly string[]): string {
  return noms.length <= 1 ? (noms[0] ?? "") : `${noms.slice(0, -1).join(", ")} et ${noms.at(-1)}`;
}
