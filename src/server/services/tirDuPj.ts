import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { AdvantageState } from "@/src/core/rules/action";
import { cleDeMunition, desavantageSousLEau, munitionsTireesDesUsages, sansMunitionsTirees, porteeDuTir, porteeEnMetres, rendreLesMunitions, retirerUneMunition, tirALaTable, tirLanceDemande } from "@/src/core/rules/armesEtArmures";
import { cleDEtat } from "@/src/core/rules/etats";
import { CONTACT_METRES, distance, type Point } from "@/src/core/rules/geometry";
import { distanceDeZone } from "@/src/core/rules/reactionsAuxEvenements";
import type { SceneState } from "@/src/core/rules/scene";
import { RAISON_DU_VENT_FORT, ventFortSurLaScene } from "@/src/core/rules/milieu";
import { updateBlockWithVersionCheck } from "@/src/server/repos/blocks";
import { getCombatParticipantById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { armeDuPersonnage, itemLabel, type CharacterActionContext } from "@/src/server/services/characterActions";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { modifierLeSac } from "@/src/server/services/inventoryActions";
import { coupHorsDAllonge } from "@/src/server/services/allongeDuPj";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-93 — le tir du personnage solo : la portée de son arme (désavantage à
 * longue portée, refus au-delà, désavantage au contact d'un ennemi) et ses
 * munitions (une de moins par tir, la moitié rendue après le combat). Le
 * moteur tranche, les dés viennent du serveur (règle 8) ; le journal dit le
 * verdict en mots, l'IA le raconte (ADR 0148).
 *
 * La distance : sur le plan, celle des deux jetons ; sans plan, la zone de la
 * cible vis-à-vis du personnage (contact 1,5 m, proche 9 m, loin 30 m), comme
 * le Contresort des PNJ. Ni l'un ni l'autre : seul le contact compte.
 *
 * Coût (docs/QUOTAS.md) : rien pour une arme de corps à corps qu'on ne lance
 * pas ; sinon la scène, et en combat les lignes du combat (une lecture
 * chacune) ; une écriture du sac et une de la scène par munition tirée.
 */

const pos = (l: Pick<CombatParticipantRow, "pos_x" | "pos_y">): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
const neutralise = (l: CombatParticipantRow) => (Array.isArray(l.conditions) ? l.conditions : []).some((c) => typeof c === "string" && ["unconscious", "incapacitated", "paralyzed", "petrified", "stunned"].includes(cleDEtat(c)));

export type TirALaPose =
  | { refus: "beyond_range"; fait: string }
  | { refus: "beyond_reach"; fait: string }
  | { refus: "no_ammunition"; fait: string }
  | { avantage: AdvantageState; notes: string[]; rateDOffice: boolean; munition: { ligne: string; cle: string; label: string } | null; /** Faux : une attaque au corps à corps (sous l'eau). */ estUnTir: boolean; /** V4-189 : une arme lancée, qui restera au sol. */ lancee?: true };

/** La ligne du sac qui fournit la munition de cette arme, la plus remplie ; `null` : aucune. */
function ligneDeMunition(ctx: Pick<CharacterActionContext, "inventoryData">, cle: string): { id: string; qty: number } | null {
  const lignes = (ctx.inventoryData?.items ?? []).filter((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === cle && i.qty > 0);
  return lignes.sort((a, b) => b.qty - a.qty)[0] ?? null;
}

/** La clé de fiche de l'objet du sac (arme du ruleset), ou `null`. */
function cleDeLObjet(ctx: Pick<CharacterActionContext, "inventoryData">, itemId: string): string | null {
  const item = ctx.inventoryData?.items.find((i) => i.id === itemId);
  return item && "ref" in item && item.ref.kind === "rule" ? item.ref.key : null;
}

/**
 * À la pose d'une attaque d'arme : le verdict de portée et la munition à
 * tirer. `null` : ce n'est pas un tir (une arme de corps à corps qu'on ne
 * lance pas), rien ne change.
 */
export async function tirALaPose(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; entityId: string; itemId: string; targetId: string | null; text: string },
): Promise<TirALaPose | null> {
  const tenue = armeDuPersonnage(p.ctx, p.itemId);
  if ("error" in tenue) return null;
  const arme = tenue.weapon;
  const lance = !arme.isRanged && arme.properties.includes("thrown") && tirLanceDemande(p.text);
  if (!arme.isRanged && !lance) {
    // Au corps à corps, seul le combat sous l'eau change l'attaque (la scène le sait : le souffle du personnage).
    const scene = await getSceneState(supabase, p.campaignId);
    // V4-197 : en combat sur le plan, l'allonge de l'arme (Rossée de racines : 3 m de plus, c'est son tour).
    if (scene?.activeCombatId && p.targetId) {
      const tour = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.entityId });
      const cible = tour ? (p.targetId.startsWith("participant:") ? tour.lignes.find((l) => l.id === p.targetId!.slice("participant:".length)) : tour.lignes.find((l) => l.entity_id === p.targetId!.slice("entity:".length))) : undefined;
      const hors = tour && cible ? await coupHorsDAllonge(supabase, { ctx: p.ctx, itemId: p.itemId, attaquant: tour.ligne, cible, sonTour: true }) : null;
      if (hors) return hors;
    }
    if (!scene?.sousLEau?.[p.entityId]) return null;
    const gene = desavantageSousLEau({ vitesseDeNage: p.ctx.sheet.speeds.swim?.value ?? 0, typeDeDegats: arme.damageType });
    return gene ? { avantage: "disadvantage", notes: ["désavantage : sous l'eau, sans vitesse de nage ni arme perforante"], rateDOffice: false, munition: null, estUnTir: false } : null;
  }

  // Les munitions d'abord : sans elles, pas de tir (la fiche de l'arme dit laquelle, sinon le SRD).
  const cleArme = cleDeLObjet(p.ctx, p.itemId);
  const cleMun = arme.isRanged && cleArme ? cleDeMunition(cleArme, arme.properties, undefined) : null;
  let munition: { ligne: string; cle: string; label: string } | null = null;
  if (cleMun) {
    const ligne = ligneDeMunition(p.ctx, cleMun);
    const nom = p.ctx.ruleNameByKey[cleMun] ?? cleMun;
    if (!ligne) return { refus: "no_ammunition", fait: `${p.ctx.entityName} n'a plus de munitions (${nom}) pour ${tenue.label}.` };
    const item = p.ctx.inventoryData!.items.find((i) => i.id === ligne.id)!;
    munition = { ligne: ligne.id, cle: cleMun, label: itemLabel(item, p.ctx.ruleNameByKey) || nom };
  }

  // Sans portée connue (une arme maison sans portée), le tir part sans verdict de distance.
  const scene = await getSceneState(supabase, p.campaignId);
  const { distanceM, ennemiAuContact } = await distancesDuTir(supabase, { scene, campaignId: p.campaignId, entityId: p.entityId, targetId: p.targetId });
  // V4-92 : un vent fort là où se tient le personnage donne le désavantage au tir.
  const ventFort = ventFortSurLaScene(scene, p.entityId);
  if (!arme.range) {
    const gene = [...(ennemiAuContact ? ["un ennemi au contact"] : []), ...(ventFort ? [RAISON_DU_VENT_FORT] : [])];
    return { avantage: gene.length > 0 ? "disadvantage" : "normal", notes: gene.length > 0 ? [`désavantage : ${gene.join(", ")}`] : [], rateDOffice: false, munition, estUnTir: true, ...(lance ? { lancee: true as const } : {}) };
  }
  const portee = porteeEnMetres(arme.range);
  const verdict = porteeDuTir({ distanceM, portee, ennemiAuContact, sousLEau: scene?.sousLEau?.[p.entityId] !== undefined, ventFort });
  if (verdict.refus) {
    return { refus: "beyond_range", fait: `La cible est à ${Math.round(distanceM ?? 0)} m, au-delà de la portée de ${tenue.label} (${portee.longue ?? portee.normale} m).` };
  }
  const notes = verdict.desavantages.length > 0 ? [`désavantage : ${verdict.desavantages.join(", ")}`] : [];
  if (lance) notes.unshift("lancée");
  return { avantage: verdict.desavantages.length > 0 ? "disadvantage" : "normal", notes, rateDOffice: verdict.rateDOffice, munition, estUnTir: true, ...(lance ? { lancee: true as const } : {}) };
}

