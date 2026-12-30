import "server-only";
import { tiragesDesTables } from "@/src/core/rules/triggers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { ABILITIES, ABILITY_LABELS } from "@/src/core/rules/abilities";
import { runEffectList } from "@/src/core/rules/effectList";
import { apresLeDeclenchement, effetsDuPiege, facetteDuPiege, palierDuPiege, piegeDeLInstance, reussitParSaTaille } from "@/src/core/rules/pieges";
import type { PiegeSrd } from "@/src/core/rules/piegesSrd";
import type { ResolvedEffect, TriggerActorState } from "@/src/core/rules/triggers";
import { consequenceVide } from "@/src/core/rules/afflictions";
import { DEFAULT_TRAPS_BLOCK_DATA, zTrapsBlockData, type TrapInstance, type TrapsBlockData } from "@/src/core/schemas/blocks/traps";
import { CONDITION_LABELS_FR, DAMAGE_TYPE_LABELS_FR } from "@/src/i18n/fr";
import { listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { jouerLaConsequence, porteursDeLaCampagne } from "@/src/server/services/afflictionsEnBase";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { serverRng } from "@/src/server/services/rng";
import { loadMonsterBlocks, targetSaveBonus } from "@/src/server/services/participantSave";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { tailleDe, type Taille } from "@/src/core/rules/tailles";
import { chargeDuSortRange } from "@/src/core/rules/glypheASort";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { placeSpellTrapForEngine } from "@/src/server/services/engineSigning";
import type { Ability } from "@/src/core/rules/abilities";
import { zEffectsBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";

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

/**
 * V4-195 (Glyphe de garde) — un sort pose un piège dans le lieu (bloc « Pièges », réservé au MJ), avec les chiffres
 * du lanceur (`sort`). Qui le pose le connaît d'office (ses facettes de détection, à sa personne) : il ne déclenche pas
 * son propre glyphe. Coût (QUOTAS) : le bloc lu, une écriture, une écriture de facettes. `null` : le lieu a changé
 * entre-temps (version), ou la fiche est inconnue.
 */
export async function poserLePiegeDuSort(
  supabase: TypedClient,
  p: { campaignId: string; locationId: string; piece: string | null; objet: string | null; cle: string; sort: NonNullable<TrapInstance["sort"]>; userId: string },
): Promise<TrapInstance | null> {
  const bloc = await lireLeBlocDesPieges(supabase, p.locationId);
  const data = bloc?.data ?? DEFAULT_TRAPS_BLOCK_DATA;
  let n = 1;
  while (data.traps.some((t) => t.id === `${p.cle}-${n}`.slice(0, 40))) n += 1;
  const instance: TrapInstance = { id: `${p.cle}-${n}`.slice(0, 40), cle: p.cle, palier: 1, piece: p.piece, objet: p.objet, etat: "arme", declenchements: 0, sort: p.sort };
  const fiche = piegeDeLInstance(instance);
  if (!fiche || data.traps.length >= 40) return null;
  const suivant: TrapsBlockData = { ...data, traps: [...data.traps, instance] };
  const ok = bloc
    ? (await updateBlockContent(supabase, { id: bloc.row.id, expectedVersion: bloc.row.version, display: bloc.row.display, data: suivant, visibilityLevel: "gm", visibilityScopeId: null, changedBy: p.userId })).ok
    : (await createBlockWithData(supabase, { entityId: p.locationId, blockType: "traps", label: "Pièges", visibilityLevel: "gm", visibilityScopeId: null, createdBy: p.userId, data: suivant })).ok;
  if (!ok) return null;
  await revealFacets(supabase, { campaignId: p.campaignId, entityId: p.locationId, facets: fiche.detection.map((d) => facetteDuPiege(instance.id, d.id)), userId: p.userId });
  return instance;
}

/**
 * V4-195 (Glyphe de garde) — le glyphe tracé par une personne qui joue à la table : le bloc « Pièges » lui est fermé
 * (ni lecture ni écriture), le moteur signe donc le piège et la base l'ajoute (`engine_place_spell_trap`), avec le
 * premier identifiant libre ; le lanceur connaît ses détections. Coût (QUOTAS) : un appel signé. `null` : refusé.
 */
export async function poserLePiegeDuSortSigne(
  supabase: TypedClient,
  p: { campaignId: string; locationId: string; piece: string | null; objet: string | null; cle: string; sort: NonNullable<TrapInstance["sort"]>; userId: string },
): Promise<string | null> {
  const instance = { cle: p.cle, palier: 1, piece: p.piece, objet: p.objet, etat: "arme" as const, declenchements: 0, sort: p.sort };
  const fiche = piegeDeLInstance(instance);
  if (!fiche) return null;
  try {
    return await placeSpellTrapForEngine(supabase, { campaignId: p.campaignId, locationId: p.locationId, userId: p.userId, trap: instance, detections: fiche.detection.map((d) => d.id), display: defaultBlockDisplay("traps", "Pièges") as Record<string, unknown> });
  } catch (e) {
    console.error("Glyphe d'une personne qui joue refusé", e);
    return null;
  }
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

/** Ce que le piège frappe : un personnage joueur (sa fiche) ou une ligne du combat (une créature du MJ, son bloc de stats). */
export type VictimeDuPiege =
  | { kind: "pj"; ctx: CharacterActionContext }
  | { kind: "ligne"; ligne: CombatParticipantRow; worldId: string };

/**
 * Le piège joue sur une personne : il passe à son état d'après, la personne
 * apprend qu'il a joué, puis sa sauvegarde est lancée par le serveur (règle 8)
 * et ses dégâts et états s'écrivent par le chemin des afflictions. Rend les faits.
 */
export async function subirUnPiege(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; locationId: string; ctx: CharacterActionContext; bloc: BlocDesPieges; instance: TrapInstance; piege: PiegeSrd; eventId: string | null },
): Promise<string[]> {
  await ecrireLePiege(supabase, { bloc: p.bloc, instance: apresLeDeclenchement(p.piege, p.instance), callerId: p.callerId });
  await apprendreDuPiege(supabase, { campaignId: p.campaignId, locationId: p.locationId, trapId: p.instance.id, quoi: ["declenche"], callerId: p.callerId, eventId: p.eventId });
  return frapperAvecLePiege(supabase, { campaignId: p.campaignId, callerId: p.callerId, instance: p.instance, piege: p.piege, victime: { kind: "pj", ctx: p.ctx }, bloc: p.bloc });
}

/**
 * L'effet du piège sur une victime, sans toucher à son état (le rocher qui
 * roule encore, plusieurs victimes d'un même déclenchement) : taille, sauvegarde
 * du serveur, dégâts et états. Pour une créature du MJ, seule la sauvegarde de
 * la fiche se lit (une lecture de son bloc de stats).
 */
export async function frapperAvecLePiege(
  supabase: TypedClient,
  p: {
    campaignId: string;
    callerId: string;
    instance: TrapInstance;
    piege: PiegeSrd;
    victime: VictimeDuPiege;
    /** V4-118 (H13) : le bloc des pièges, pour y garder ce que ses tables sans remise tirent ; absent, le tirage ne vaut que pour ce coup. */
    bloc?: BlocDesPieges;
    /**
     * V4-118 (H13) : sans le bloc (le pas d'une joueuse en combat, écriture signée), qui garde les tirages : rend
     * `false` si l'écriture a échoué. Appelé seulement quand une table sans remise a tiré.
     */
    garderLesTirages?: (tirages: Record<string, number>) => Promise<boolean>;
  },
): Promise<string[]> {
  const palier = palierDuPiege(p.piege, p.instance.palier) ?? p.piege.paliers[0]!;
  const v = p.victime;
  // V4-195 (Glyphe à sort) : le sort rangé joue à la place de l'explosion, sur qui déclenche.
  const range = p.instance.sort?.range ? await chargeDuSortRangeEnBase(supabase, p.campaignId, p.instance.sort.range.cle) : null;
  if (p.instance.sort?.range && !range) return [`${p.piege.nom} se déclenche, mais le sort qu'il garde (${p.instance.sort.range.nom}) est introuvable : le MJ tranche.`];
  const carac: Ability | null = range ? range.carac : (palier.sauvegarde?.carac ?? null);
  let nom: string;
  let taille: Taille | null;
  let save: { mod: number; dice: readonly { count: number; faces: number }[] } | null = null;
  if (v.kind === "pj") {
    nom = v.ctx.entityName;
    taille = v.ctx.sheet.size.value;
    if (carac) save = { mod: v.ctx.sheet.savingThrows[carac].mod, dice: v.ctx.sheet.savingThrows[carac].dice };
  } else {
    nom = v.ligne.label;
    const monstre = v.ligne.rule_key ? await loadMonsterBlocks(supabase, { worldId: v.worldId, ruleKey: v.ligne.rule_key, locale: "fr" }) : null;
    taille = tailleDe(monstre?.statBlock?.size);
    if (carac) {
      const lu = await targetSaveBonus(supabase, { target: v.ligne, isPc: false, ability: carac, campaignId: p.campaignId, worldId: v.worldId, locale: "fr" });
      save = { mod: lu.bonus, dice: lu.dice };
    }
  }
  const faits: string[] = [];
  if (reussitParSaTaille(palier, taille)) return [`${p.piege.nom} se déclenche sur ${nom}, trop grand pour en être gêné.`];

  const { effects, durableEffects } = range ?? effetsDuPiege(p.piege, palier);
  const numbers: Record<string, number> = {};
  const saveDice: NonNullable<TriggerActorState["saveDice"]> = {};
  if (carac && save) {
    numbers[`save.${carac}`] = save.mod;
    if (save.dice.length > 0) (saveDice as Record<string, readonly { count: number; faces: number }[]>)[carac] = save.dice;
  }
  const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const cle = v.kind === "pj" ? v.ctx.entityId : `participant:${v.ligne.id}`;
  const porteur = porteurs.find((x) => x.cle === cle) ?? (v.kind === "pj" ? { cle, nom, entityId: cle, participant: null, estPj: true } : { cle, nom, entityId: v.ligne.entity_id, participant: v.ligne, estPj: false });
  // Le sort rangé : sa cible est qui déclenche (une zone ne touche qu'elle), contre sa CA pour une attaque de sort.
  const ca = range ? (v.kind === "pj" ? v.ctx.sheet.ac.value : v.ligne.ac) : null;
  if (ca !== null) numbers["ac"] = ca;
  const s = p.instance.sort;
  const nombresDuLanceur: Record<string, number> = range && s?.range ? { spell_save_dc: s.dd, spell_attack_bonus: s.range.attaque, "slot.level": s.range.niveau } : {};
  const joue = runEffectList({
    effects,
    durableEffects,
    actorId: "piege",
    targetIds: [cle],
    ctx: {
      actors: { piege: { conditions: [], features: [], numbers: nombresDuLanceur }, [cle]: { conditions: [], features: [], numbers, saveDice } },
      // V4-118 (H13) : l'état du bloc, s'il est là (plusieurs victimes d'un même déclenchement) ; sinon celui de l'instance lue.
      tablesDrawn: (p.bloc?.data.traps.find((t) => t.id === p.instance.id) ?? p.instance).tirages ?? {},
    },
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

  const tirages = tiragesDesTables(joue.effects);
  if (Object.keys(tirages).length > 0 && (p.bloc || p.garderLesTirages)) {
    const courante = p.bloc?.data.traps.find((t) => t.id === p.instance.id) ?? p.instance;
    const ecrit = p.bloc
      ? await ecrireLePiege(supabase, { bloc: p.bloc, instance: { ...courante, tirages: { ...(courante.tirages ?? {}), ...tirages } }, callerId: p.callerId })
      : await p.garderLesTirages!(tirages);
    if (!ecrit) console.error("Piège : ses tirages sans remise ne sont pas gardés (le bloc a changé)", p.instance.id);
  }

  const consequence = {
    ...consequenceVide(),
    degats: joue.effects.flatMap((e) => (e.action === "deal_damage" && e.amount > 0 ? [{ porteur: cle, montant: e.amount, type: e.damage_type ?? "" }] : [])),
    poser: joue.applied.map((e) => ({ ...e, ruleKey: s?.range ? s.range.cle : `piege-${p.piege.cle}` })),
  };
  await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [porteur], consequence, avant: [], note: p.piege.nom, moteur: MOTEUR_DES_AFFLICTIONS });
  // Un état sans durée (À terre) : posé tel quel, comme un geste.
  const etatsSimples = joue.effects.flatMap((e): ResolvedEffect[] => (e.action === "apply_condition" ? [{ ...e, who: porteur.participant ? `participant:${porteur.participant.id}` : cle }] : []));
  if (etatsSimples.length > 0) {
    const fiche = porteur.participant ? null : await MOTEUR_DES_AFFLICTIONS.fiche(supabase, cle, p.campaignId);
    await MOTEUR_DES_AFFLICTIONS.appliquer(supabase, {
      campaignId: p.campaignId,
      callerId: p.callerId,
      actor: fiche ? { entityId: cle, name: fiche.name, hpMax: fiche.hpMax, speed: fiche.speed } : null,
      scene: null,
      spend: null,
      effects: etatsSimples,
      note: p.piege.nom,
      fromEventId: null,
      combatId: porteur.participant ? combatId : null,
    });
  }
  if (s?.range) faits.push(`${p.piege.nom} libère ${s.range.nom} sur ${nom}.`);
  faits.push(...faitsDuPiege(nom, p.piege, joue.effects, joue.applied.flatMap((e) => e.conditions)));
  return faits;
}

/**
 * V4-195 (Glyphe à sort) : la charge du sort rangé, lue sur sa fiche résolue dans le ruleset de la campagne (ses
 * effets sur la cible, sans Concentration). Coût (QUOTAS) : la campagne et la fiche du sort (deux lectures).
 * `null` : le sort n'a pas de charge jouable dans ce ruleset.
 */
async function chargeDuSortRangeEnBase(supabase: TypedClient, campaignId: string, cle: string): Promise<ReturnType<typeof chargeDuSortRange> | null> {
  const partie = await getCampaignById(supabase, campaignId);
  if (!partie) return null;
  const blocs = await resolveEntryBlocksInRuleset(supabase, partie.ruleset_id, cle);
  const lu = zEffectsBlockData.safeParse(blocs?.blocksByType.get("effects"));
  if (!lu.success || lu.data.effects.length === 0) return null;
  return chargeDuSortRange(lu.data);
}
