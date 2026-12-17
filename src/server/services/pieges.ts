import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { ABILITIES, ABILITY_LABELS } from "@/src/core/rules/abilities";
import { runEffectList } from "@/src/core/rules/effectList";
import { apresLeDeclenchement, effetsDuPiege, facetteDuPiege, palierDuPiege, reussitParSaTaille } from "@/src/core/rules/pieges";
import type { PiegeSrd } from "@/src/core/rules/piegesSrd";
import type { ResolvedEffect, TriggerActorState } from "@/src/core/rules/triggers";
import { consequenceVide } from "@/src/core/rules/afflictions";
import { zTrapsBlockData, type TrapInstance, type TrapsBlockData } from "@/src/core/schemas/blocks/traps";
import { CONDITION_LABELS_FR, DAMAGE_TYPE_LABELS_FR } from "@/src/i18n/fr";
import { listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { updateBlockContent } from "@/src/server/services/blocks";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { jouerLaConsequence, porteursDeLaCampagne } from "@/src/server/services/afflictionsEnBase";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-96 — Les pièges d'un lieu, côté serveur : lire et écrire le bloc
 * « Pièges » (réservé au MJ ; en solo, la personne qui joue est MJ de son
 * monde), et faire subir un piège à un personnage : sauvegarde lancée ici
 * (règle 8), dégâts et états écrits par le chemin des afflictions
 * (`jouerLaConsequence`), le piège passé à son état d'après.
 */

export interface BlocDesPieges {
  row: BlockRow;
  data: TrapsBlockData;
}

/** Le bloc « Pièges » d'un lieu, s'il en a un lisible. Une lecture. */
export async function lireLeBlocDesPieges(supabase: TypedClient, locationId: string): Promise<BlocDesPieges | null> {
  const [row] = await listBlocksByTypesForEntities(supabase, [locationId], ["traps"]);
  if (!row) return null;
  const lu = zTrapsBlockData.safeParse(row.data);
  return lu.success ? { row, data: lu.data } : null;
}

/** Remplace un piège du bloc par son état d'après. Une écriture (version vérifiée). */
export async function ecrireLePiege(supabase: TypedClient, p: { bloc: BlocDesPieges; instance: TrapInstance; callerId: string }): Promise<boolean> {
  const data: TrapsBlockData = { ...p.bloc.data, traps: p.bloc.data.traps.map((t) => (t.id === p.instance.id ? p.instance : t)) };
  const saved = await updateBlockContent(supabase, {
    id: p.bloc.row.id,
    expectedVersion: p.bloc.row.version,
    display: p.bloc.row.display,
    data,
    visibilityLevel: p.bloc.row.visibility_level,
    visibilityScopeId: p.bloc.row.visibility_scope_id,
    changedBy: p.callerId,
  });
  if (saved.ok) p.bloc.data = data;
  if (saved.ok) p.bloc.row = { ...p.bloc.row, version: p.bloc.row.version + 1 };
  return saved.ok;
}

/** Ce que la personne qui joue apprend d'un piège (une chose remarquée, ou qu'il a joué). */
export async function apprendreDuPiege(supabase: TypedClient, p: { campaignId: string; locationId: string; trapId: string; quoi: readonly string[]; callerId: string; eventId: string | null }): Promise<string[]> {
  if (p.quoi.length === 0) return [];
  const { revealed } = await revealFacets(supabase, {
    campaignId: p.campaignId,
    entityId: p.locationId,
    facets: p.quoi.map((q) => facetteDuPiege(p.trapId, q)),
    userId: p.callerId,
    sourceEventId: p.eventId,
  });
  return revealed;
}

const deg = (n: number, type: string) => `${n} dégât${n > 1 ? "s" : ""} ${(DAMAGE_TYPE_LABELS_FR[type] ?? type).toLowerCase()}`;

/** Les faits d'un piège subi, en mots, lus sur les effets résolus. */
function faitsDuPiege(qui: string, piege: PiegeSrd, effets: readonly ResolvedEffect[], etatsPoses: readonly string[]): string[] {
  const morceaux: string[] = [];
  const jet = effets.find((e): e is Extract<ResolvedEffect, { action: "saving_throw" }> => e.action === "saving_throw");
  if (jet) {
    const carac = ABILITY_LABELS[jet.ability as (typeof ABILITIES)[number]] ?? jet.ability;
    morceaux.push(`jet de sauvegarde de ${carac} ${jet.total} contre DD ${jet.dc} : ${jet.passed ? "réussi" : "raté"}`);
  }
  const degats = effets.filter((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage");
  if (degats.length > 0) morceaux.push(degats.map((d) => deg(d.amount, d.damage_type ?? "")).join(" et "));
  const etats = [...etatsPoses, ...effets.flatMap((e) => (e.action === "apply_condition" ? [e.key] : []))];
  if (etats.length > 0) morceaux.push(etats.map((k) => CONDITION_LABELS_FR[k] ?? CONDITION_LABELS_FR[k.charAt(0).toUpperCase() + k.slice(1)] ?? k).join(", "));
  if (degats.length === 0 && etats.length === 0) morceaux.push("aucun mal");
  return [`${qui} subit le piège (${piege.nom.toLowerCase()}, ${piege.declencheurTexte}) : ${morceaux.join(" ; ")}.`, ...(piege.apres ? [piege.apres] : [])];
}

/**
 * Le personnage subit le piège : le palier de l'instance, la sauvegarde
 * lancée par le serveur avec les bonus de sa fiche, les mêmes dés pour la
 * moitié ; dégâts et effets qui durent écrits (le chemin des afflictions,
 * PJ au combat ou non), l'état À terre posé tel quel. Le piège passe à son
 * état d'après et la personne apprend qu'il a joué. Rend les faits du tour.
 */
export async function subirUnPiege(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; locationId: string; ctx: CharacterActionContext; bloc: BlocDesPieges; instance: TrapInstance; piege: PiegeSrd; eventId: string | null },
): Promise<string[]> {
  const palier = palierDuPiege(p.piege, p.instance.palier) ?? p.piege.paliers[0]!;
  const nom = p.ctx.entityName;
  const faits: string[] = [];
  await ecrireLePiege(supabase, { bloc: p.bloc, instance: apresLeDeclenchement(p.piege, p.instance), callerId: p.callerId });
  await apprendreDuPiege(supabase, { campaignId: p.campaignId, locationId: p.locationId, trapId: p.instance.id, quoi: ["declenche"], callerId: p.callerId, eventId: p.eventId });

  if (reussitParSaTaille(palier, p.ctx.sheet.size.value)) return [`${p.piege.nom} se déclenche sur ${nom}, trop grand pour en être gêné.`];

  const { effects, durableEffects } = effetsDuPiege(p.piege, palier);
  const numbers: Record<string, number> = {};
  const saveDice: NonNullable<TriggerActorState["saveDice"]> = {};
  for (const a of ABILITIES) {
    numbers[`save.${a}`] = p.ctx.sheet.savingThrows[a].mod;
    const des = p.ctx.sheet.savingThrows[a].dice;
    if (des.length > 0) (saveDice as Record<string, readonly { count: number; faces: number }[]>)[a] = des;
  }
  const cle = p.ctx.entityId;
  const joue = runEffectList({
    effects,
    durableEffects,
    actorId: "piege",
    targetIds: [cle],
    ctx: { actors: { piege: { conditions: [], features: [], numbers: {} }, [cle]: { conditions: [], features: [], numbers, saveDice } } },
    originId: `piege:${p.instance.id}`,
    currentTurn: null,
    round: null,
    rng: serverRng,
    sharedDice: true,
  });
  if (!joue.ok) {
    console.error("Piège injouable", p.piege.cle, joue.detail);
    return [`${p.piege.nom} se déclenche, mais le moteur n'a pas pu en jouer l'effet : le MJ tranche.`];
  }

  const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const pj = porteurs.find((x) => x.cle === cle) ?? { cle, nom, entityId: cle, participant: null, estPj: true };
  const consequence = {
    ...consequenceVide(),
    degats: joue.effects.flatMap((e) => (e.action === "deal_damage" && e.amount > 0 ? [{ porteur: cle, montant: e.amount, type: e.damage_type ?? "" }] : [])),
    poser: joue.applied.map((e) => ({ ...e, ruleKey: `piege-${p.piege.cle}` })),
  };
  await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [pj], consequence, avant: [], note: p.piege.nom, moteur: MOTEUR_DES_AFFLICTIONS });
  // Un état sans durée (À terre) : posé tel quel, comme un geste.
  const etatsSimples = joue.effects.flatMap((e): ResolvedEffect[] => (e.action === "apply_condition" ? [{ ...e, who: pj.participant ? `participant:${pj.participant.id}` : cle }] : []));
  if (etatsSimples.length > 0) {
    const fiche = pj.participant ? null : await MOTEUR_DES_AFFLICTIONS.fiche(supabase, cle, p.campaignId);
    await MOTEUR_DES_AFFLICTIONS.appliquer(supabase, {
      campaignId: p.campaignId,
      callerId: p.callerId,
      actor: fiche ? { entityId: cle, name: fiche.name, hpMax: fiche.hpMax, speed: fiche.speed } : null,
      scene: null,
      spend: null,
      effects: etatsSimples,
      note: p.piege.nom,
      fromEventId: null,
      combatId: pj.participant ? combatId : null,
    });
  }
  faits.push(...faitsDuPiege(nom, p.piege, joue.effects, joue.applied.flatMap((e) => e.conditions)));
  return faits;
}
