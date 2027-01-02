import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { naturalD20FromTrace } from "@/src/core/dice/rollAttribution";
import { resolveCheckRoll } from "@/src/core/rules/action";
import { canCastSpell } from "@/src/core/rules/castableSpells";
import { consequenceVide } from "@/src/core/rules/afflictions";
import { HEURES_D_UN_JET, type NiveauLu } from "@/src/core/rules/competences";
import { contrecoup } from "@/src/core/rules/composer";
import { runEffectList } from "@/src/core/rules/effectList";
import { lireLeSort, nombresDeLaRecette, prixDuSort, type PrixDUnSort, type SortDuRuleset } from "@/src/core/rules/recettes";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { contrecoupDuLieu, partagerLesPoints, renfortDuLieu, renfortDuRituel } from "@/src/core/rules/lieuxDeMagie";
import { ressourceQuiCanalise } from "@/src/core/rules/magie";
import { prixDeLaPriere } from "@/src/core/rules/foi";
import { estActif, prixDuPret } from "@/src/core/rules/pacte";
import { FOI_FR } from "@/src/i18n/foiFr";
import { PACTE_FR } from "@/src/i18n/pacteFr";
import { RECETTES_FR } from "@/src/i18n/recettesFr";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { jouerLaConsequence, porteursDeLaCampagne, type MoteurDesAfflictions, type PorteurDAffliction } from "@/src/server/services/afflictionsEnBase";
import { avecLesNombresDuSort, recordRoll, type CharacterActionContext } from "@/src/server/services/characterActions";
import { jugerParSaFoi } from "@/src/server/services/foiEnJeu";
import { surPlace, type AideAuRituel } from "@/src/server/services/lieuxDeMagie";
import { lanceurSousSilence } from "@/src/server/services/silenceAuLancer";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { apprendre } from "@/src/server/services/pratique";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { serverRng } from "@/src/server/services/rng";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-32 (`specs/regles-sans-classes.md` §7.4 et §7.5) — payer un sort en
 * points quand la magie vient du monde : la réserve, le jet de Volonté de qui
 * force, le contrecoup. Le sort lui-même se joue ensuite par le chemin
 * ordinaire, sans emplacement.
 *
 * Coût (docs/QUOTAS.md) : l'état de jeu lu puis écrit ; forcé, un jet au
 * journal ; brisé, les porteurs de la campagne et les dégâts.
 */

/** V5-36 : un sort lancé à plusieurs, ou longtemps : qui prête ses points, et le nombre d'heures. */
export interface Rituel {
  heures: number;
  aides: readonly AideAuRituel[];
}

/** Ce que ce sort coûte à cette personne, là où elle est ; `null` : la magie ne vient pas du monde. */
export function prixPour(ctx: Pick<CharacterActionContext, "competences">, sort: SortDuRuleset, rituel: Rituel | null = null): PrixDUnSort | null {
  const c = ctx.competences;
  if (c?.magie && c.foi?.prieres.has(sort.cle)) return prixDeLaPriere(c.foi.cle, c.foi.niveau, sort.casting.level);
  if (c?.magie && c.pacte?.prets.has(sort.cle)) return prixDuPret(c.pacte.cle, c.pacte.niveau, sort.casting.level);
  return c?.magie ? prixDuSort(c.catalogue, c.lecteur, sort, c.magie.recettes[sort.cle] ?? 0, renfortDuLieu(c.magie.lieu) + (rituel ? renfortDuRituel(1 + rituel.aides.length, rituel.heures) : 0)) : null;
}

/** La réserve de points de cette personne : sa ressource et ce qu'il en reste ; `null` : elle n'a jamais canalisé. */
export async function reserveDeMagie(supabase: TypedClient, ctx: CharacterActionContext): Promise<{ key: string; max: number; reste: number; depenses: number } | null> {
  const r = ressourceQuiCanalise(ctx.competences?.catalogue ?? [], ctx.sheet.resources);
  if (!r) return null;
  const depenses = (await getEntityRuntimeState(supabase, ctx.entityId, ctx.campaignId)).resources[r.key] ?? 0;
  return { key: r.key, max: r.max, reste: Math.max(0, r.max - depenses), depenses };
}

