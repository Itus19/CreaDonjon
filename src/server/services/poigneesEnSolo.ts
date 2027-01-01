import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { denreeEnGros } from "@/src/core/economie/negoce";
import { transmuter } from "@/src/core/economie/transmuter";
import { vieDeCreature } from "@/src/core/rules/ageDeCreature";
import { degatsDeLaZone, desastreDuSort, estFrappe, faitsDUneCatastrophe, noterLaCatastrophe, RAYON_D_UNE_CATASTROPHE, villeApresLaCatastrophe } from "@/src/core/rules/catastrophe";
import { estSansAge } from "@/src/core/rules/vieillir";
import { horsDuTemps } from "@/src/core/rules/horsDuTemps";
import { VIE_DE_REFERENCE } from "@/src/core/worldgen/longevite";
import { NATURES } from "@/src/core/reputation/natures";
import type { CoupDuTour } from "@/src/core/reputation/hautsFaits";
import { saisonDeLaSimulation, sceneCalendarDate, villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { spellSummary } from "@/src/core/rules/spellCast";
import type { EffectNode, ResolvedEffect } from "@/src/core/rules/triggers";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zEffectsBlockData, zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { cumuler, faitsEnAttente } from "@/src/core/worldgen/history/sim/faits";
import { lieuxNommes } from "@/src/core/worldgen/reveal";
import { gensMorts, lieuRavage, mortDansLaCatastrophe, MORT_DE_VIEILLESSE, titreDeLaCatastrophe } from "@/src/i18n/poigneesFr";
import { LOTS_FR } from "@/src/i18n/denreesFr";
import type { IntentTargetDetail } from "@/lib/solo/types";
import { listBlocksByTypeForEntities, listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { getCombatParticipantById } from "@/src/server/repos/combats";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listRelationsOfTypesToTargets } from "@/src/server/repos/relations";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { patchCombatParticipant } from "@/src/server/services/combats";
import { blocsDeLaCreature } from "@/src/server/services/creatureAssemblee";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { releverEffet } from "@/src/server/services/effetsDIntrigue";
import { ecrireHautsFaits, nombreDeTemoins, releverLesCoups, type HautFaitAEcrire, type ScenaDuHautFait } from "@/src/server/services/hautsFaits";
import { applyTrade } from "@/src/server/services/inventoryActions";
import type { ActeVu } from "@/src/server/services/justice";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { ecrireSurLaPage } from "@/src/server/services/pageDuDefunt";
import { leRoundSeReprend, type Retour } from "@/src/server/services/reprendreLeRound";
import { getRuleEntryForWorld, resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { dater } from "@/src/server/services/soloAnnees";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { anneesAccordees } from "@/src/server/services/vieillir";
import { accorderAUnPnj } from "@/src/server/services/viesDesPnj";
import { pageDeLaVille } from "@/src/server/services/voyage";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-41 (`specs/poignees-du-temps-et-de-la-matiere.md`) — en solo, les sorts
 * du temps, de la matière, et le sort si vaste qu'il ravage une ville. Avant de
 * payer (`avantLesPoignees`), ce qui ne se peut pas se refuse et les points
 * restent. Puis la matière du sac change au lancer ; les années et la
 * catastrophe se jouent une fois le tour écrit au journal, chaque page relevée
 * avant d'être changée : « Annuler ce tour » les rend.
 *
 * Coût (docs/QUOTAS.md) : une lecture gardée en mémoire (la fiche du sort) par
 * sort payé en points ; pour une catastrophe, la carte, la page de la ville,
 * ses lieux et ses gens (cinq lectures), puis quelques écritures par page
 * connue qu'elle frappe, `PAGES_ECRITES` au plus.
 */
export type RefusDesPoignees = "nothing_to_rewind" | "not_enough_matter" | "time_has_no_hold";

/** Un sort assez vaste pour une ville, et laquelle. */
export interface DesastreVise {
  siteId: string;
  ville: string;
  /** La ville où se tient qui lance. */
  ici: boolean;
  rayon: number;
  type: string;
  tranches: number;
}
export interface AnneesSubies {
  id: string;
  label: string;
  annees: number;
}

const contientAge = (nodes: readonly EffectNode[]): boolean => nodes.some((n) => n.action === "age" || (n.action === "saving_throw" && contientAge([...(n.on_fail ?? []), ...(n.on_pass ?? [])])));
const lotsDuSac = (ctx: Pick<CharacterActionContext, "inventoryData">, cle: string) => (ctx.inventoryData?.items ?? []).filter((i) => i.trade_good === cle && i.qty > 0);
const enSac = (ctx: Pick<CharacterActionContext, "inventoryData">, cle: string): number => lotsDuSac(ctx, cle).reduce((n, i) => n + i.qty, 0);

export async function avantLesPoignees(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; spellKey: string; cible: IntentTargetDetail | null; text: string },
): Promise<{ refus: RefusDesPoignees } | { retour?: Retour; desastre?: DesastreVise }> {
  const blocs = (await resolveEntryBlocksInRuleset(supabase, p.ctx.rulesetId, p.spellKey))?.blocksByType;
  const effets = zEffectsBlockData.safeParse(blocs?.get("effects")).data;
  const lancer = zSpellCastingBlockData.safeParse(blocs?.get("spell_casting")).data;
  if (!effets || !lancer) return {};
  const monde = spellSummary(effets).world;
  if (monde?.action === "rewind_round") {
    const retour = await leRoundSeReprend(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
    return retour ? { retour } : { refus: "nothing_to_rewind" };
  }
  if (monde?.action === "transmute") {
    return transmuter({ de: monde.from, vers: monde.to, livres: monde.pounds, enSac: enSac(p.ctx, monde.from) }) ? {} : { refus: "not_enough_matter" };
  }
  if (p.cible && contientAge(effets.effects as readonly EffectNode[])) {
    const vie = await vieDe(supabase, p.ctx, p.cible.id);
    return vie === null ? { refus: "time_has_no_hold" } : {};
  }
  const zone = lancer.area;
  const degats = zone?.shape === "sphere" && zone.size >= RAYON_D_UNE_CATASTROPHE ? degatsDeLaZone(effets) : null;
  if (!zone || !degats) return {};
  const ville = await villeVisee(supabase, { ...p, lointain: lancer.range.kind === "sight" });
  return ville ? { desastre: { ...ville, rayon: zone.size, ...degats } } : {};
}

/** La ville que nomme la phrase, quand le sort porte à perte de vue ; sinon celle où l'on se tient. */
async function villeVisee(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; text: string; lointain: boolean }): Promise<{ siteId: string; ville: string; ici: boolean } | null> {
  const [scene, carte] = await Promise.all([getSceneState(supabase, p.campaignId), lireLaCarte(supabase, p.ctx.worldId)]);
  if (!scene || !carte) return null;
  const sites = carte.map.world.sites;
  const nommee = p.lointain ? lieuxNommes(p.text, sites.map((s) => ({ siteId: s.id, name: s.name }))).sort((a, b) => b.name.length - a.name.length)[0] : undefined;
  const siteId = nommee?.siteId ?? villeDeLaScene(scene);
  const site = sites.find((s) => s.id === siteId);
  return site ? { siteId: site.id, ville: site.name, ici: site.id === villeDeLaScene(scene) } : null;
}

// ——— La matière ———

/** Les lots du sac changés ; le sac d'avant est déjà relevé par l'appelant. */
export async function transmuterLeSac(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; effet: Extract<ResolvedEffect, { action: "transmute" }>; sort: string },
): Promise<{ fait: string; change: boolean }> {
  const { from, to, pounds } = p.effet;
  const r = transmuter({ de: from, vers: to, livres: pounds, enSac: enSac(p.ctx, from) });
  const vers = denreeEnGros(to);
  if (!r || !vers) return { fait: `${p.sort} : il n'y a pas là de quoi faire un seul lot.`, change: false };
  let reste = r.pris;
  const give = lotsDuSac(p.ctx, from).flatMap((i) => {
    const qty = Math.min(reste, i.qty);
    reste -= qty;
    return qty > 0 ? [{ kind: "item" as const, itemId: i.id, qty }] : [];
  });
  const system = await readCurrencySystemForEntity(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId });
  const echange = await applyTrade(supabase, { entityId: p.ctx.entityId, actorUserId: p.callerId, system, trade: { give, receive: [{ kind: "item", item: { label: LOTS_FR[to]!.un, weight: { value: vers.poidsLb, unit: "lb" }, trade_good: to }, qty: r.faits }] } });
  if ("error" in echange || ("status" in echange && echange.status === "short")) return { fait: `${p.sort} : le sac n'a pas pu être changé ; rien n'a bougé.`, change: false };
  const lots = (cle: string, n: number) => `${n} × ${LOTS_FR[cle]!.un}`;
  return { fait: `${p.sort} : ${lots(from, r.pris)} ${r.pris > 1 ? "deviennent" : "devient"} ${lots(to, r.faits)}. Le reste s'est perdu en chemin.`, change: true };
}

