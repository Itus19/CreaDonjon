import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { effectFromRow, effectToRow } from "@/src/core/rules/durableEffects";
import { allumer, baisserLeCapuchon, capuchonBaisse, flasqueDHuile, lireTournerLaLanterne, tournerLeFaisceau, lireGesteDeLumiere, lumiereAllumee, lumiereDeLObjet, peutAllumer } from "@/src/core/rules/lumieres";
import { briquesDeLEffet } from "@/src/core/rules/durableEffects";
import type { SceneState } from "@/src/core/rules/scene";
import { DIRECTIONS_DU_PLAN_FR, GESTES_DE_LUMIERE_FR, MOTS_DES_LUMIERES_FR, TOURNER_LA_LANTERNE_FR } from "@/src/i18n/fr";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { zInventoryBlockData, type InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { deleteFeatureEffect, insertFeatureEffect, listFeatureEffectsForEntity, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { getActiveCombatForCampaign } from "@/src/server/repos/combats";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { pieceCourante } from "@/src/core/rules/scenePresence";
import { angleVers } from "@/src/core/rules/zones";
import type { Point } from "@/src/core/rules/geometry";
import { journalCombatEvent } from "@/src/server/services/combats";
import { canUserEditEntityById } from "@/src/server/services/permissions";
import { depenserGesteSolo, interagirPour, spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";
import { interagirEnSolo } from "@/src/server/services/interactionSolo";
import { ACTIONS_SRD } from "@/src/core/rules/actionsSrd";
import { retirerUneMunition } from "@/src/core/rules/armesEtArmures";
import { modifierLeSac } from "@/src/server/services/sacEcriture";
import { lumiereDeSortSolo } from "@/src/server/services/objetCouvertSolo";

type TypedClient = SupabaseClient<Database>;

export type GesteDeLumiere = "allumer" | "eteindre" | "capuchon";
export type RefusDeLumiere = "forbidden" | "not_found" | "not_a_light" | "no_tinderbox" | "already_lit" | "not_lit" | "no_hood" | "no_bonus" | /** L'interaction pour éteindre est interdite (un état empêche l'action). */ "no_interaction" | /** La lampe ou la lanterne sans flasque d'huile au sac. */ "no_oil" | /** Le sac a changé pendant le geste : à refaire. */ "bag_busy";

/** La clé de règle d'une ligne du sac (`null` : un objet du wiki ou écrit à la main). */
function cleDeLaLigne(item: InventoryItem): string | null {
  const ref = (item as { ref?: { kind: string; key?: string } }).ref;
  return ref?.kind === "rule" && typeof ref.key === "string" ? ref.key : null;
}

/** Le sac d'une entité, lu de son bloc `inventory` ; vide sans bloc. */
export async function lireLeSac(supabase: TypedClient, entityId: string): Promise<InventoryItem[]> {
  const [bloc] = await listBlocksByTypesForEntities(supabase, [entityId], ["inventory"]);
  const lu = bloc ? zInventoryBlockData.safeParse(bloc.data) : null;
  if (lu && !lu.success) console.error("V4-187 : sac illisible pour allumer une lumière", entityId);
  return lu?.success ? lu.data.items : [];
}

/**
 * V4-187 (esquisse A) — allumer, éteindre une lumière du sac, ou baisser le
 * capuchon d'une lanterne. Allumer demande une boîte d'allume-feu et coûte,
 * en combat, l'action Bonus de qui la porte (`solo` : le tour solo la compte
 * lui-même) ; le capuchon aussi. Éteindre ne coûte rien ici. L'effet est sur
 * la fiche du personnage : qui peut la modifier l'écrit.
 *
 * Coût (QUOTAS) : au geste seulement ; le sac, les effets du personnage, le
 * combat en cours, une écriture de l'effet et, en combat, du tour.
 */
export async function gesteDeLumiere(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; userId: string; ligneId: string; geste: GesteDeLumiere; solo?: boolean },
): Promise<{ ok: true; phrase: string } | { ok: false; reason: RefusDeLumiere }> {
  if (!(await canUserEditEntityById(supabase, { entityId: p.entityId, userId: p.userId }))) return { ok: false, reason: "forbidden" };
  const sac = await lireLeSac(supabase, p.entityId);
  const ligne = sac.find((i) => i.id === p.ligneId);
  if (!ligne) return { ok: false, reason: "not_found" };
  const def = lumiereDeLObjet(cleDeLaLigne(ligne));
  if (!def) return { ok: false, reason: "not_a_light" };
  const effets = (await listFeatureEffectsForEntity(supabase, p.entityId, p.campaignId)).flatMap((row) => {
    const e = effectFromRow(row, p.entityId);
    return e ? [e] : [];
  });
  const allumee = lumiereAllumee(effets, p.ligneId);
  if (p.geste === "allumer" && allumee) return { ok: false, reason: "already_lit" };
  if (p.geste !== "allumer" && !allumee) return { ok: false, reason: "not_lit" };
  if (p.geste === "allumer" && !peutAllumer(sac.map((i) => ({ ref: cleDeLaLigne(i) })))) return { ok: false, reason: "no_tinderbox" };
  if (p.geste === "capuchon" && !def.capuchon) return { ok: false, reason: "no_hood" };
  const huile = p.geste === "allumer" ? flasqueDHuile(def, sac.map((i) => ({ id: i.id, ref: cleDeLaLigne(i), qty: i.qty }))) : null;
  if (huile === undefined) return { ok: false, reason: "no_oil" };

  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  const enCombat = combat?.status === "running" ? combat : null;
  if (enCombat && !p.solo && p.geste !== "eteindre") {
    const r = await spendTurnBudgetFor(supabase, { campaignId: p.campaignId, actor: { entityId: p.entityId }, kind: "bonus", attacksPerAction: 1, callerIsGm: false, callerId: p.userId });
    if (r && r.over) return { ok: false, reason: "no_bonus" };
  }
  // V4-187 : éteindre est une interaction avec un objet (la gratuite du tour, puis l'action) ; hors de son tour, rien n'est compté.
  let interaction = "";
  if (enCombat && !p.solo && p.geste === "eteindre") {
    const r = await interagirPour(supabase, { campaignId: p.campaignId, actor: { entityId: p.entityId }, gratuitesParTour: ACTIONS_SRD.interaction.gratuitesParTour, callerIsGm: false, callerId: p.userId, seulementSonTour: true });
    if (r?.interdit) return { ok: false, reason: "no_interaction" };
    if (r) interaction = r.payee === "gratuite" ? " (interaction gratuite du tour)" : ` (seconde interaction : elle prend l'action${r.over ? ", déjà dépensée" : ""})`;
  }

  let phrase: string;
  if (p.geste === "allumer") {
    // L'huile quitte le sac AVANT que la flamme ne s'allume : un sac qui a changé entre-temps n'allume rien.
    if (huile) {
      const ecrit = await modifierLeSac(supabase, { entityId: p.entityId, actorUserId: p.userId, changer: (inv) => retirerUneMunition(inv, huile.id) ?? inv });
      if (!ecrit || "error" in ecrit) {
        console.error("V4-187 : flasque d'huile non retirée du sac", p.entityId, ecrit && "error" in ecrit ? ecrit.error : "sans sac");
        return { ok: false, reason: "bag_busy" };
      }
    }
    const e = allumer(def, { ligneId: p.ligneId, porteur: p.entityId, round: enCombat?.round ?? null });
    const row = effectToRow(e, def.cle);
    await insertFeatureEffect(supabase, { campaignId: p.campaignId, bearer: { entityId: p.entityId }, label: e.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
    phrase = `allume ${def.nom}${enCombat ? " (action Bonus)" : ""} : lumière vive ${String(def.vive).replace(".", ",")} m, faible ${String(def.faible).replace(".", ",")} m de plus, ${def.minutes >= 60 ? `${def.minutes / 60} h` : `${def.minutes} min`}${huile ? ", une flasque d'huile brûlée" : ""}`;
  } else if (p.geste === "eteindre") {
    await deleteFeatureEffect(supabase, allumee!.instanceId);
    phrase = `éteint ${def.nom}${interaction}`;
  } else {
    const baisse = !capuchonBaisse(allumee!);
    const e = baisserLeCapuchon(allumee!, baisse);
    await updateFeatureEffect(supabase, allumee!.instanceId, { modifiers: effectToRow(e, def.cle).modifiers as unknown as Json });
    phrase = baisse ? "baisse le capuchon de sa lanterne (action Bonus) : 1,50 m de lumière faible" : "relève le capuchon de sa lanterne (action Bonus)";
  }
  if (enCombat && !p.solo) {
    // Lecture signée : une joueuse ne lit pas les lignes du combat directement (RLS).
    const lignes = await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: enCombat.id });
    const sienne = lignes.find((l) => l.entity_id === p.entityId);
    if (sienne) await journalCombatEvent(supabase, enCombat, { target: "participant", targetId: sienne.id, before: null, after: null, note: `${sienne.label} ${phrase}`, actorUserId: p.userId, actor: "player" });
  }
  return { ok: true, phrase };
}

export type RefusDeFaisceau = "forbidden" | "not_lit" | "no_position" | "no_direction";

/**
 * V4-187 — tourner la lanterne sourde allumée de quelqu'un vers un point :
 * son cône (`faisceau.vers`) regarde de sa place vers `vers`. Aucune action
 * (le SRD n'en demande pas) ; la place est celle de son jeton en combat,
 * sinon celle du plan de la pièce en solo.
 *
 * Coût (QUOTAS) : au geste seulement ; ses effets, le combat en cours (ou la
 * scène), une écriture de l'effet.
 */
export async function tournerLaLanterne(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; userId: string; vers: Point },
): Promise<{ ok: true; phrase: string; vers: number } | { ok: false; reason: RefusDeFaisceau }> {
  if (!(await canUserEditEntityById(supabase, { entityId: p.entityId, userId: p.userId }))) return { ok: false, reason: "forbidden" };
  const effets = (await listFeatureEffectsForEntity(supabase, p.entityId, p.campaignId)).flatMap((row) => {
    const e = effectFromRow(row, p.entityId);
    return e ? [e] : [];
  });
  const lanterne = effets.find((e) => e.faisceau);
  if (!lanterne) return { ok: false, reason: "not_lit" };
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  const enCombat = combat?.status === "running" ? combat : null;
  let depuis: Point | null = null;
  let sienne: CombatParticipantRow | undefined;
  if (enCombat) {
    sienne = (await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: enCombat.id })).find((l) => l.entity_id === p.entityId);
    depuis = sienne && sienne.pos_x !== null && sienne.pos_y !== null ? { x: Number(sienne.pos_x), y: Number(sienne.pos_y) } : null;
  } else {
    const scene = await getSceneState(supabase, p.campaignId);
    const pos = scene?.positions;
    depuis = scene && pos && pos.locationId === scene.locationId && pos.room === pieceCourante(scene) ? (pos.at[p.entityId] ?? null) : null;
  }
  if (!depuis) return { ok: false, reason: "no_position" };
  const angle = angleVers(depuis, p.vers);
  if (angle === null) return { ok: false, reason: "no_direction" };
  const tournee = tournerLeFaisceau(lanterne, angle);
  await updateFeatureEffect(supabase, lanterne.instanceId, { payload: effectToRow(tournee, lanterne.ruleKey ?? lanterne.effectId).payload as unknown as Json });
  const phrase = `tourne sa lanterne sourde ${directionEnClair(tournee.faisceau?.vers ?? angle)}`;
  if (enCombat && sienne) await journalCombatEvent(supabase, enCombat, { target: "participant", targetId: sienne.id, before: null, after: null, note: `${sienne.label} ${phrase}`, actorUserId: p.userId, actor: "player" });
  return { ok: true, phrase, vers: tournee.faisceau?.vers ?? angle };
}