/**
 * V5-50 — un sort joué par son bloc d'activation ou en réaction : la fiche aux
 * nombres de ce sort, là où la personne se trouve, et son prix. `null` : il ne
 * se paie pas en points (la magie vient des règles, ou une aptitude l'accorde).
 * Coût (docs/QUOTAS.md) : rien dans un jeu à classes ; sinon la fiche du sort et le lieu.
 */
export async function lireEnPoints(supabase: TypedClient, lue: CharacterActionContext, p: { campaignId: string; cle: string }): Promise<{ ctx: CharacterActionContext; prix: PrixDUnSort } | null> {
  if (!lue.competences?.magie || lue.sheet.grantedSpells.some((g) => g.key === p.cle)) return null;
  const sort = lireLeSort(p.cle, (await resolveEntryBlocksInRuleset(supabase, lue.rulesetId, p.cle))?.blocksByType);
  const ctx = await surPlace(supabase, lue, { campaignId: p.campaignId });
  const prix = sort && prixPour(ctx, sort);
  return sort && prix ? { ctx: avecLesNombresDuSort(ctx, sort), prix } : null;
}

/** Ce que ce sort prend à la réserve, s'il part sans jet : en réaction, on n'a pas le temps de forcer *(choix maison)*. `null` : hors de portée, ou plus assez de points. */
export function pointsSansForcer(ctx: CharacterActionContext, prix: PrixDUnSort, depenses: Readonly<Record<string, number>>): { key: string; points: number } | null {
  // V5-34, V5-35 : ni un dieu ni une puissance ne prêtent dans l'instant d'une réaction.
  if (prix.pret) return null;
  const r = ressourceQuiCanalise(ctx.competences?.catalogue ?? [], ctx.sheet.resources);
  return r && prix.effort.geste === "libre" && prix.points <= r.max - (depenses[r.key] ?? 0) ? { key: r.key, points: prix.points } : null;
}

/** Un d20 de la magie, lancé par le serveur et gardé au journal. */
export async function jetDeMagie(supabase: TypedClient, ctx: CharacterActionContext, lu: NiveauLu, dd: number, quoi: string): Promise<{ total: number; reussi: boolean }> {
  const jet = resolveCheckRoll({ modifier: lu.level, advantage: "normal" }, serverRng);
  await recordRoll(supabase, ctx.campaignId, {
    expression: jet.expression,
    ast: jet.ast,
    context: { mod: lu.level },
    result: jet.total,
    attribution: { entityId: ctx.entityId, kind: "check", naturalD20: naturalD20FromTrace(jet.trace) },
    detail: { who: ctx.entityName, what: `${quoi} (DD ${dd})`, trace: jet.trace },
  });
  return { total: jet.total, reussi: jet.total >= dd };
}

/** V5-42 : le combat où le sort part, déjà lu par l'appelant. */
export interface CombatDuLanceur {
  combatId: string;
  participant: CombatParticipantRow | null;
}

/**
 * La magie se retourne : la table du ruleset, ses dégâts et ses états, sur qui a lancé le sort.
 * `moteur` : qui les écrit, donné par l'appelant (ADR 0054 : pas de cycle ; une joueuse à la table n'écrit que par changement signé).
 */