// ——— Les années ———

/** Qui un sort a fait vieillir, et de combien ; la branche réussie d'une sauvegarde n'y est pas. */
export const anneesSubies = (resolus: readonly ResolvedEffect[], nomDe: (id: string) => string): AnneesSubies[] =>
  resolus.flatMap((e) => (e.action === "age" ? [{ id: e.who, label: nomDe(e.who), annees: e.years }] : []));

const HUMANOIDE = /humano[iï]d/i;

/** Ce que le temps peut sur cette créature : une vie tenue par les règles (`suivie`), ou l'âge de son espèce ; `null` : rien. */
async function vieDe(supabase: TypedClient, ctx: CharacterActionContext, id: string): Promise<{ suivie: { entityId: string; fiche: BlockRow | null } } | { adulte: number; vie: number } | null> {
  const ligne = id.startsWith("participant:") ? await getCombatParticipantById(supabase, id.slice("participant:".length)) : null;
  // Qui est hors du temps n'a plus d'années à prendre.
  if (horsDuTemps(ligne && Array.isArray(ligne.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [])) return null;
  const entityId = ligne ? ligne.entity_id : id.replace(/^entity:/, "");
  if (entityId === ctx.entityId) return ctx.competences ? { suivie: { entityId, fiche: null } } : null;
  const [bloc] = entityId ? await listBlocksByTypeForEntities(supabase, [entityId], "statblock") : [];
  const fiche = zStatblockBlockData.safeParse(bloc?.data).data;
  if (entityId && bloc && fiche?.life) return estSansAge(fiche.life.lifespan) ? null : { suivie: { entityId, fiche: bloc } };
  const cle = ligne?.rule_key ?? "";
  const regle = !fiche && cle ? await getRuleEntryForWorld(supabase, ctx.worldId, cle, "fr") : null;
  const type = fiche?.creature_type ?? (regle ? blocsDeLaCreature(regle)?.bloc.creature_type : undefined);
  if (!type) return null;
  if (HUMANOIDE.test(type)) return { adulte: 18, vie: VIE_DE_REFERENCE };
  const v = vieDeCreature(cle, type);
  return v && !estSansAge(v.vie) ? v : null;
}

/** Une fois le tour écrit : chacun prend ses années, et la vieillesse l'emporte peut-être. */
export async function vieillirDuSort(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; callerId: string; subies: readonly AnneesSubies[] }): Promise<{ faits: string[]; coups: CoupDuTour[]; morts: { entityId: string; label: string }[] }> {
  const faits: string[] = [];
  const coups: CoupDuTour[] = [];
  const morts: { entityId: string; label: string }[] = [];
  const [graine, sessionId] = await Promise.all([readGameSeed(supabase, p.campaignId), getOrOpenSessionForCampaign(supabase, p.campaignId)]);
  for (const s of p.subies) {
    const ans = `${s.annees} an${s.annees > 1 ? "s" : ""}`;
    const vie = await vieDe(supabase, p.ctx, s.id);
    let mort = false;
    let dit = "";
    if (vie === null) {
      faits.push(`${s.label} : le temps n'a pas de prise là-dessus.`);
      continue;
    }
    if ("suivie" in vie && vie.suivie.fiche === null) {
      const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
      const r = await anneesAccordees(supabase, p.ctx, etat, s.annees);
      if (!r) continue;
      mort = r.mort !== undefined;
      dit = r.dit;
      await applyRuntimeStateChange(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId, patch: { ...r.patch, ...(mort ? { hp: { current: 0 }, death_saves: { success: 0, fail: 3 } } : {}) }, note: dit, sessionId, actor: "system" });
    } else if ("suivie" in vie) {
      const { entityId, fiche } = vie.suivie;
      if (fiche) await releverEffet(supabase, { sessionId, callerId: p.callerId, effet: { kind: "block_before", block_id: fiche.id, data: fiche.data } });
      const r = await accorderAUnPnj(supabase, { worldId: p.ctx.worldId, entityId, callerId: p.callerId, graine, octrois: [], annees: s.annees, subies: true });
      if (r?.ok) {
        mort = r.mort !== undefined;
        dit = r.annees ?? "";
      }
    } else mort = vie.adulte + s.annees >= vie.vie;
    // La mort se pose sur sa ligne : le combat, le corps et le haut fait suivent comme après un coup.
    const enCombat = s.id.startsWith("participant:");
    if (mort && !enCombat && s.id.replace(/^entity:/, "") !== p.ctx.entityId) morts.push({ entityId: s.id.replace(/^entity:/, ""), label: s.label });
    if (mort && enCombat) {
      coups.push({ who: s.id, from: 1, to: 0 });
      await patchCombatParticipant(supabase, { participantId: s.id.slice("participant:".length), patch: { hpCurrent: 0 }, actorUserId: p.callerId, note: `${s.label} meurt de vieillesse` });
    }
    faits.push(`${s.label} prend ${ans} d'un coup${mort ? " et meurt de vieillesse" : ""}.${dit ? ` ${dit}` : ""}`);
  }
  return { faits, coups, morts };
}