/** La distance du personnage à sa cible, et s'il a un ennemi debout à son contact. */
async function distancesDuTir(
  supabase: TypedClient,
  p: { scene: SceneState | null; campaignId: string; entityId: string; targetId: string | null },
): Promise<{ distanceM: number | null; ennemiAuContact: boolean }> {
  const tour = p.scene?.activeCombatId ? await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.entityId }) : null;
  const zoneDe = (entityId: string | null) => (entityId ? (p.scene?.present.find((x) => x.entityId === entityId)?.zone ?? null) : null);
  let cibleLigne: CombatParticipantRow | null = null;
  let cibleEntite: string | null = null;
  if (p.targetId?.startsWith("participant:")) {
    const id = p.targetId.slice("participant:".length);
    cibleLigne = tour?.lignes.find((l) => l.id === id) ?? (await getCombatParticipantById(supabase, id));
    cibleEntite = cibleLigne?.entity_id ?? null;
  } else if (p.targetId?.startsWith("entity:")) {
    cibleEntite = p.targetId.slice("entity:".length);
    cibleLigne = tour?.lignes.find((l) => l.entity_id === cibleEntite) ?? null;
  }
  const a = tour ? pos(tour.ligne) : null;
  const b = cibleLigne ? pos(cibleLigne) : null;
  const distanceM = a && b ? distance(a, b) : distanceDeZone(zoneDe(cibleEntite));
  let ennemiAuContact = false;
  if (tour) {
    const ennemis = tour.lignes.filter((l) => l.id !== tour.ligne.id && l.is_ally !== tour.ligne.is_ally && (l.hp_current ?? 1) > 0 && !neutralise(l));
    ennemiAuContact = ennemis.some((e) => {
      const pe = pos(e);
      return a && pe ? distance(a, pe) <= CONTACT_METRES + 1e-6 : zoneDe(e.entity_id) === "engaged";
    });
  }
  return { distanceM, ennemiAuContact };
}