/** Un angle du plan (0 = +x, l'est ; +y vers le bas de l'écran, le sud) en mots. */
function directionEnClair(deg: number): string {
  const noms = ["vers l'est", "vers le sud-est", "vers le sud", "vers le sud-ouest", "vers l'ouest", "vers le nord-ouest", "vers le nord", "vers le nord-est"];
  return noms[((Math.round(deg / 45) % 8) + 8) % 8]!;
}

const REFUS_FR: Record<RefusDeLumiere, string> = {
  forbidden: "ce n'est pas sa fiche",
  not_found: "l'objet n'est plus dans le sac",
  not_a_light: "cet objet ne s'allume pas",
  no_tinderbox: "il faut une boîte d'allume-feu dans le sac",
  already_lit: "elle est déjà allumée",
  not_lit: "elle n'est pas allumée",
  no_hood: "seule la lanterne à capuchon en a un",
  no_bonus: "l'action Bonus est déjà prise ce tour",
  no_interaction: "un état l'empêche d'agir",
  no_oil: "il faut une flasque d'huile dans le sac",
  bag_busy: "le sac vient de changer, il faut recommencer",
};

/**
 * V4-187 — en solo, « j'allume ma torche », « je souffle la bougie », « je
 * baisse le capuchon ». Lexique fermé, aucun modèle (ADR 0145). En combat,
 * allumer et le capuchon coûtent l'action Bonus, comptée sur le tour solo.
 * `null` : la phrase ne nomme aucune lumière du sac.
 */