/** Écrit sur une page, chaque bloc relevé au journal d'abord : « Annuler ce tour » la rend telle quelle. */
async function ecrivain(supabase: TypedClient, p: { campaignId: string; callerId: string; fiches: readonly BlockRow[]; date: ReturnType<typeof sceneCalendarDate> }) {
  const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
  const relever = (effet: Parameters<typeof releverEffet>[1]["effet"]) => releverEffet(supabase, { sessionId, callerId: p.callerId, effet });
  return async (entityId: string, texte: string, meurt: boolean) => {
    const siens = p.fiches.filter((b) => b.entity_id === entityId);
    for (const b of siens) await relever({ kind: "block_before", block_id: b.id, data: b.data });
    if (!siens.some((b) => b.block_type === "text")) await relever({ kind: "block_created", entity_id: entityId, block_type: "text" });
    const fiche = siens.find((b) => b.block_type === "character");
    if (meurt && fiche && p.date) await dater(supabase, { fiche, date: p.date, userId: p.callerId });
    await ecrireSurLaPage(supabase, { entityId, userId: p.callerId, texte });
  };
}

/**
 * Une fois le tour écrit au journal : les années, puis la catastrophe. Les
 * morts deviennent des hauts faits, que la loi du lieu juge comme les autres.
 */
