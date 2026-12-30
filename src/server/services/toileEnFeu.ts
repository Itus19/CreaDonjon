import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Point } from "@/src/core/rules/geometry";
import { estObjetDeSort, objetDeSortDe } from "@/src/core/rules/targeting";
import { auFeuSurLePlan, caseLaPlusProche, PORTEE_DE_LA_FLAMME, casesExposees, feuxEteints, metLeFeuALaToile, marqueDeBrulure, MARQUE_BRULE, toileConsumee } from "@/src/core/rules/toileQuiBrule";
import { quadrillageDe } from "@/src/core/rules/zones";
import { zObstacles } from "@/src/core/rules/obstaclesDuCombat";
import { MARQUE_EFFONDREE, marqueDEffondrement, seEffondreAuTourDe, zoneAppuyee } from "@/src/core/rules/toileSansAppui";
import { typeDeDegatsFr } from "@/src/core/rules/legendaires";
import { flammesNuesPortees } from "@/src/core/rules/lumieres";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { depenserGesteSolo, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { deleteFeatureEffect } from "@/src/server/repos/activeEffects";
import { listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { endFormsAndSummons } from "@/src/server/services/combatForms";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { ancreDeLaZone, lireLesZones, posOf, type ScèneDesZones } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-195 (Toile d'araignée) — le feu sur une toile, côté serveur : poser les cases qui prennent feu, éteindre au
 * tour suivant de qui l'a allumé, et finir la toile quand tout a brûlé. Le calcul est pur (`toileQuiBrule.ts`) ; ici,
 * les marques s'écrivent sur l'objet du sort (le MJ directement, une joueuse par écriture signée).
 */

const etatsDe = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

/** Écrit les états d'un objet de sort : le MJ directement, une joueuse par écriture signée. */
export async function ecrireLesEtats(supabase: TypedClient, p: { campaignId: string; callerIsGm: boolean }, objetId: string, conditions: readonly string[]): Promise<void> {
  if (p.callerIsGm) await updateCombatParticipant(supabase, objetId, { conditions: [...conditions] as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "participant", id: objetId, conditions: [...conditions] }] });
}

/** L'objet de sort qui porte une zone (la ligne invoquée par le lanceur sous la clé du sort). */
function objetDeLaZone(scene: ScèneDesZones, lignes: readonly CombatParticipantRow[], instanceId: string): CombatParticipantRow | null {
  const e = scene.effets.find((x) => x.instanceId === instanceId);
  if (!e?.ruleKey) return null;
  const lanceur = scene.ligneDe(e.source) ?? scene.ligneDe(e.bearer);
  return lanceur ? objetDeSortDe(lignes, lanceur.id, e.ruleKey) : null;
}

/**
 * Le feu atteint ces points (`auFeu`, le centre de chaque case) : les cases de toile qu'il touche prennent feu pour
 * un round. `exposant` : la ligne de combat qui a mis le feu. Rend les phrases du journal.
 * Coût (QUOTAS) : rien sans objet de sort posé ; sinon une lecture des effets du combat, une écriture par toile prise.
 */
export async function exposerLesToilesAuFeu(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean; exposant: string; auFeu: (pt: Point) => boolean },
): Promise<{ phrases: string[]; etats: Map<string, string[]> }> {
  const etats = new Map<string, string[]>();
  if (!p.lignes.some((l) => estObjetDeSort(l) && posOf(l) !== null)) return { phrases: [], etats };
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combatId, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  const phrases: string[] = [];
  for (const z of scene.zones) {
    const q = quadrillageDe(z);
    const f = z.zone.flammable;
    if (!q || !f) continue;
    const prises = casesExposees(q, z.brulees ?? [], p.auFeu, p.exposant);
    if (prises.length === 0) continue;
    const objet = objetDeLaZone(scene, p.lignes, z.instanceId);
    if (!objet) continue;
    const apres = [...(etats.get(objet.id) ?? etatsDe(objet)), ...prises.map(marqueDeBrulure)];
    etats.set(objet.id, apres);
    await ecrireLesEtats(supabase, p, objet.id, apres);
    phrases.push(`${z.label} prend feu : ${prises.length} case${prises.length > 1 ? "s" : ""} de ${String(f.cell_m).replace(".", ",")} m brûle${prises.length > 1 ? "nt" : ""} pendant un round (dégâts de ${typeDeDegatsFr(f.damage.damage_type)} à qui y commence son tour), puis la toile n'y est plus`);
  }
  return { phrases, etats };
}