export async function subirLeContrecoup(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; callerId: string; de: number; moteur: MoteurDesAfflictions; combat?: CombatDuLanceur | undefined }): Promise<string[]> {
  const { ctx } = p;
  const table = contrecoup(ctx.competences?.catalogue ?? [], p.de + contrecoupDuLieu(ctx.competences?.magie?.lieu));
  if (!table) return [];
  const joue = runEffectList({
    effects: table.effects,
    durableEffects: table.durable,
    actorId: ctx.entityId,
    targetIds: [ctx.entityId],
    ctx: { actors: { [ctx.entityId]: { conditions: [], features: [], numbers: { ...table.refs } } } },
    originId: "contrecoup",
    currentTurn: null,
    round: null,
    rng: serverRng,
    sharedDice: true,
  });
  if (!joue.ok) {
    console.error("Contrecoup injouable", ctx.rulesetId, joue.detail);
    return [];
  }
  const { moteur } = p;
  const seul: PorteurDAffliction = { cle: ctx.entityId, nom: ctx.entityName, entityId: ctx.entityId, participant: p.combat?.participant ?? null, estPj: true };
  const { porteurs, combatId } = p.combat ? { porteurs: [seul], combatId: p.combat.combatId } : await porteursDeLaCampagne(supabase, p.campaignId);
  const porteur = porteurs.find((x) => x.entityId === ctx.entityId) ?? seul;
  const degats = joue.effects.flatMap((e) => (e.action === "deal_damage" && e.amount > 0 ? [{ porteur: porteur.cle, montant: e.amount, type: e.damage_type ?? "" }] : []));
  await jouerLaConsequence(supabase, {
    campaignId: p.campaignId,
    callerId: p.callerId,
    combatId,
    porteurs: [porteur],
    consequence: { ...consequenceVide(), degats, poser: joue.applied.map((e) => ({ ...e, bearer: porteur.cle, ruleKey: "contrecoup" })) },
    avant: [],
    note: "Contrecoup",
    moteur,
  });
  // À terre n'a pas de durée : posé tel quel, comme un geste.
  const simples = joue.effects.flatMap((e): ResolvedEffect[] => (e.action === "apply_condition" ? [{ ...e, who: porteur.participant ? `participant:${porteur.participant.id}` : ctx.entityId }] : []));
  if (simples.length > 0) {
    await moteur.appliquer(supabase, {
      campaignId: p.campaignId,
      callerId: p.callerId,
      actor: porteur.participant ? null : { entityId: ctx.entityId, name: ctx.entityName, hpMax: ctx.sheet.hitPoints.max, speed: ctx.sheet.speed.value },
      scene: null,
      spend: null,
      effects: simples,
      note: "Contrecoup",
      fromEventId: null,
      combatId: porteur.participant ? combatId : null,
    });
  }
  const tiree = joue.effects.find((e) => e.action === "roll_table");
  return [RECETTES_FR.contrecoup((tiree?.action === "roll_table" ? tiree.entry : null) ?? "un choc", degats.reduce((n, d) => n + d.montant, 0))];
}

/** Ce que chacun paie, qui lance d'abord ; `null` : pas assez. */
const partager = (prix: PrixDUnSort, reserve: { reste: number }, rituel: Rituel | null): number[] | null => partagerLesPoints(prix.points, [reserve.reste, ...(rituel?.aides ?? []).map((a) => a.reste)]);

/** `no_channeling` : qui sait le sort sans avoir jamais canalisé n'a pas de points à rendre par le repos. */
export type RefusDePayer = "no_channeling" | "no_magic_points" | "beyond_mastery" | "no_favor" | "beyond_fervor" | "god_too_far" | "no_credit" | "beyond_pact";

/** V5-34 — pourquoi son dieu ne l'entend pas ; `null` : il l'entend. */
function refusDePrier(ctx: CharacterActionContext, prix: PrixDUnSort): RefusDePayer | null {
  const foi = ctx.competences?.foi;
  if (!foi?.foi || prix.effort.geste !== "libre") return "beyond_fervor";
  if (foi.entendu === false) return "god_too_far";
  return foi.foi.points >= prix.points ? null : "no_favor";
}

/** V5-35 — pourquoi la puissance ne prête pas ce sort ; `null` : elle le prête. */
function refusDEmprunter(ctx: CharacterActionContext, prix: PrixDUnSort): RefusDePayer | null {
  const pacte = ctx.competences?.pacte?.pacte;
  if (!estActif(pacte) || prix.effort.geste !== "libre") return "beyond_pact";
  return pacte.points >= prix.points ? null : "no_credit";
}