/**
 * Le tir est parti (le dé a roulé) : une munition quitte le sac, et la scène
 * retient, en combat, qu'elle a été tirée (la moitié reviendra). Rend le fait
 * du journal et le sac d'avant, pour « Annuler ce tour ».
 */
export async function tirerUneMunition(
  supabase: TypedClient,
  p: {
    ctx: CharacterActionContext;
    campaignId: string;
    callerId: string;
    munition: { ligne: string; cle: string; label: string };
  },
): Promise<{ fait: string | null; tiree: boolean; inventaireAvant: CharacterActionContext["inventoryData"]; sceneAvant: SceneState | null }> {
  const row = p.ctx.inventoryBlockRow;
  const avant = p.ctx.inventoryData;
  const scene = await getSceneState(supabase, p.campaignId);
  const apres = avant ? retirerUneMunition(avant, p.munition.ligne) : null;
  if (!row || !avant || !apres) return { fait: null, tiree: false, inventaireAvant: avant, sceneAvant: scene };
  const ecrit = await updateBlockWithVersionCheck(supabase, {
    id: row.id,
    expectedVersion: row.version,
    display: row.display,
    data: apres as unknown as Json,
    visibilityLevel: row.visibility_level,
    visibilityScopeId: row.visibility_scope_id,
  });
  if (!ecrit) {
    console.error("V4-93 : le sac a changé entre-temps, la munition tirée n'est pas retirée", p.ctx.entityId, p.munition.ligne);
    return { fait: `Le sac a changé entre-temps : une munition (${p.munition.label}) est à retirer à la main.`, tiree: false, inventaireAvant: avant, sceneAvant: scene };
  }
  const reste = apres.items.find((i) => i.id === p.munition.ligne)?.qty ?? 0;
  if (scene?.activeCombatId) {
    const duPj = scene.munitionsTirees?.[p.ctx.entityId] ?? {};
    const deja = duPj[p.munition.ligne]?.nombre ?? 0;
    await putSceneState(supabase, {
      campaignId: p.campaignId,
      state: { ...scene, munitionsTirees: { ...(scene.munitionsTirees ?? {}), [p.ctx.entityId]: { ...duPj, [p.munition.ligne]: { cle: p.munition.cle, nombre: deja + 1, label: p.munition.label } } } },
      updatedBy: p.callerId,
    });
  }
  return { fait: `Une munition tirée (${p.munition.label}) : ${reste === 0 ? "plus aucune" : `il en reste ${reste}`}.`, tiree: true, inventaireAvant: avant, sceneAvant: scene };
}