/**
 * Au début du tour de `ligne` : les feux qu'elle a allumés s'éteignent (un round a passé), la toile reste brûlée à
 * ces cases ; toute brûlée, son sort prend fin et son objet quitte le plan. Rend les phrases du journal.
 * Coût (QUOTAS) : rien sans feu allumé par elle (lu dans les états des lignes déjà lues) ; sinon une écriture par
 * toile, et la lecture des effets du combat seulement pour savoir si la toile est consumée.
 */
export async function eteindreLesFeuxDe(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combatId: string;
    lignes: readonly CombatParticipantRow[];
    pcEntityIds: ReadonlySet<string>;
    callerIsGm: boolean;
    ligneId: string;
    /**
     * La toile toute brûlée prend fin ici (`true`, défaut) ; `false` pendant le tour des PNJ du solo, qui tient ses
     * lignes en mémoire : elle finira au début du tour du personnage. `"toujours"` : vérifier même sans feu éteint.
     */
    finir?: boolean | "toujours";
  },
): Promise<{ phrases: string[]; etats: Map<string, string[]> }> {
  const suffixe = `:${p.ligneId}`;
  const objets = p.lignes.filter((l) => estObjetDeSort(l) && etatsDe(l).some((c) => c.startsWith(MARQUE_BRULE) && c.endsWith(suffixe)));
  const finir = p.finir ?? true;
  if (objets.length === 0 && finir !== "toujours") return { phrases: [], etats: new Map() };
  const phrases: string[] = [];
  const apres = new Map<string, string[]>();
  for (const objet of objets) {
    const { retirer, poser } = feuxEteints(etatsDe(objet), p.ligneId);
    const etats = [...etatsDe(objet).filter((c) => !retirer.includes(c)), ...poser];
    apres.set(objet.id, etats);
    await ecrireLesEtats(supabase, p, objet.id, etats);
    phrases.push(`Le feu s'éteint sur ${objet.label} : la toile a brûlé là`);
  }
  // Une toile toute brûlée n'est plus : son effet finit (la concentration aussi), son objet quitte le plan.
  if (finir === false) return { phrases, etats: apres };
  const lignes = p.lignes.map((l) => (apres.has(l.id) ? { ...l, conditions: apres.get(l.id)! as unknown as Json } : l));
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combatId, lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  for (const z of scene.zones) {
    const q = quadrillageDe(z);
    const brulees = z.brulees ?? [];
    if (!q || !toileConsumee(q, brulees) || brulees.some((b) => b.exposant !== null)) continue;
    const e = scene.effets.find((x) => x.instanceId === z.instanceId);
    if (!e) continue;
    if (p.callerIsGm) await deleteFeatureEffect(supabase, e.instanceId);
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "effect_remove", id: e.instanceId }] });
    const porteur = lignes.find((l) => porteurDeLaLigne(l, p.pcEntityIds) === e.bearer || `participant:${l.id}` === e.bearer);
    if (porteur && e.ruleKey) await endFormsAndSummons(supabase, { campaignId: p.campaignId, combatId: p.combatId, bearerParticipantId: porteur.id, sourceRuleKey: e.ruleKey, callerIsGm: p.callerIsGm });
    phrases.push(`${e.label} a entièrement brûlé : le sort prend fin`);
  }
  return { phrases, etats: apres };
}

/**
 * En solo, le sort de feu du personnage (`zone` : son aire, `null` pour un sort qui vise) sur sa cible : les toiles du
 * plan qu'il atteint prennent feu. Rend les faits. Coût (QUOTAS) : les lignes du combat (une lecture), pour un sort de
 * feu seulement ; le reste seulement si un objet de sort est posé.
 */