export async function poigneesDuTour(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; eventId: string; scene: SceneState; detail: Record<string, unknown> },
): Promise<{ scene: SceneState; faits: string[]; actes: ActeVu[] }> {
  const subies = (p.detail.age as AnneesSubies[] | undefined) ?? [];
  const vise = p.detail.disaster as DesastreVise | undefined;
  let scene = p.scene;
  const faits: string[] = [];
  const actes: ActeVu[] = [];
  if (subies.length === 0 && !vise) return { scene, faits, actes };
  const ou: ScenaDuHautFait = { worldId: p.ctx.worldId, campaignId: p.campaignId, sessionEventId: p.eventId, callerId: p.callerId, pcEntityId: p.ctx.entityId, pcName: p.ctx.entityName, placeId: scene.locationId, hour: scene.time.day * 24 + scene.time.hour, presentIds: presentsIci(scene).map((x) => x.entityId), anonymousWitnesses: esquissesIci(scene).length };
  if (subies.length > 0) {
    const r = await vieillirDuSort(supabase, { ...p, subies });
    faits.push(...r.faits);
    const vus = await releverLesCoups(supabase, ou, { combatId: scene.activeCombatId, agresseurId: scene.combatMinds?.agresseurId ?? null, coups: r.coups });
    const meurtres: HautFaitAEcrire[] = r.morts.map((m) => ({ kind: "meurtre", gravity: NATURES.meurtre.gravite, victimId: m.entityId, victimLabel: m.label, victimeTemoin: false }));
    if (meurtres.length > 0) {
      await ecrireHautsFaits(supabase, ou, meurtres);
      const ids = r.morts.map((m) => m.entityId);
      const date = sceneCalendarDate(scene.time.day, await getCalendar(supabase, p.ctx.worldId));
      const ecrire = await ecrivain(supabase, { ...p, fiches: await listBlocksByTypesForEntities(supabase, ids, ["character", "text"]), date });
      for (const id of ids) await ecrire(id, MORT_DE_VIEILLESSE, true);
      scene = { ...scene, present: scene.present.filter((x) => !ids.includes(x.entityId)) };
    }
    actes.push(...[...vus, ...meurtres].map((f) => ({ kind: f.kind, gravity: f.gravity, temoins: nombreDeTemoins(ou, f), victimId: f.victimId })));
  }
  if (vise) {
    const r = await ravagerLaVille(supabase, { ...p, scene, vise, ou });
    scene = r.scene;
    faits.push(...r.faits);
    actes.push(...r.actes);
  }
  return { scene, faits, actes };
}