/** Avant tout dé : ce sort est-il à sa portée ? */
export async function refusDePayer(supabase: TypedClient, ctx: CharacterActionContext, prix: PrixDUnSort, rituel: Rituel | null = null): Promise<RefusDePayer | null> {
  if (prix.pret === "foi") return refusDePrier(ctx, prix);
  if (prix.pret === "pacte") return refusDEmprunter(ctx, prix);
  if (prix.effort.geste === "refus") return "beyond_mastery";
  // Même un sort devenu gratuit demande de savoir canaliser.
  const reserve = await reserveDeMagie(supabase, ctx);
  if (!reserve) return "no_channeling";
  return partager(prix, reserve, rituel) ? null : "no_magic_points";
}

/** Une heure de magie, partagée entre ce que le sort engage et la compétence qui canalise. */
export async function pratiquerLaMagie(supabase: TypedClient, ctx: CharacterActionContext, skills: readonly string[], /** V5-34 : prier n'apprend pas à canaliser. */ enPriant = false): Promise<void> {
  const cles = [...new Set([...skills, ...(enPriant ? [] : (ctx.competences?.catalogue ?? []).filter((c) => c.roles?.includes("channeling")).map((c) => c.key))])];
  try {
    // L'une après l'autre : chaque heure se lit et s'écrit dans le même état.
    for (const key of cles) await apprendre(supabase, ctx, { key, heures: HEURES_D_UN_JET / cles.length, sources: [{ kind: "stake" }] });
  } catch (err) {
    console.error("Heures de magie non créditées", ctx.entityId, err);
  }
}

