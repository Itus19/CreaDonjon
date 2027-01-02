import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { payerLeSortConnu } from "@/src/server/services/magieDuMonde";
import { DECLENCHEUR_FR, lireSeTenirPret, poserPreparation, type Preparation, type SeTenirPretLu } from "@/src/core/rules/actionPreparee";
import type { SceneState } from "@/src/core/rules/scene";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { SE_TENIR_PRET_FR } from "@/src/i18n/fr";
import { listCombatParticipants, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { castSpell, resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { breakConcentration, setConcentration } from "@/src/server/services/concentration";
import { depenserReaction } from "@/src/server/services/opportunite";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";
import { castSoloSpell, loadSpellBook } from "@/src/server/services/soloSpells";
import { depenserGesteSolo } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-67 — Se tenir prêt en solo. Trois temps :
 *
 * 1. LIRE (`seTenirPretEnCombat`, la route) : la phrase est-elle un « je me
 *    tiens prêt à… », pendant un combat ? Lexique fermé, aucun modèle.
 * 2. PRÉPARER (`preparerSolo`, la boucle du tour) : l'action du tour se paie ;
 *    un sort préparé dépense son emplacement et prend la concentration (SRD
 *    2024), même s'il n'est pas de concentration ; la préparation va dans la
 *    scène (`actionsPreparees`).
 * 3. DÉCLENCHER (`declencherPreparationDuPj`, le tour des PNJ) : le moteur
 *    surveille, et au déclencheur joue l'action avec la réaction du
 *    personnage. Le recul se joue dans le tour des PNJ, qui tient le plan.
 *
 * Le moteur décide de tout (règle 8) ; le récit raconte les faits rendus.
 */

/** Les genres de sort qu'une action préparée sait libérer contre celui qui la déclenche. */
const GENRES_PREPARABLES = new Set(["attack", "save", "damage", "described"]);

/** La phrase est-elle Se tenir prêt, en combat ? La scène n'est lue que si elle y ressemble. */
export async function seTenirPretEnCombat(supabase: TypedClient, params: { campaignId: string; text: string }): Promise<boolean> {
  if (!lireSeTenirPret(params.text, SE_TENIR_PRET_FR)) return false;
  const scene = await getSceneState(supabase, params.campaignId);
  return scene?.activeCombatId !== null && scene?.activeCombatId !== undefined;
}

export interface PreparationJouee {
  geste: NonNullable<Awaited<ReturnType<typeof depenserGesteSolo>>>;
  fait: string;
  /** La scène avec la préparation posée (rien de changé quand elle est refusée). */
  scene: SceneState;
}

const LIBELLE_ACTION: Record<SeTenirPretLu["action"], string> = { attaque: "une attaque", recul: "un recul", sort: "un sort" };

/**
 * Préparer : l'action du tour (un geste, V4-64), puis la préparation dans la
 * scène. Un sort : connu, d'une action d'incantation, d'un genre que le moteur
 * sait libérer, un emplacement libre à son niveau ; refusé sinon, sans rien
 * dépenser. `null` : pas Se tenir prêt, ou le personnage n'est pas au combat.
 *
 * Coût (docs/QUOTAS.md) : le compte du tour (le combat, ses lignes, une
 * écriture de la ligne) ; pour un sort, l'état de jeu, le grimoire (une
 * résolution groupée), l'emplacement et la concentration (deux écritures de
 * l'état de jeu).
 */
export async function preparerSolo(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; callerId: string; text: string; scene: SceneState; ctx: CharacterActionContext; locale: Locale }
): Promise<PreparationJouee | null> {
  const qui = params.ctx.entityName;
  const sansSort = lireSeTenirPret(params.text, SE_TENIR_PRET_FR);
  if (!sansSort || !params.scene.activeCombatId) return null;
  // Le grimoire seulement s'il pourrait servir : un verbe d'incantation, ou un lanceur de sorts.
  const etat = params.ctx.sheet.spellcasting || params.ctx.competences?.magie || params.ctx.sheet.grantedSpells.length > 0 ? await getEntityRuntimeState(supabase, params.entityId, params.campaignId) : null;
  const sorts = etat ? await loadSpellBook(supabase, { ctx: params.ctx, locale: params.locale, state: etat }) : [];
  const lu = lireSeTenirPret(params.text, SE_TENIR_PRET_FR, sorts) ?? sansSort;

  const sort = lu.action === "sort" ? sorts.find((s) => s.key === lu.sortKey) : undefined;
  if (lu.action === "sort") {
    const refus = !sort
      ? "aucun sort connu de ce nom"
      : sort.cost !== "action"
        ? `${sort.label} ne se lance pas en une action`
        : !GENRES_PREPARABLES.has(sort.genre)
          ? `le moteur ne sait pas encore libérer ${sort.label} sur un déclencheur`
          : sort.points && (sort.points.hors !== undefined || sort.points.reste < sort.points.cout)
            ? sort.points.hors !== undefined ? `${sort.label} dépasse de trop loin ce que le personnage maîtrise` : `il ne reste pas assez de ${sort.points.pret === "foi" ? "Faveur" : sort.points.pret === "pacte" ? "crédit" : "points de magie"} pour ${sort.label}`
          : !sort.points && sort.level > 0 && !sort.slots.some((c) => c.remaining > 0)
            ? `plus aucun emplacement pour ${sort.label}`
            : null;
    if (refus) {
      const lu0 = await depenserGesteSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, cout: { kind: "none" }, attacksPerAction: params.ctx.sheet.attacksPerAction });
      if (!lu0) return null;
      return { geste: lu0, fait: `${qui} veut se tenir prêt à lancer un sort, mais ${refus} : rien n'est préparé.`, scene: params.scene };
    }
  }

  const geste = await depenserGesteSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, cout: { kind: "action" }, attacksPerAction: params.ctx.sheet.attacksPerAction, callerId: params.callerId });
  if (!geste) return null;
  if (geste.interdit) return { geste, fait: `${qui} ne peut pas prendre l'action Se tenir prêt (${geste.interdit}).`, scene: params.scene };

  let slotLevel: number | undefined;
  let avant = "";
  if (sort) {
    // L'emplacement le plus bas qui reste ; un sort mineur n'en prend aucun.
    slotLevel = sort.level === 0 ? 0 : (sort.slots.filter((c) => c.remaining > 0 && c.level >= sort.level).map((c) => c.level).sort((a, b) => a - b)[0] ?? sort.level);
    const niveau = slotLevel;
    // V5-32 : la magie du monde se paie en points, à la préparation comme au lancer ; forcée, elle peut se briser là.
    const enPoints = sort.points ? await payerLeSortConnu(supabase, { ctx: params.ctx, campaignId: params.campaignId, callerId: params.callerId, cle: sort.key, nom: sort.label, moteur: MOTEUR_DES_AFFLICTIONS }) : null;
    if (enPoints && !enPoints.part) return { geste, fait: enPoints.faits.join(" "), scene: params.scene };
    if (enPoints) avant = `${enPoints.faits.join(" ")} `;
    const paye = enPoints ? {} : await castSpell(supabase, { entityId: params.entityId, campaignId: params.campaignId, spellKey: sort.key, slotLevel: niveau, critical: false, rollDamage: false, actorUserId: params.callerId, locale: params.locale });
    if ("error" in paye) return { geste, fait: `${qui} ne parvient pas à préparer ${sort.label} (${paye.error === "no_slot_available" ? "plus d'emplacement" : "sort indisponible"}).`, scene: params.scene };
    // La magie est tenue par la concentration jusqu'au déclenchement (elle remplace celle d'avant).
    await setConcentration(supabase, { entityId: params.entityId, campaignId: params.campaignId, incoming: { spell_key: sort.key, label: labelPrepare(sort.label) }, actorUserId: params.callerId });
  }

  const prep: Preparation = {
    combatId: params.scene.activeCombatId,
    participantId: geste.lu.ligne.id,
    declencheur: lu.declencheur,
    action: lu.action,
    // Le tampon du tour est « round:rang » (`ownTurnStamp`).
    round: Number(geste.lu.stamp.split(":")[0]) || 0,
    ...(sort ? { sortKey: sort.key, sortLabel: sort.label, slotLevel } : {}),
  };
  const quoi = sort ? `${sort.label}${slotLevel && slotLevel > 0 && !sort.points ? ` (emplacement de niveau ${slotLevel} dépensé, tenu par sa concentration)` : " (tenu par sa concentration)"}` : LIBELLE_ACTION[lu.action];
  const defaut = lu.declencheur === "approche" && !lu.declencheurDit ? " (aucun déclencheur nommé : l'approche d'un ennemi)" : "";
  const hors = geste.over ? " (son action est déjà dépensée ce tour-ci)" : "";
  return {
    geste,
    fait: `${avant}${qui} tient une action prête${hors} : ${quoi}, ${DECLENCHEUR_FR[lu.declencheur]}${defaut}. L'action est perdue au début de son prochain tour si rien ne vient.`,
    scene: { ...params.scene, actionsPreparees: poserPreparation(params.scene.actionsPreparees, prep) },
  };
}