export async function feuDuPjSurLesToiles(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; pcEntityId: string; cibleId: string; zone: Parameters<typeof auFeuSurLePlan>[0] },
): Promise<string[]> {
  const lignes = await listCombatParticipants(supabase, p.combatId);
  if (!lignes.some((l) => estObjetDeSort(l) && posOf(l) !== null)) return [];
  const pj = lignes.find((l) => l.entity_id === p.pcEntityId);
  const cible = lignes.find((l) => `participant:${l.id}` === p.cibleId || l.id === p.cibleId || l.entity_id === p.cibleId);
  const auFeu = pj ? auFeuSurLePlan(p.zone, posOf(pj), cible ? posOf(cible) : null) : null;
  if (!pj || !auFeu) return [];
  const feu = await exposerLesToilesAuFeu(supabase, { campaignId: p.campaignId, combatId: p.combatId, lignes, pcEntityIds: new Set([p.pcEntityId]), callerIsGm: true, exposant: pj.id, auFeu });
  return feu.phrases.map((x) => `${x}.`);
}


/**
 * En solo, « je mets le feu à la toile » : une flamme nue en main (torche, lampe), et la case de toile la plus proche
 * à portée prend feu. Le geste coûte l'action (utiliser un objet). Rend `null` si la phrase ne parle pas de mettre le
 * feu à une toile, ou hors combat ; une phrase qu'on ne peut jouer ne coûte rien. Coût (QUOTAS) : la lecture du tour,
 * les effets du combat, puis l'écriture du budget et de la toile.
 */
export async function feuALaToileSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; text: string },
): Promise<{ geste: ActionCommuneJouee["geste"]; fait: string } | null> {
  if (!metLeFeuALaToile(p.text)) return null;
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!lu) return null;
  const nom = p.ctx.entityName;
  const tel = { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu };
  const pcEntityIds = new Set([p.ctx.entityId]);
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: lu.combatId, lignes: lu.lignes, pcEntityIds, callerIsGm: true });
  const toiles = scene.zones.flatMap((z) => {
    const q = quadrillageDe(z);
    return q ? [{ z, q }] : [];
  });
  if (toiles.length === 0) return null;
  if (flammesNuesPortees(p.ctx.activeEffects).length === 0) return { geste: tel, fait: `${nom} n'a pas de flamme nue en main (une torche allumée, une lampe) pour mettre le feu à la toile.` };
  const pos = posOf(lu.ligne);
  if (!pos) return { geste: tel, fait: `${nom} n'est pas sur le plan : le feu ne se pose pas sur la toile.` };
  const proches = toiles.flatMap(({ z, q }) => {
    const c = caseLaPlusProche(q, z.brulees ?? [], pos);
    return c && c.distance <= PORTEE_DE_LA_FLAMME ? [{ z, c }] : [];
  });
  const choisie = proches.sort((a, b) => a.c.distance - b.c.distance)[0];
  if (!choisie) return { geste: tel, fait: `${nom} est trop loin de la toile pour y porter sa flamme : il faut s'en approcher.` };
  const paye = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "action" }, attacksPerAction: p.ctx.sheet.attacksPerAction, callerId: p.callerId });
  if (paye && "interdit" in paye && paye.interdit) return { geste: paye, fait: `${nom} ne peut pas mettre le feu à la toile : ${paye.interdit}.` };
  const centre = choisie.c.centre;
  const feu = await exposerLesToilesAuFeu(supabase, { campaignId: p.campaignId, combatId: lu.combatId, lignes: lu.lignes, pcEntityIds, callerIsGm: true, exposant: lu.ligne.id, auFeu: (pt) => Math.abs(pt.x - centre.x) < 1e-6 && Math.abs(pt.y - centre.y) < 1e-6 });
  return { geste: paye ?? tel, fait: [`${nom} porte sa flamme à ${choisie.z.label}.`, ...feu.phrases.map((x) => `${x}.`)].join(" ") };
}

/** Le centre de la case de toile la plus proche de `pos` dans la zone `zoneId`, à portée de flamme ; `null` sinon. */
export function caseAEnflammer(scene: Pick<ScèneDesZones, "zones">, zoneId: string, pos: Point): { centre: Point; label: string } | null {
  const z = scene.zones.find((x) => x.instanceId === zoneId);
  const q = z ? quadrillageDe(z) : null;
  const c = z && q ? caseLaPlusProche(q, z.brulees ?? [], pos) : null;
  return z && c && c.distance <= PORTEE_DE_LA_FLAMME ? { centre: c.centre, label: z.label } : null;
}