/** Payer un sort connu. `part` : faux quand le forcer l'a brisé ; ses points sont alors perdus et le contrecoup subi. */
export async function payerEnPoints(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; callerId: string; nom: string; prix: PrixDUnSort; moteur: MoteurDesAfflictions; rituel?: Rituel | null; combat?: CombatDuLanceur | undefined }): Promise<{ part: boolean; faits: string[] } | { refus: RefusDePayer }> {
  const { ctx, prix } = p;
  if (prix.pret === "pacte") {
    const pact = (await getEntityRuntimeState(supabase, ctx.entityId, ctx.campaignId)).pact;
    const connu = ctx.competences?.pacte;
    const refus = refusDEmprunter(pact && connu ? { ...ctx, competences: { ...ctx.competences!, pacte: { ...connu, pacte: pact } } } : ctx, prix);
    if (refus || !pact) return { refus: refus ?? "no_credit" };
    if (prix.points > 0) await applyRuntimeStateChange(supabase, { entityId: ctx.entityId, campaignId: p.campaignId, patch: { pact: { ...pact, points: pact.points - prix.points } }, note: `${p.nom} : ${prix.points} point(s) de crédit`, actor: "player", actorUserId: p.callerId });
    await pratiquerLaMagie(supabase, ctx, prix.skills, true);
    return { part: true, faits: [PACTE_FR.sort(ctx.entityName, p.nom, pact.power.name, prix.points, pact.points - prix.points)] };
  }
  if (prix.pret === "foi") {
    // L'état frais : deux prières d'affilée ne se paient pas avec les mêmes points.
    const foi = (await getEntityRuntimeState(supabase, ctx.entityId, ctx.campaignId)).faith;
    const connue = ctx.competences?.foi;
    const refus = refusDePrier(foi && connue ? { ...ctx, competences: { ...ctx.competences!, foi: { ...connue, foi } } } : ctx, prix);
    if (refus || !foi) return { refus: refus ?? "no_favor" };
    if (prix.points > 0) await applyRuntimeStateChange(supabase, { entityId: ctx.entityId, campaignId: p.campaignId, patch: { faith: { ...foi, points: foi.points - prix.points } }, note: `${p.nom} : ${prix.points} point(s) de Faveur`, actor: "player", actorUserId: p.callerId });
    await pratiquerLaMagie(supabase, ctx, prix.skills, true);
    return { part: true, faits: [FOI_FR.priere(ctx.entityName, p.nom, prix.points, foi.points - prix.points)] };
  }
  const reserve = await reserveDeMagie(supabase, ctx);
  if (prix.effort.geste === "refus") return { refus: "beyond_mastery" };
  const parts = reserve && partager(prix, reserve, p.rituel ?? null);
  if (!reserve) return { refus: "no_channeling" };
  if (!parts) return { refus: "no_magic_points" };
  const [sienne = 0, ...leurs] = parts;
  if (sienne > 0) {
    await applyRuntimeStateChange(supabase, { entityId: ctx.entityId, campaignId: p.campaignId, patch: { resources: { [reserve.key]: reserve.depenses + sienne } }, note: `${p.nom} : ${sienne} point(s) de magie`, actor: "player", actorUserId: p.callerId });
  }
  for (const [i, a] of (p.rituel?.aides ?? []).entries()) {
    const part = leurs[i] ?? 0;
    if (part > 0) await applyRuntimeStateChange(supabase, { entityId: a.entityId, campaignId: p.campaignId, patch: { resources: { [a.key]: a.depenses + part } }, note: `Rituel, ${p.nom} : ${part} point(s) de magie`, actor: "player", actorUserId: p.callerId });
  }
  const faits = [RECETTES_FR.paye(ctx.entityName, p.nom, sienne, reserve.reste - sienne, prix.points === 0)];
  if (p.rituel) faits.unshift(RECETTES_FR.rituel(ctx.entityName, p.nom, p.rituel.heures, p.rituel.aides.map((a, i) => ({ nom: a.nom, points: leurs[i] ?? 0 }))));
  if (ctx.competences?.magie?.lieu?.source) faits.push(RECETTES_FR.source_naturelle);
  let part = true;
  if (prix.effort.geste === "forcer") {
    const jet = await jetDeMagie(supabase, ctx, ctx.competences!.lecteur.fond("will"), prix.effort.dd, `Volonté pour forcer ${p.nom}`);
    faits.push(RECETTES_FR.force(ctx.entityName, jet.total, prix.effort.dd, jet.reussi));
    part = jet.reussi;
    if (!part) faits.push(...(await subirLeContrecoup(supabase, { ctx, campaignId: p.campaignId, callerId: p.callerId, de: prix.effort.de, moteur: p.moteur, combat: p.combat })));
  }
  await pratiquerLaMagie(supabase, ctx, prix.skills);
  // V5-34 : ce que sa foi pense de qui lance un sort sans prier.
  faits.push(...(await jugerParSaFoi(supabase, ctx, ["channel"], p.callerId)));
  return { part, faits };
}

/** Payer un sort de la fiche dont on n'a que la clé (Se tenir prêt). Un refus se dit comme un sort qui ne part pas. */
export async function payerLeSortConnu(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; callerId: string; cle: string; nom: string; moteur: MoteurDesAfflictions }): Promise<{ part: boolean; faits: string[] }> {
  const sort = lireLeSort(p.cle, (await resolveEntryBlocksInRuleset(supabase, p.ctx.rulesetId, p.cle))?.blocksByType);
  const ctx = await surPlace(supabase, p.ctx, { campaignId: p.campaignId });
  const prix = sort ? prixPour(ctx, sort) : null;
  const paye = prix ? await payerEnPoints(supabase, { ...p, ctx, prix }) : ({ refus: "no_magic_points" } as const);
  return "refus" in paye ? { part: false, faits: [RECETTES_FR.horsDePortee(p.ctx.entityName, p.nom)] } : paye;
}

export type RefusALaTable = RefusDePayer | "spell_not_known" | "armor_untrained" | "mouth_not_free" | "no_campaign";
/** Un sort payé à la table : les nombres de ce sort (DD, attaque), et le niveau où il part (le sien, les points n'en achètent pas d'autre). */
export interface PaiementALaTable {
  part: boolean;
  faits: string[];
  saveDc: number;
  niveau: number;
}