/** Le libellé de la concentration d'un sort préparé (« Projectile magique (préparé) »). */
export function labelPrepare(nom: string): string {
  return `${nom} (préparé)`;
}

/**
 * Le sort préparé tient-il encore ? La concentration du personnage est
 * toujours celle de la préparation (un coup ou un autre sort l'aurait rompue).
 */
export async function sortEncoreTenu(supabase: TypedClient, p: { entityId: string; campaignId: string; prep: Preparation }): Promise<boolean> {
  const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  return etat.concentration?.spell_key === p.prep.sortKey && etat.concentration?.label === labelPrepare(p.prep.sortLabel ?? "");
}

/**
 * Le début du tour du personnage : l'action préparée qui ne s'est pas
 * déclenchée est perdue ; un sort préparé relâche sa concentration (son
 * emplacement reste dépensé).
 */
export async function perdrePreparationDuPj(supabase: TypedClient, p: { entityId: string; campaignId: string; callerId: string; label: string; prep: Preparation }): Promise<string> {
  if (p.prep.action === "sort" && (await sortEncoreTenu(supabase, p))) {
    await breakConcentration(supabase, { entityId: p.entityId, campaignId: p.campaignId, actorUserId: p.callerId });
    return `Rien n'est venu : ${p.label} relâche ${p.prep.sortLabel ?? "son sort"}, perdu avec son emplacement.`;
  }
  return `Rien n'est venu : l'action que ${p.label} tenait prête est perdue.`;
}