/**
 * V4-195 (Toile d'araignée) — l'objet du sort vient d'être posé (ou déplacé) : une zone qui cherche un appui
 * (`needs_support`) et n'en trouve pas sur le plan (`zoneAppuyee`) s'effondre ; la marque sur l'objet dit que le sort
 * finira au début du prochain tour du lanceur. Reposée sur un appui, la marque part. Rend les phrases du journal.
 * Coût (QUOTAS) : rien sans zone qui cherche un appui ; sinon une écriture de l'objet quand sa marque change.
 */
export async function appuiDesZonesPosees(
  supabase: TypedClient,
  p: { campaignId: string; combat: Pick<CombatRow, "obstacles">; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean; objetId: string; scene: ScèneDesZones },
): Promise<string[]> {
  const objet = p.lignes.find((l) => l.id === p.objetId);
  if (!objet) return [];
  const lu = zObstacles.safeParse(p.combat.obstacles ?? []);
  const obstacles = lu.success ? lu.data : [];
  const phrases: string[] = [];
  for (const e of p.scene.effets) {
    if (!e.zone?.needs_support || ancreDeLaZone({ ...e, zone: e.zone }, p.lignes, p.pcEntityIds) !== p.objetId) continue;
    const posee = p.scene.zones.find((z) => z.instanceId === e.instanceId);
    const lanceur = p.scene.ligneDe(e.source) ?? p.scene.ligneDe(e.bearer);
    if (!posee?.centre || !lanceur) continue;
    const avant = etatsDe(objet);
    const sans = avant.filter((c) => !c.startsWith(MARQUE_EFFONDREE));
    const tient = zoneAppuyee({ centre: posee.centre, size: posee.zone.area.size }, obstacles);
    const apres = tient ? sans : [...sans, marqueDEffondrement(lanceur.id)];
    if (apres.length === avant.length && apres.every((c, i) => c === avant[i])) continue;
    await ecrireLesEtats(supabase, p, objet.id, apres);
    phrases.push(
      tient
        ? `${e.label} trouve un appui : elle tient`
        : `${e.label} ne trouve aucun appui (ni sol, ni mur, ni paroi) : elle s'effondre, et le sort prend fin au début du prochain tour de ${lanceur.label}`,
    );
  }
  return phrases;
}

/**
 * V4-195 (Toile d'araignée) — au début du tour de `ligneId` : la toile qu'elle a posée sans appui s'effondre, son
 * sort prend fin (la concentration aussi) et son objet quitte le plan. Rend les phrases du journal.
 * Coût (QUOTAS) : rien sans marque d'effondrement à son nom (lue dans les lignes déjà lues) ; sinon la lecture des
 * effets du combat et une écriture par toile.
 */
export async function effondrerLesZonesDe(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean; ligneId: string },
): Promise<string[]> {
  const objets = p.lignes.filter((l) => estObjetDeSort(l) && seEffondreAuTourDe(etatsDe(l), p.ligneId));
  if (objets.length === 0) return [];
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combatId, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  const lanceur = p.lignes.find((l) => l.id === p.ligneId);
  const phrases: string[] = [];
  for (const objet of objets) {
    for (const e of scene.effets) {
      if (!e.zone?.needs_support || ancreDeLaZone({ ...e, zone: e.zone }, p.lignes, p.pcEntityIds) !== objet.id) continue;
      if (p.callerIsGm) await deleteFeatureEffect(supabase, e.instanceId);
      else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "effect_remove", id: e.instanceId }] });
      if (lanceur && e.ruleKey) await endFormsAndSummons(supabase, { campaignId: p.campaignId, combatId: p.combatId, bearerParticipantId: lanceur.id, sourceRuleKey: e.ruleKey, callerIsGm: p.callerIsGm });
      phrases.push(`${e.label} s'effondre faute d'appui : le sort prend fin`);
    }
  }
  return phrases;
}