/**
 * Le combat est fini : la moitié des munitions tirées revient au sac de
 * chaque tireur (une minute à les ramasser, comptée dans le temps du combat),
 * et la scène les oublie. Rend les faits du journal. Coût : une lecture de la
 * scène ; s'il y a eu des tirs, une écriture du sac par tireur et une de la scène.
 */
export async function rendreLesMunitionsTirees(supabase: TypedClient, p: { campaignId: string; callerId: string }): Promise<string[]> {
  const scene = await getSceneState(supabase, p.campaignId);
  const tirees = scene?.munitionsTirees;
  if (!scene || !tirees || Object.keys(tirees).length === 0) return [];
  const faits = await rendreAuxTireurs(supabase, { tirees, callerId: p.callerId });
  const { munitionsTirees: _oubliees, ...reste } = scene;
  void _oubliees;
  await putSceneState(supabase, { campaignId: p.campaignId, state: reste, updatedBy: p.callerId });
  return faits;
}

/**
 * V4-189 — le MJ termine le combat de la table : la moitié des munitions tirées au jet ciblé (comptées sur la ligne du
 * tireur, `munitionsTireesDesUsages`) revient à son sac. Coût : une lecture des lignes ; une écriture du sac par tireur.
 */
export async function rendreLesMunitionsDeLaTable(supabase: TypedClient, p: { combatId: string; callerId: string }): Promise<string[]> {
  const tireurs = (await listCombatParticipants(supabase, p.combatId)).flatMap((l) => {
    const parLigne = munitionsTireesDesUsages(l.resources_used);
    return l.entity_id && Object.keys(parLigne).length > 0 ? [{ ligne: l, entityId: l.entity_id, parLigne }] : [];
  });
  if (tireurs.length === 0) return [];
  const faits = await rendreAuxTireurs(supabase, { tirees: Object.fromEntries(tireurs.map((t) => [t.entityId, t.parLigne])), callerId: p.callerId });
  // Rendues une fois : un combat rouvert puis terminé encore ne les rend pas deux fois.
  for (const t of tireurs) await updateCombatParticipant(supabase, t.ligne.id, { resourcesUsed: sansMunitionsTirees(t.ligne.resources_used) });
  return faits;
}

/**
 * La moitié des munitions tirées revient au sac de chaque tireur (par entité, puis par ligne du sac). Partagé par
 * le solo (la scène les retient) et la table (V4-189 : les usages des lignes du combat). Une écriture du sac par tireur.
 */
