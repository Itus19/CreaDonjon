import "server-only";
import { epuisementDesEtats, malusDEpuisement } from "@/src/core/rules/epuisement";
import { combinerTous } from "@/src/core/rules/etats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { concentrationCheck, concentrationSaveDc } from "@/src/core/rules/spellCast";
import { concentrationTenueSousLesCoups } from "@/src/core/rules/rodeur";
import type { Locale } from "@/src/i18n/request";
import { breakConcentration } from "@/src/server/services/concentration";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { patchCombatParticipant } from "@/src/server/services/combats";
import { bonusDeFicheAllegee } from "@/src/server/services/npcSpellCasting";
import { serverRng } from "@/src/server/services/rng";
import { bonusDeConcentrationDesEffets } from "@/src/core/rules/concentration";
import { effectFromRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { demandeDeConcentration } from "@/src/core/rules/saveRequest";
import { insertSaveRequest } from "@/src/server/repos/saveRequests";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { randomUUID } from "node:crypto";
import type { Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/** La concentration d'une ligne de combat (`combat_participants.concentration`, `{ label }`), ou `null`. */
export function concentrationDeLaLigne(p: Pick<CombatParticipantRow, "concentration">): string | null {
  const c = p.concentration;
  if (typeof c !== "object" || c === null || Array.isArray(c)) return null;
  const label = (c as { label?: unknown }).label;
  return typeof label === "string" && label.length > 0 ? label : null;
}

/**
 * V4-65 (V3.2-161) — un PNJ ou un monstre concentré que l'on touche fait,
 * comme le personnage (`jetsDeConcentration`), un jet de sauvegarde de
 * Constitution par coup, DD 10 ou la moitié des dégâts (`concentrationCheck`) ;
 * à 0 PV, la concentration tombe sans jet. Sa concentration vit sur sa ligne
 * de combat (`concentration`, que le MJ pose à la table et qu'un sort de PNJ
 * pose en solo). Le serveur lance le dé (règle 8), avec la sauvegarde de sa
 * fiche allégée.
 *
 * Appelé par le cœur commun des dégâts (`applyResolvedEffects`) : la table et
 * le solo en profitent. Un joueur qui frappe n'écrit pas la ligne d'un monstre
 * (ADR 0041) : le jet est alors laissé au MJ, avec son DD. Un monstre sans
 * fiche allégée connue aussi.
 *
 * Rend deux versions : celle du MJ (dé et total) et celle des joueurs (l'issue
 * seulement, ADR 0118 §5).
 *
 * Coût (docs/QUOTAS.md) : rien sans PNJ concentré touché ; sinon une lecture
 * des fiches allégées et une écriture par concentration rompue.
 */
export async function jetsDeConcentrationDesPnj(
  supabase: TypedClient,
  params: {
    participants: readonly CombatParticipantRow[];
    coups: readonly { participantId: string; degats: number; aTerre: boolean }[];
    /** Les entités des PJ : leur concentration suit leur propre chemin. */
    pcEntityIds: ReadonlySet<string>;
    callerId: string;
    /** L'appelant est un joueur (écriture signée) : il ne tranche pas pour un monstre. */
    joueur: boolean;
    /** V4-247 : la campagne, pour lire les effets qui changent le jet (Perturbations synaptiques) ; absente, ils ne comptent pas. */
    campaignId?: string;
  }
): Promise<{ mj: string[]; publiques: string[] }> {
  const vise = params.coups.flatMap((c) => {
    const p = params.participants.find((x) => x.id === c.participantId);
    if (!p || (p.entity_id !== null && params.pcEntityIds.has(p.entity_id))) return [];
    const label = concentrationDeLaLigne(p);
    return label ? [{ ...c, p, label }] : [];
  });
  if (vise.length === 0) return { mj: [], publiques: [] };

  const entites = [...new Set(vise.flatMap((v) => (v.p.entity_id ? [v.p.entity_id] : [])))];
  const fiches = new Map<string, ReturnType<typeof bonusDeFicheAllegee>>();
  if (!params.joueur && entites.length > 0) {
    for (const b of await listBlocksByTypeForEntities(supabase, entites, "statblock")) {
      const lu = zStatblockBlockData.safeParse(b.data);
      if (lu.success) fiches.set(b.entity_id, bonusDeFicheAllegee(lu.data));
    }
  }

  // V4-247 : leurs effets qui durent (le dé retiré de Perturbations synaptiques, d'Imprécation) ; une lecture de plus, MJ seulement.
  const effetsDe = new Map<string, { modifiers: ActiveDurableEffect["modifiers"] }[]>();
  if (!params.joueur && params.campaignId) {
    const lignes = (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: entites, participantIds: vise.map((v) => v.p.id) }));
    for (const v of vise) {
      const siens = lignes.filter((r) => r.combat_participant_id === v.p.id || (v.p.entity_id !== null && r.entity_id === v.p.entity_id));
      effetsDe.set(v.p.id, siens.flatMap((r) => { const e = effectFromRow(r, v.p.id); return e ? [e] : []; }));
    }
  }
  const mj: string[] = [];
  const publiques: string[] = [];
  const rompues = new Set<string>();
  const rompre = async (participantId: string) => {
    rompues.add(participantId);
    await patchCombatParticipant(supabase, { participantId, patch: { concentration: null }, actorUserId: params.callerId, note: "Concentration rompue" });
  };
  for (const v of vise) {
    if (rompues.has(v.p.id)) continue;
    const bonus = v.p.entity_id ? fiches.get(v.p.entity_id) : undefined;
    if (v.aTerre && !params.joueur) {
      await rompre(v.p.id);
      const phrase = `${v.p.label} tombe à 0 PV : sa concentration sur ${v.label} est rompue.`;
      mj.push(phrase);
      publiques.push(phrase);
      continue;
    }
    if (params.joueur || !bonus) {
      const phrase = `${v.p.label} est touché pendant sa concentration sur ${v.label} : jet de Constitution DD ${concentrationSaveDc(v.degats)} à faire par le MJ.`;
      mj.push(phrase);
      publiques.push(phrase);
      continue;
    }
    const parSesEffets = bonusDeConcentrationDesEffets(effetsDe.get(v.p.id) ?? [], serverRng);
    const jet = concentrationCheck({ damage: v.degats, mod: bonus("con") + malusDEpuisement(epuisementDesEtats(v.p.conditions as readonly unknown[] | null)) + parSesEffets, rollState: "normal" }, serverRng);
    const lu = `Constitution : ${jet.total} (dé : ${jet.natural}) contre DD ${jet.dc}`;
    if (jet.kept) {
      mj.push(`${v.p.label} garde sa concentration sur ${v.label} (${lu}).`);
      publiques.push(`${v.p.label} garde sa concentration sur ${v.label}.`);
      continue;
    }
    await rompre(v.p.id);
    mj.push(`${v.p.label} perd sa concentration sur ${v.label} (${lu}).`);
    publiques.push(`${v.p.label} perd sa concentration sur ${v.label}.`);
  }
  return { mj, publiques };
}