/**
 * Déclencher l'attaque ou le sort préparé contre `cible`, avec la réaction du
 * personnage (datée sur sa ligne). Rend les faits et les effets à appliquer
 * (le tour des PNJ les passe au cœur commun avec les siens). `aDistance` : la
 * cible est hors d'allonge (une arme à distance seulement).
 *
 * Coût : la réaction (une écriture), puis l'attaque (la fiche, deux jets
 * enregistrés) ou le sort (l'état de jeu, le grimoire, la partie, ses jets).
 */
export async function declencherPreparationDuPj(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; locale: Locale; combat: CombatRow; pj: CombatParticipantRow & { entity_id: string }; cible: CombatParticipantRow; prep: Preparation; aDistance: boolean }
): Promise<{ faits: string[]; effets: ResolvedEffect[]; joue: boolean }> {
  if (p.prep.action === "attaque") {
    const coup = await jetAuPassageDuPj(supabase, { callerId: p.callerId, campaignId: p.campaignId, locale: p.locale, entityId: p.pj.entity_id, label: p.pj.label, cible: { label: p.cible.label, ac: p.cible.ac }, preparee: { distance: p.aDistance } });
    if (coup.sansArme) return { faits: [coup.phrase], effets: [], joue: false };
    await depenserReaction(supabase, p.pj, p.combat, p.callerId);
    return { faits: [coup.phrase], effets: coup.degats > 0 ? [{ action: "deal_damage", who: `participant:${p.cible.id}`, amount: coup.degats }] : [], joue: true };
  }
  if (p.prep.action !== "sort" || !p.prep.sortKey) return { faits: [], effets: [], joue: false };

  if (!(await sortEncoreTenu(supabase, { entityId: p.pj.entity_id, campaignId: p.campaignId, prep: p.prep }))) {
    return { faits: [`${p.prep.sortLabel ?? "Le sort préparé"} s'est dissipé avec la concentration de ${p.pj.label} : rien ne part.`], effets: [], joue: true };
  }
  await depenserReaction(supabase, p.pj, p.combat, p.callerId);
  // La concentration de la préparation se relâche ; un sort de concentration la reprend en partant (`castSpell`).
  await breakConcentration(supabase, { entityId: p.pj.entity_id, campaignId: p.campaignId, actorUserId: p.callerId });
  const [campagne, ctx] = await Promise.all([getCampaignById(supabase, p.campaignId), resolveCharacterActionContext(supabase, p.pj.entity_id, p.campaignId, p.locale)]);
  if (!campagne || !ctx) throw new Error(`Sort préparé impossible à libérer : partie ou fiche introuvable (${p.pj.entity_id})`);
  const sorts = await loadSpellBook(supabase, { ctx, locale: p.locale, state: await getEntityRuntimeState(supabase, p.pj.entity_id, p.campaignId) });
  const cible = { id: `participant:${p.cible.id}`, label: p.cible.label, ac: p.cible.ac, hpCurrent: p.cible.hp_current, source: "combat" as const };
  // V4-120 : un sort de zone préparé prend, sur le plan, tous ceux que sa zone couvre (alliés compris), comme au tour du joueur.
  const zone = sorts.find((s) => s.key === p.prep.sortKey)?.area ?? null;
  const presents = zone
    ? (await listCombatParticipants(supabase, p.combat.id))
        .filter((l) => l.id !== p.pj.id && l.entity_id !== p.pj.entity_id)
        .map((l) => ({ id: `participant:${l.id}`, label: l.label, ac: l.ac, hpCurrent: l.hp_current, source: "combat" as const }))
    : undefined;
  const lance = await castSoloSpell(supabase, {
    ctx,
    spells: sorts,
    campaignId: p.campaignId,
    callerId: p.callerId,
    worldId: campagne.world_id,
    locale: p.locale,
    choice: { actionId: p.prep.sortKey, slotLevel: p.prep.slotLevel ?? 0, advantage: "normal" },
    target: cible,
    ...(presents ? { presents } : {}),
    dejaPaye: true,
  });
  if ("error" in lance) return { faits: [`${p.pj.label} libère ${p.prep.sortLabel ?? "son sort"}, qui échoue (${lance.error}).`], effets: [], joue: true };
  const effets: ResolvedEffect[] = [...lance.effects];
  // Une cible seule : ses dégâts passent par `detail.damage`, comme une arme (`castSoloSpell`).
  const degats = lance.detail.damage as { total?: unknown; damage_type?: unknown } | undefined;
  if (degats && typeof degats.total === "number" && degats.total > 0) {
    effets.unshift({ action: "deal_damage", who: cible.id, amount: degats.total, ...(typeof degats.damage_type === "string" ? { damage_type: degats.damage_type } : {}) });
  }
  return { faits: [`${p.pj.label} libère son sort préparé.`, ...lance.facts], effets, joue: true };
}