export async function lumiereSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; text: string; scene: SceneState | null },
): Promise<{ geste: ActionCommuneJouee["geste"] | null; fait: string } | null> {
  const tourne = await lanterneSolo(supabase, p);
  if (tourne) return { geste: null, fait: tourne };
  // V4-195 : l'objet de la Lumière (ou de la Flamme éternelle) qu'il tient, recouvert ou découvert.
  const couverte = await lumiereDeSortSolo(supabase, { ctx: p.ctx, campaignId: p.campaignId, text: p.text, enCombat: Boolean(p.scene?.activeCombatId) });
  if (couverte) return couverte;
  const lu = lireGesteDeLumiere(p.text, GESTES_DE_LUMIERE_FR, MOTS_DES_LUMIERES_FR);
  if (!lu) return null;
  const sac = await lireLeSac(supabase, p.ctx.entityId);
  const lignes = sac.filter((i) => cleDeLaLigne(i) === lu.cle);
  if (lignes.length === 0) return null;
  const nom = p.ctx.entityName;
  // Allumer vise une lumière éteinte ; éteindre ou le capuchon, une allumée.
  const allumees = new Set(p.ctx.activeEffects.flatMap((e) => (e.effectId === "lumiere" && e.item ? [e.item.slice("item:".length)] : [])));
  const ligne = lignes.find((i) => (lu.geste === "allumer" ? !allumees.has(i.id) : allumees.has(i.id))) ?? lignes[0]!;
  let geste: ActionCommuneJouee["geste"] | null = null;
  if (p.scene?.activeCombatId && lu.geste !== "eteindre") {
    geste = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "bonus" }, attacksPerAction: p.ctx.sheet.attacksPerAction, effets: p.ctx.activeEffects.map(briquesDeLEffet), callerId: p.callerId });
    if (geste?.interdit) return { geste, fait: `${nom} ne peut pas le faire : ${geste.interdit}.` };
    if (geste?.over) return { geste, fait: `${nom} a déjà pris son action Bonus ce tour : ${lumiereDeLObjet(lu.cle)?.defini ?? "la lumière"} attend.` };
  }
  // V4-187 : éteindre, en combat, est une interaction avec un objet (la gratuite du tour, puis l'action).
  let interaction = "";
  if (p.scene?.activeCombatId && lu.geste === "eteindre" && allumees.has(ligne.id)) {
    const r = await interagirEnSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
    if (r) {
      geste = r.geste;
      interaction = r.payee === "gratuite" ? " (interaction gratuite du tour)" : ` (seconde interaction : elle prend son action${r.geste.over ? ", déjà dépensée" : ""})`;
    }
  }
  const r = await gesteDeLumiere(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, userId: p.callerId, ligneId: ligne.id, geste: lu.geste, solo: true });
  return { geste, fait: r.ok ? `${nom} ${r.phrase}${interaction}.` : `${nom} ne peut pas : ${REFUS_FR[r.reason]}.` };
}