/**
 * V3.2-97 (règles 2024) — chaque coup qui touche un personnage concentré
 * demande un jet de sauvegarde de Constitution, DD 10 ou la moitié des dégâts
 * (`concentrationCheck`) ; le premier raté rompt la concentration, et un
 * personnage tombé à 0 PV la perd sans jet. La rupture passe par le point
 * unique (`breakConcentration`), qui retire les effets qu'elle tenait.
 * Le serveur lance le dé, comme tous ceux d'un tour de PNJ (règle 8).
 *
 * Coût (docs/QUOTAS.md) : seulement quand un PNJ a touché le personnage,
 * l'état de jeu ; la fiche ensuite, s'il se concentre.
 */
export async function jetsDeConcentration(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; pjEntityId: string; pjLabel: string; coups: readonly number[]; aTerre: boolean; locale: Locale }
): Promise<string[]> {
  const concentration = (await getEntityRuntimeState(supabase, params.pjEntityId, params.campaignId)).concentration;
  if (!concentration) return [];
  const rompre = async () => breakConcentration(supabase, { entityId: params.pjEntityId, campaignId: params.campaignId, actorUserId: params.callerId });
  if (params.aTerre) {
    await rompre();
    return [`${params.pjLabel} tombe à 0 PV : sa concentration sur ${concentration.label} est rompue.`];
  }
  const ctx = await resolveCharacterActionContext(supabase, params.pjEntityId, params.campaignId, params.locale);
  if (!ctx) throw new Error(`Fiche introuvable pour le jet de concentration : ${params.pjEntityId}`);
  // V4-173 (Chasseur implacable) : subir des dégâts ne rompt pas la Concentration sur la Marque du chasseur.
  if (concentrationTenueSousLesCoups({ sortTenu: concentration.spell_key, protegees: ctx.sheet.concentrationKept })) {
    return [`${params.pjLabel} garde sa concentration sur ${concentration.label} : rien ne la rompt sous les coups (Chasseur implacable).`];
  }
  const sauvegarde = ctx.sheet.savingThrows.con;
  const faits: string[] = [];
  for (const degats of params.coups) {
    // V4-136 (Esprit occulte) : l'avantage de la fiche au maintien de la Concentration.
    const rollState = ctx.sheet.concentrationAdvantage ? combinerTous(sauvegarde.rollState, "advantage") : sauvegarde.rollState;
    const plancher = ctx.sheet.planchersDuD20?.concentration;
    const jet = concentrationCheck({ damage: degats, mod: sauvegarde.mod, rollState, ...(plancher ? { plancher } : {}) }, serverRng);
    const lu = `Constitution : ${jet.total} (dé : ${jet.natural}) contre DD ${jet.dc}`;
    if (jet.kept) {
      faits.push(`${params.pjLabel} garde sa concentration sur ${concentration.label} (${lu}).`);
      continue;
    }
    await rompre();
    faits.push(`${params.pjLabel} perd sa concentration sur ${concentration.label} (${lu}).`);
    break;
  }
  return faits;
}