export async function rendreAuxTireurs(
  supabase: TypedClient,
  p: { tirees: Readonly<Record<string, Readonly<Record<string, { cle: string; nombre: number; label?: string }>>>>; callerId: string },
): Promise<string[]> {
  const faits: string[] = [];
  for (const [entityId, parLigne] of Object.entries(p.tirees)) {
    if (Object.keys(parLigne).length === 0) continue;
    let rendues: ReturnType<typeof rendreLesMunitions>["rendues"] = [];
    const noms = new Map(Object.values(parLigne).flatMap((t) => (t.label ? [[t.cle, t.label] as const] : [])));
    const ecrit = await modifierLeSac(supabase, {
      entityId,
      actorUserId: p.callerId,
      changer: (inv) => {
        const r = rendreLesMunitions(inv, parLigne, () => crypto.randomUUID());
        rendues = r.rendues;
        return r.inventaire;
      },
    });
    if (ecrit && "error" in ecrit) {
      console.error("V4-93 : munitions non rendues après le combat", entityId, ecrit.error);
      faits.push("Les munitions ramassées après le combat n'ont pas pu revenir au sac : à ajouter à la main.");
      continue;
    }
    for (const r of rendues.filter((x) => x.tirees > 0)) {
      const nom = noms.get(r.cle);
      faits.push(`Après le combat, ${r.rendues} munition${r.rendues > 1 ? "s" : ""} sur ${r.tirees} tirée${r.tirees > 1 ? "s" : ""} se retrouve${r.rendues > 1 ? "nt" : ""}${nom ? ` (${nom})` : ""}.`);
    }
  }
  return faits;
}

/**
 * V4-189 (esquisse A de l'auteur) — le tir d'un personnage à la table : sur le plan, la distance des deux jetons et
 * un ennemi debout au contact du tireur ; au-delà de la longue portée, refusé ; sans munition, refusé. Rien n'est lu :
 * la fiche et les lignes du combat sont déjà là. `null` : un coup au contact, rien ne change.
 */
export function tirDuPjALaTable(p: {
  ctx: CharacterActionContext;
  itemId: string;
  attaquant: CombatParticipantRow | undefined;
  cible: CombatParticipantRow;
  lignes: readonly CombatParticipantRow[];
}): TirALaPose | null {
  const tenue = armeDuPersonnage(p.ctx, p.itemId);
  if ("error" in tenue) return null;
  const a = p.attaquant ? pos(p.attaquant) : null;
  const b = pos(p.cible);
  const distanceM = a && b ? distance(a, b) : null;
  const attaquant = p.attaquant;
  const ennemiAuContact =
    attaquant !== undefined &&
    a !== null &&
    p.lignes.some((l) => {
      const pe = pos(l);
      return l.id !== attaquant.id && l.is_ally !== attaquant.is_ally && (l.hp_current ?? 1) > 0 && !neutralise(l) && pe !== null && distance(a, pe) <= CONTACT_METRES + 1e-6;
    });
  const tir = tirALaTable({ arme: tenue.weapon, distanceM, ennemiAuContact });
  if (!tir) return null;
  const cleArme = cleDeLObjet(p.ctx, p.itemId);
  const cleMun = tenue.weapon.isRanged && cleArme ? cleDeMunition(cleArme, tenue.weapon.properties, undefined) : null;
  let munition: { ligne: string; cle: string; label: string } | null = null;
  if (cleMun) {
    const ligne = ligneDeMunition(p.ctx, cleMun);
    const nom = p.ctx.ruleNameByKey[cleMun] ?? cleMun;
    if (!ligne) return { refus: "no_ammunition", fait: `${p.ctx.entityName} n'a plus de munitions (${nom}) pour ${tenue.label}.` };
    const item = p.ctx.inventoryData!.items.find((i) => i.id === ligne.id)!;
    munition = { ligne: ligne.id, cle: cleMun, label: itemLabel(item, p.ctx.ruleNameByKey) || nom };
  }
  if (tir.verdict.refus && tir.portee) {
    return { refus: "beyond_range", fait: `${p.cible.label} est à ${Math.round(distanceM ?? 0)} m, au-delà de la portée de ${tenue.label} (${tir.portee.longue ?? tir.portee.normale} m).` };
  }
  const notes = tir.verdict.desavantages.length > 0 ? [`désavantage : ${tir.verdict.desavantages.join(", ")}`] : [];
  if (tir.lancee) notes.unshift("lancée");
  return { avantage: notes.some((n) => n.startsWith("désavantage")) ? "disadvantage" : "normal", notes, rateDOffice: tir.verdict.rateDOffice, munition, estUnTir: true, ...(tir.lancee ? { lancee: true as const } : {}) };
}