const sansAccents = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * V4-187 (esquisse A) — en solo, « je tourne ma lanterne vers le nord » ou
 * « … vers l'ogre » (une créature du combat, ou une personne présente dans
 * la pièce), « … derrière moi » (le demi-tour). Aucune action. `null` : la
 * phrase ne parle pas de tourner la lanterne.
 */
async function lanterneSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; text: string; scene: SceneState | null },
): Promise<string | null> {
  const lu = lireTournerLaLanterne(p.text, TOURNER_LA_LANTERNE_FR, DIRECTIONS_DU_PLAN_FR);
  if (!lu) return null;
  const nom = p.ctx.entityName;
  const lanterne = p.ctx.activeEffects.find((e) => e.faisceau);
  if (!lanterne?.faisceau) return `${nom} n'a pas de lanterne sourde allumée.`;
  // Les places du plan : les lignes du combat, sinon le plan de la pièce (les personnes présentes, nommées en une lecture).
  let ici: Point | null = null;
  const autres: { nom: string; pos: Point }[] = [];
  if (p.scene?.activeCombatId) {
    const lignes = await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.scene.activeCombatId });
    for (const l of lignes) {
      if (l.pos_x === null || l.pos_y === null) continue;
      const pos = { x: Number(l.pos_x), y: Number(l.pos_y) };
      if (l.entity_id === p.ctx.entityId) ici = pos;
      else if ((l.hp_current ?? 1) > 0) autres.push({ nom: l.label, pos });
    }
  } else if (p.scene?.positions && p.scene.positions.locationId === p.scene.locationId && p.scene.positions.room === pieceCourante(p.scene)) {
    const at = p.scene.positions.at;
    ici = at[p.ctx.entityId] ?? null;
    const ids = Object.keys(at).filter((id) => id !== p.ctx.entityId);
    if (lu.angle === null && ids.length > 0) for (const e of await listEntitiesByIds(supabase, ids)) if (at[e.id]) autres.push({ nom: e.name, pos: at[e.id]! });
  }
  if (!ici) return `${nom} tourne sa lanterne sourde ; sans place sur le plan, sa direction reste au récit.`;
  let angle = lu.angle;
  if (angle !== null && Number.isNaN(angle)) {
    if (lanterne.faisceau.vers === undefined) return `${nom} tourne sa lanterne sourde, mais elle n'éclairait encore nulle part en particulier : il faut dire vers où.`;
    angle = lanterne.faisceau.vers + 180;
  }
  let vers: Point | null = null;
  if (angle !== null) {
    const r = (angle * Math.PI) / 180;
    vers = { x: ici.x + Math.cos(r), y: ici.y + Math.sin(r) };
  } else {
    const reste = sansAccents(lu.reste);
    vers = autres.find((a) => a.nom.split(/[\s'’\-,]+/).some((m) => m.length >= 3 && reste.includes(sansAccents(m))))?.pos ?? null;
  }
  if (!vers) return `${nom} tourne sa lanterne sourde, mais vers où ? Un point cardinal ou une personne présente.`;
  const r = await tournerLaLanterne(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, userId: p.callerId, vers });
  return r.ok ? `${nom} ${r.phrase}.` : `${nom} ne peut pas tourner sa lanterne.`;
}