/**
 * V4-168 — à la table, un PJ concentré que le MJ touche ne fait pas son jet par le serveur : une sauvegarde de
 * Constitution lui est demandée, une par coup (`demandeDeConcentration`), par la fenêtre des deux côtés (V4-162) ;
 * c'est sa réponse qui rompt ou garde la concentration (`concentrationApresReponse`). Tombé à 0 PV, elle tombe sans jet.
 * Le MJ seul crée une demande (RLS de `save_requests`).
 *
 * Coût (docs/QUOTAS.md) : rien sans PJ touché ; sinon l'état de jeu de chaque PJ touché, puis, s'il se concentre,
 * sa fiche (l'avantage) et une demande par coup.
 */
export async function demandesDeConcentrationDesPj(
  supabase: TypedClient,
  params: {
    campaignId: string;
    combatId: string;
    callerId: string;
    originRollId: string | null;
    participants: readonly Pick<CombatParticipantRow, "id" | "entity_id" | "label">[];
    coups: readonly { participantId: string; degats: number; aTerre: boolean }[];
    joueuses: ReadonlyMap<string, string | null>;
    locale: Locale;
    /** Le MJ écrit la demande ; une joueuse (sa réponse, son geste) la fait écrire par un changement signé (ADR 0099). */
    callerIsGm: boolean;
  }
): Promise<string[]> {
  const faits: string[] = [];
  const parLigne = new Map<string, { degats: number[]; aTerre: boolean }>();
  for (const c of params.coups) {
    const l = parLigne.get(c.participantId) ?? { degats: [], aTerre: false };
    l.degats.push(c.degats);
    l.aTerre ||= c.aTerre;
    parLigne.set(c.participantId, l);
  }
  for (const [participantId, coups] of parLigne) {
    const ligne = params.participants.find((p) => p.id === participantId);
    if (!ligne?.entity_id) continue;
    const entityId = ligne.entity_id;
    const concentration = (await getEntityRuntimeState(supabase, entityId, params.campaignId)).concentration;
    if (!concentration) continue;
    if (coups.aTerre) {
      await breakConcentration(supabase, { entityId, campaignId: params.campaignId, actorUserId: params.callerId });
      faits.push(`${ligne.label} tombe à 0 PV : sa concentration sur ${concentration.label} est rompue.`);
      continue;
    }
    const ctx = await resolveCharacterActionContext(supabase, entityId, params.campaignId, params.locale);
    if (!ctx) throw new Error(`Fiche introuvable pour la demande de concentration : ${entityId}`);
    // V4-173 (Chasseur implacable) : subir des dégâts ne rompt pas sa Concentration sur la Marque du chasseur ; aucune demande.
    if (concentrationTenueSousLesCoups({ sortTenu: concentration.spell_key, protegees: ctx.sheet.concentrationKept })) {
      faits.push(`${ligne.label} est touché, mais sa concentration sur ${concentration.label} tient (Chasseur implacable).`);
      continue;
    }
    for (const degats of coups.degats) {
      const d = demandeDeConcentration({ cible: ligne.label, tenu: concentration.label, degats, avantage: ctx.sheet.concentrationAdvantage === true });
      if (!params.callerIsGm) {
        // La base déduit la fiche de la cible et le compte qui répond de la ligne nommée ; la joueuse n'écrit jamais la demande.
        await applySignedEngineChange(supabase, {
          campaignId: params.campaignId,
          changes: [{ kind: "save_request", id: randomUUID(), request: { combat_id: params.combatId, target_id: ligne.id, label: d.label, ability: d.ability, dc: d.dc, effect: d.effect as unknown as Record<string, unknown>, origin_roll_id: params.originRollId } }],
        });
        faits.push(`${ligne.label} est touché pendant sa concentration sur ${concentration.label} : sauvegarde de Constitution DD ${d.dc} demandée.`);
        continue;
      }
      await insertSaveRequest(supabase, {
        campaignId: params.campaignId,
        combatId: params.combatId,
        originRollId: params.originRollId,
        targetKind: "participant",
        targetId: ligne.id,
        targetEntityId: entityId,
        targetUserId: params.joueuses.get(entityId) ?? null,
        label: d.label,
        ability: d.ability,
        dc: d.dc,
        effect: d.effect as unknown as Json,
      });
      faits.push(`${ligne.label} est touché pendant sa concentration sur ${concentration.label} : sauvegarde de Constitution DD ${d.dc} demandée.`);
    }
  }
  return faits;
}

/**
 * V4-168 — la réponse à une demande de concentration : ratée, la concentration tombe par le point unique
 * (`breakConcentration`, qui retire les effets qu'elle tenait) ; réussie, elle tient. Une concentration déjà
 * finie entre-temps (rompue, remplacée) n'est pas touchée.
 */
export async function concentrationApresReponse(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; entityId: string; cible: string; tenu: string; passed: boolean }
): Promise<string> {
  if (params.passed) return `${params.cible} garde sa concentration sur ${params.tenu}.`;
  const actuelle = (await getEntityRuntimeState(supabase, params.entityId, params.campaignId)).concentration;
  if (!actuelle || actuelle.label !== params.tenu) return `${params.cible} ne se concentrait plus sur ${params.tenu}.`;
  await breakConcentration(supabase, { entityId: params.entityId, campaignId: params.campaignId, actorUserId: params.callerId });
  return `${params.cible} perd sa concentration sur ${params.tenu}.`;
}