/**
 * V5-42 — payer un sort lancé depuis la fiche ou l'écran de bataille ; `null` :
 * il ne se paie pas en points (la magie vient des règles, ou une aptitude
 * l'accorde). Tout ce qui empêcherait le sort de partir se vérifie avant de
 * prendre un point : l'appelant le lance ensuite sans emplacement (`free`).
 *
 * Coût (docs/QUOTAS.md) : rien quand la magie vient des règles ; sinon la fiche
 * du sort, le lieu, et ce que coûte `payerEnPoints`.
 */
export async function payerALaTable(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string | null; callerId: string; cle: string; locale: Locale; moteur: MoteurDesAfflictions; combat?: CombatDuLanceur; rituel?: Rituel | null },
): Promise<PaiementALaTable | { refus: RefusALaTable } | null> {
  if (!p.ctx.competences?.magie || p.ctx.sheet.grantedSpells.some((g) => g.key === p.cle)) return null;
  if (!p.campaignId) return { refus: "no_campaign" };
  const { campaignId, callerId } = p;
  if (!canCastSpell(p.ctx.spellcastingData?.known, [], p.cle)) return { refus: "spell_not_known" };
  if (p.ctx.sheet.armureSansFormation) return { refus: "armor_untrained" };
  const [fiche, ctx, noms] = await Promise.all([resolveEntryBlocksInRuleset(supabase, p.ctx.rulesetId, p.cle), surPlace(supabase, p.ctx, { campaignId }), resolveRuleNames(supabase, p.ctx.rulesetId, p.locale, [p.cle])]);
  const sort = lireLeSort(p.cle, fiche?.blocksByType);
  const prix = sort && prixPour(ctx, sort, p.rituel ?? null);
  if (!sort || !prix) return { refus: "spell_not_known" };
  if (sort.casting.components.includes("V") && (await lanceurSousSilence(supabase, { campaignId, entityId: ctx.entityId, callerIsGm: false }))) return { refus: "mouth_not_free" };
  const paye = await payerEnPoints(supabase, { ctx, campaignId, callerId, nom: noms.get(p.cle) ?? p.cle, prix, rituel: p.rituel ?? null, moteur: p.moteur, combat: p.combat });
  return "refus" in paye ? paye : { ...paye, saveDc: nombresDeLaRecette(ctx.competences!.lecteur, prix.skills).saveDc, niveau: sort.casting.level };
}

export const REFUS_DE_PAYER_FR: Readonly<Record<RefusALaTable, string>> = {
  no_channeling: "Ce sort est connu, mais le personnage n'a jamais canalisé : il lui faut d'abord s'entraîner à la compétence qui canalise.",
  no_magic_points: "Plus assez de points de magie pour ce sort : le repos les rend.",
  beyond_mastery: "Ce sort dépasse de trop loin ce que le personnage maîtrise : même en forçant, il ne part pas.",
  no_favor: "Plus assez de Faveur pour cette prière : les rites et les actes que la foi valorise la rendent.",
  beyond_fervor: "Cette prière demande plus de Ferveur que le personnage n'en a : elle reste sans réponse.",
  god_too_far: "Les dieux sont loin : on ne les entend qu'en terre sacrée ou dans un lieu de culte.",
  no_credit: "Plus assez de crédit auprès de la puissance : il faut lui en demander davantage, ou rendre le service dû.",
  beyond_pact: "Ce sort demande un lien plus fort avec la puissance : elle ne le prête pas encore.",
  spell_not_known: "Ce sort n'est pas connu par ce personnage.",
  armor_untrained: "Une armure portée sans formation empêche de lancer des sorts : il faut d'abord la retirer.",
  mouth_not_free: "Dans une zone de Silence, un sort à composante verbale ne peut pas être lancé.",
  no_campaign: "Cette magie se lance dans une partie : ouvre la fiche depuis sa campagne.",
};