// ——— La catastrophe ———

/** Au-delà, les gens et les lieux frappés le sont sans que leur page le dise. */
const PAGES_ECRITES = 24;

export async function ravagerLaVille(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; eventId: string; scene: SceneState; vise: DesastreVise; ou: ScenaDuHautFait },
): Promise<{ scene: SceneState; faits: string[]; actes: ActeVu[] }> {
  const { scene, vise } = p;
  const rien = { scene, faits: [], actes: [] };
  const worldId = p.ctx.worldId;
  const [carte, calendrier] = await Promise.all([lireLaCarte(supabase, worldId), getCalendar(supabase, worldId)]);
  const cityId = carte ? await pageDeLaVille(supabase, { worldId, userId: p.callerId, carte, siteId: vise.siteId }) : null;
  const quand = saisonDeLaSimulation(scene.time.day, calendrier);
  const [bloc] = cityId ? await listBlocksByTypeForEntities(supabase, [cityId], "settlement") : [];
  const page = zSettlementBlockData.safeParse(bloc?.data).data;
  if (!cityId || !page) return rien;
  const deja = scene.catastrophes?.[vise.siteId];
  const population = villeApresLaCatastrophe(page, deja).population;
  const desastre = desastreDuSort({ ...vise, population });
  if (!desastre) return rien;
  const graine = `${p.eventId}`;

  // Les lieux de la ville, puis les gens qu'on y connaît : ceux de la scène ont déjà joué leur sauvegarde.
  const lieux = (await listRelationsOfTypesToTargets(supabase, { worldId, relationTypes: ["part_of"], targetIds: [cityId] })).map((l) => l.source_entity_id);
  const liens = await listRelationsOfTypesToTargets(supabase, { worldId, relationTypes: ["located_in", "works_at"], targetIds: [cityId, ...lieux] });
  const ici = vise.ici;
  const epargnes = new Set([p.ctx.entityId, scene.locationId, ...(ici ? scene.present.map((x) => x.entityId) : []), ...(deja?.tombes ?? [])]);
  const tombes = [...new Set(liens.map((l) => l.source_entity_id))].filter((id) => !epargnes.has(id) && !lieux.includes(id) && estFrappe(graine, id, desastre.morts));
  const ruines = [...new Set(lieux)].filter((id) => !epargnes.has(id) && estFrappe(graine, id, desastre.lieux));
  const fiches = await listBlocksByTypesForEntities(supabase, [...tombes.slice(0, PAGES_ECRITES), ...ruines.slice(0, PAGES_ECRITES)], ["character", "text"]);
  const gens = (await listEntitiesByIds(supabase, tombes)).map((e) => e.id);
  const morts = tombes.filter((id) => gens.includes(id));

  const ecrire = await ecrivain(supabase, { ...p, fiches, date: sceneCalendarDate(scene.time.day, calendrier) });
  for (const id of morts.slice(0, PAGES_ECRITES)) await ecrire(id, mortDansLaCatastrophe(vise.type, vise.ville), true);
  for (const id of ruines.slice(0, PAGES_ECRITES)) await ecrire(id, lieuRavage(vise.type, vise.ville), false);

  // L'histoire du monde le vivra au pas annuel ; la ville, elle, le vit tout de suite.
  const vecue = noterLaCatastrophe(deja, { jour: scene.time.day, type: vise.type, population, desastre, tombes: morts });
  // Un calendrier sans année n'a pas d'histoire où la dater : la ville, elle, la subit quand même.
  const faitsQuiPesent = quand
    ? faitsDUneCatastrophe({ quand, siteId: vise.siteId, ville: vise.ville, type: vise.type, desastre }).reduce(cumuler, faitsEnAttente(scene.faitsQuiPesent ?? [], quand.annee - 2))
    : scene.faitsQuiPesent;
  const frappee: SceneState = { ...scene, faitsQuiPesent, catastrophes: { ...(scene.catastrophes ?? {}), [vise.siteId]: vecue } };
  const life = frappee.life;
  const apres = ici && life ? { ...frappee, life: { ...life, settlement: villeApresLaCatastrophe(life.settlement, vecue), workers: life.workers.filter((w) => !vecue.tombes.includes(w.entityId)) } } : frappee;

  // Qui l'a vu faire ? Sans témoin, la ville pleure ses morts sans savoir qui accuser.
  const titre = titreDeLaCatastrophe(vise.type, vise.ville, desastre.nombre);
  const fait: HautFaitAEcrire = { kind: "meurtre", gravity: "legendaire", victimId: null, victimeTemoin: false, phrase: `a ravagé ${vise.ville} d'un sort : ${gensMorts(desastre.nombre)}` };
  const ou = ici ? p.ou : { ...p.ou, placeId: cityId };
  if (desastre.nombre > 0) await ecrireHautsFaits(supabase, ou, [fait]);
  const actes: ActeVu[] = ici && desastre.nombre > 0 ? [{ kind: fait.kind, gravity: fait.gravity, temoins: nombreDeTemoins(ou, fait), victimId: null }] : [];
  const murs = ruines.length > 0 ? ` ${ruines.length > 1 ? `${ruines.length} lieux connus n'y sont` : "Un lieu connu n'y est"} plus que ruines.` : "";
  return { scene: apres, faits: [`${titre}.${murs} Des personnes que le personnage connaissait ont pu y mourir : ne nomme aucune victime.`], actes };
}
