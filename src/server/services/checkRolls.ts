import { avantageDeSauvegardeDeLaFiche, avantageDeTestDeLaFiche, supplementsDeLaCompetence, totalDeLaFiche } from "@/src/core/rules/jetsDeLaFiche";
import { naturalD20FromTrace } from "@/src/core/dice/rollAttribution";
import "server-only";
import { estUnTestSocial } from "@/src/core/rules/influence";
import { charmeeParLePersonnage } from "@/src/server/services/charmesALaTable";
import { perceptionConditions } from "@/src/core/rules/perception";
import { DD_SE_CACHER } from "@/src/core/rules/cache";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { definitionsDEtatsDuRuleset } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { ABILITY_LABELS, SKILL_ABILITIES, usesProficiency, type Ability, type BonusDie, type Skill, type Source } from "@/src/core/rules/sheet";
import { SKILL_LABELS_FR } from "@/src/i18n/fr";
import { resolveCheckRoll, type AdvantageState } from "@/src/core/rules/action";
import type { TraceStep } from "@/src/core/formula/evaluate";
import type { DieType } from "@/src/core/dice/roll";
import { advantagePairFromTrace, buildToolFormula, toolVerdict, type AdvantagePair } from "@/src/core/dice/diceTool";
import { parseFormula } from "@/src/core/formula/parser";
import { evaluate } from "@/src/core/formula/evaluate";
import { formatFormulaNode } from "@/src/core/formula/format";
import { resolveCharacterActionContext, getOrInitializeRuntimeState, changeInspiration } from "@/src/server/services/characterActions";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { eventsForCheck, eventsForSave } from "@/src/core/rules/gameEvents";
import { fireTriggersForCharacter } from "@/src/server/services/triggerRuntime";
import type { DerivedSheet } from "@/src/core/rules/sheet";
import type { FiredEvent, ResolvedEffect } from "@/src/core/rules/triggers";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { canUserEditEntityById, isWorldAdmin } from "@/src/server/services/permissions";
import { getEntityById, type EntitySummary } from "@/src/server/repos/entities";
import { getCampaignById, getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { insertDiceRoll, type DiceRollVisibility } from "@/src/server/repos/diceRolls";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { serverRng } from "@/src/server/services/rng";
import { interveneOnRoll, nomsDesReactions, selfReactorPool } from "@/src/server/services/rollWindows";
import { combinerTous, demandeUneSource, immunitesDEtat, profilDEtats, raisonsDeSauvegarde, sauvegardeSelonEtats, testSelonEtats, type ProfilDEtats } from "@/src/core/rules/etats";
import { caracteristiqueDeLaCompetence } from "@/src/core/rules/fichePratique";
import { FOND_DE_LA_CARACTERISTIQUE, D20_DU_TALENT_FIABLE, plancherDuD20DuTest, talentFiable } from "@/src/core/rules/competences";
import { apprendreDuJet } from "@/src/server/services/pratique";
import { conditionsWithSource } from "@/src/core/rules/forcedSaveFailure";
import { listCombatParticipants, listCombatsForCampaign } from "@/src/server/repos/combats";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { getCombatParticipantById } from "@/src/server/repos/combats";
import { effetsDuCombat, marquesSurLaCible } from "@/src/server/services/marquesEtTransferts";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { lisLesMarques, marquesDe, testEnSituation, type FaitsDuJet } from "@/src/core/rules/situation";
import { briquesDeLEffet } from "@/src/core/rules/durableEffects";
import { receivedAurasFor } from "@/src/server/services/combatAuras";

type TypedClient = SupabaseClient<Database>;

/**
 * V2-M11 (Lot M, volet de lancer de des) : jets de test/competence/
 * sauvegarde/initiative depuis une fiche, plus un jet libre sans fiche
 * (reserve du volet). Reutilise ce qui existe deja plutot que d'inventer
 * une seconde voie : `resolveCharacterActionContext` (meme fiche derivee
 * que les boutons d'attaque, V1-B5), `canUserEditEntityById` (meme regle
 * que "qui peut editer cette fiche" — rouler pour un personnage est un
 * geste du meme ordre), `resolveCheckRoll` (meme d20+modificateur qu'une
 * attaque, jamais de critique).
 */

export type CheckRollErrorReason = "not_found" | "forbidden";
export type CheckRollResult = { ok: true; roll: RollOutcome } | { ok: false; reason: CheckRollErrorReason };

export interface RollOutcome {
  who: string;
  what: string;
  chips: Source[];
  total: number;
  expression: string;
  dc: number | null;
  verdict: "success" | "fail" | null;
  hidden: boolean;
  /** V2-M11 (volet) : affichage immediat cote client (forme des des, valeurs individuelles) sans attendre l'evenement Realtime — meme structure que `dice_rolls.detail.trace`, jamais recalculee. */
  trace: TraceStep[];
  /** V3.1-33 : les deux d20 d'un jet avec avantage ou desavantage, et lequel est garde ; `null` sans avantage. */
  pair: AdvantagePair | null;
  /** V3.1-33 : le d20 garde (l'or d'une reussite au 20 naturel) ; `null` sans d20 unique. */
  naturalD20: number | null;
  /** V3.1-33 : DD prive du MJ — la valeur n'est rendue qu'a lui (cette reponse), jamais ecrite dans le jet que les joueurs lisent. */
  dcPrivate: boolean;
  /** false si `campaignId` etait nul (fiche vue hors campagne, meme convention que `rollWeaponAttack` — characterActions.ts) : le jet a eu lieu mais n'est pas ecrit dans `dice_rolls`, donc absent du volet et de l'historique. */
  recorded: boolean;
  /**
   * V3-B2 : ce que ce jet a reveille, pour que la boucle de tour puisse
   * l'APPLIQUER. Absent presque toujours — il faut une fiche qui porte un
   * declencheur, un verdict et un DD. Les appelants plus anciens (boutons
   * de fiche, volet de des) l'ignorent : un jet isole ne change rien a la
   * partie, et c'est voulu.
   */
  triggers?: FiredForRoll;
  /** V3.1-163 (ADR 0075) : une fenêtre de réaction s'est ouverte sur ce jet ; rien n'est encore enregistré, la suite viendra à sa reprise. */
  rollWindowId?: string;
  /** V4-173 : la créature Cachée qu'un test de Perception visé a trouvée. */
  revealed?: string;
}

/** V3.1-163 : ce qu'il faut pour rejouer un jet de la fiche à la reprise d'une fenêtre. */
export type SheetCheckReplay =
  | { fn: "ability"; ability: Ability }
  | { fn: "skill"; skill: Skill }
  | { fn: "save"; ability: Ability }
  | { fn: "competence"; competence: string };

interface RollParams {
  entityId: string;
  campaignId: string | null;
  callerId: string;
  advantage: AdvantageState;
  dc: number | null;
  /**
   * Jet secret. V3.1-33 (ADR 0038) : permis a tous — `gm` pour le MJ,
   * `roller` (le lanceur et le MJ) pour un joueur ; la RLS le garantit.
   */
  hidden: boolean;
  /** V3.1-33 : DD que les joueurs ne lisent pas. Ignore si l'appelant n'est pas MJ. */
  dcPrivate?: boolean;
  /** V3.1-33 : relance payee par l'Inspiration heroique — le libelle le dit. */
  reroll?: boolean;
  locale: Locale;
  /** V5-20 : l'appelant crédite lui-même les heures de pratique de ce jet (la boucle du solo). */
  sansPratique?: true;
  /** V3.1-163 : la reprise d'une fenêtre rejoue le jet modifié par les réactions, sans relancer ni rouvrir de fenêtre. */
  preset?: { natural: number | null; total: number };
}

/** Qui lit un jet secret : le MJ seul s'il vient du MJ, sinon le lanceur et le MJ (V3.1-33, ADR 0038). */
export function secretVisibility(hidden: boolean, isAdmin: boolean): DiceRollVisibility {
  if (!hidden) return "public";
  return isAdmin ? "gm" : "roller";
}

const REROLL_SUFFIX = " — relance (Inspiration héroïque)";

/** "Cet appelant peut-il rouler pour cette fiche" — meme regle que l'editer (PJ revendique, MJ, ou fiche accordee), jamais une regle parallele. */
async function requireCanRollForEntity(
  supabase: TypedClient,
  params: { entityId: string; callerId: string }
): Promise<{ ok: true; worldId: string; entity: EntitySummary } | { ok: false; reason: CheckRollErrorReason }> {
  const entity = await getEntityById(supabase, params.entityId);
  if (!entity) return { ok: false, reason: "not_found" };
  const allowed = await canUserEditEntityById(supabase, { entityId: params.entityId, userId: params.callerId });
  if (!allowed) return { ok: false, reason: "forbidden" };
  return { ok: true, worldId: entity.world_id, entity };
}

/** Les paramètres d'un jet, sans le jet déjà lancé : ce qu'on rejouera. */
function sansPreset(params: RollParams): Omit<RollParams, "preset"> {
  const rest: RollParams = { ...params };
  delete rest.preset;
  return rest;
}

function verdictFor(total: number, dc: number | null): "success" | "fail" | null {
  if (dc === null) return null;
  return total >= dc ? "success" : "fail";
}

/**
 * Ce qu'un jet a reveille. Rendu a l'appelant — la boucle de tour (V3-B2)
 * l'applique — ET consigne avec le jet dans `dice_rolls.detail`.
 */
export interface FiredForRoll {
  effects: ResolvedEffect[];
  failures: unknown[];
  rejected: unknown[];
  trace: string[];
}

/**
 * Fait partir les declencheurs d'un jet resolu, et rend de quoi les
 * consigner. `null` quand il n'y a rien a dire — le cas de loin le plus
 * frequent aujourd'hui, aucune fiche ne portant encore de declencheur.
 *
 * Les effets sont RENDUS, jamais appliques ici (V3-B2 s'en charge) : un
 * bouton de fiche qui lance un de ne doit pas changer la partie dans son
 * dos. Une panne ici n'emporte jamais le jet : le de a ete lance, son
 * resultat est acquis, et le perdre pour une regle maison cassee serait le
 * pire des echanges.
 */
/** Exportee pour V3-B5 (`turnIntent.resolveIntentRequest`) : le chemin "annoncé/volet" fait partir les mêmes déclencheurs que le chemin "fiche", jamais une seconde implémentation. */
export async function fireForRoll(
  supabase: TypedClient,
  emit: { ctx: CharacterActionContext; sheet: DerivedSheet; events: (p: boolean, t: number, d: number) => FiredEvent[] } | undefined,
  verdict: "success" | "fail" | null,
  total: number,
  dc: number | null
): Promise<FiredForRoll | null> {
  if (!emit || verdict === null || dc === null) return null;
  const [event] = emit.events(verdict === "success", total, dc);
  if (!event) return null;

  try {
    const runtime = emit.ctx.campaignId ? (await getOrInitializeRuntimeState(supabase, emit.ctx, { persist: true })).state : undefined;
    const out = await fireTriggersForCharacter(supabase, {
      rulesetId: emit.ctx.rulesetId,
      subject: emit.ctx.entityId,
      sheet: emit.sheet,
      runtime,
      event,
      ...(emit.ctx.campaignId ? { garde: { entityId: emit.ctx.entityId, campaignId: emit.ctx.campaignId } } : {}),
    });
    if (out.effects.length === 0 && out.failures.length === 0 && out.rejected.length === 0) return null;
    return { effects: out.effects, failures: out.failures, rejected: out.rejected, trace: out.trace };
  } catch (err) {
    // Jamais muet (CLAUDE.md) : consigne avec le jet, et le jet survit.
    return { effects: [], failures: [{ reason: err instanceof Error ? err.message : String(err) }], rejected: [], trace: [] };
  }
}

async function recordAndBuildOutcome(
  supabase: TypedClient,
  params: {
    campaignId: string | null;
    /** V3.1-89 : le personnage du jet et sa nature, pour les statistiques. */
    entityId: string;
    kind: "check" | "save";
    who: string;
    what: string;
    chips: Source[];
    /** V3.1-156 (ADR 0074) : dés de bonus de la fiche (Bénédiction), lancés avec le d20. */
    dice?: readonly BonusDie[];
    advantage: AdvantageState;
    dc: number | null;
    hidden: boolean;
    isAdmin: boolean;
    dcPrivate: boolean;
    /**
     * V3-A2 : ce que ce jet EMET une fois resolu. Absent pour un jet libre
     * ou sans DD — sans verdict, il n'y a ni reussite ni echec a annoncer.
     * Le moteur de declencheurs part ICI plutot que chez chaque appelant :
     * un seul endroit ou un jet devient un evenement.
     */
    emit?: {
      ctx: CharacterActionContext;
      sheet: DerivedSheet;
      events: (passed: boolean, total: number, dc: number) => FiredEvent[];
    };
    /** V3.1-163 : de quoi ouvrir une fenêtre de réaction (le jet du personnage, ses seules réactions) et le rejouer. */
    react?: { callerId: string; locale: Locale; replay: SheetCheckReplay; params: Omit<RollParams, "preset">; preset?: RollParams["preset"] };
    /** V3.2-269 : le test emploie une maîtrise de compétence (Savoir-faire) ; absent : non. */
    proficient?: boolean;
    /** V4-197 : la compétence du test, pour une réaction qui la filtre (Présence imposante). */
    skill?: string;
    /** V4-105 (D9) : la sauvegarde est ratée d'office par un état (Paralysé, Étourdi…) ; son nom. Aucun dé n'est lancé. */
    echecDOffice?: string;
    /** V4-130 (Puissance indomptable) : le total ne descend pas sous ce plancher (la valeur de Force). */
    plancher?: { value: number; label: string };
    /** V5-20 : la compétence du ruleset qui a porté ce jet ; elle y gagne ses heures. Absente avec un ruleset à classes. */
    pratique?: string | null | undefined;
    /** V4-197 (Forme stellaire : Dragon) : le d20 compte au moins cette valeur. */
    plancherDuD20?: { value: number; label: string };
  }
): Promise<RollOutcome> {
  const modifier = params.chips.reduce((sum, c) => sum + c.value, 0);
  const rolled = params.echecDOffice
    ? { total: 0, ast: parseFormula("0"), expression: `ratée d'office (${params.echecDOffice})`, trace: [{ text: `ratée d'office : ${params.echecDOffice}`, value: 0 }] as TraceStep[] }
    : params.react?.preset
    ? {
        total: params.react.preset.total,
        ast: parseFormula(String(Math.max(0, params.react.preset.total))),
        expression: `${params.react.preset.total} (après réaction)`,
        trace: [{ text: "d20", value: params.react.preset.natural ?? params.react.preset.total }] as TraceStep[],
      }
    : resolveCheckRoll({ modifier, advantage: params.advantage, bonusDice: params.dice }, serverRng);
  let { total, trace } = rolled;
  const { ast, expression } = rolled;
  const naturelTire = params.plancherDuD20 && !params.echecDOffice && !params.react?.preset ? naturalD20FromTrace(trace) : undefined;
  if (params.plancherDuD20 && naturelTire !== undefined && naturelTire !== null && naturelTire < params.plancherDuD20.value) {
    total += params.plancherDuD20.value - naturelTire;
    trace = [...trace, { text: `${params.plancherDuD20.label} : le d20 compte ${params.plancherDuD20.value}`, value: total }];
  }
  if (params.plancher && !params.echecDOffice && total < params.plancher.value) {
    total = params.plancher.value;
    trace = [...trace, { text: params.plancher.label, value: params.plancher.value }];
  }

  // V3.1-163 (ADR 0075) : le d20 est connu, rien n'est écrit — le personnage peut-il réagir sur son propre jet ?
  if (params.react && !params.react.preset && !params.echecDOffice && params.campaignId && params.emit) {
    const natural = naturalD20FromTrace(trace) ?? null;
    const { pool, combat } = await selfReactorPool(supabase, {
      campaignId: params.campaignId,
      entityId: params.entityId,
      userId: params.isAdmin ? null : params.react.callerId,
      callerIsGm: params.isAdmin,
      loaded: params.emit.ctx,
      locale: params.react.locale,
    });
    const r = await interveneOnRoll(supabase, {
        callerIsGm: params.isAdmin,
      campaignId: params.campaignId,
      combat,
      roll: { kind: params.kind === "save" ? "save" : "check", roller: params.entityId, target: null, natural, total, critRange: 20, ac: null, dc: params.dc, acBonus: 0, damage: null, ...(params.proficient ? { proficient: true } : {}), ...(params.skill ? { skill: params.skill } : {}) },
      pool,
      label: `${params.who} — ${params.what} : ${total}`,
      resume: { replay: params.react.replay, params: params.react.params },
      origin: "sheet_check",
      locale: params.react.locale,
    });
    if (r.kind === "window") {
      return {
        who: params.who, what: params.what, chips: params.chips, total, expression, dc: params.dc, verdict: null, hidden: params.hidden,
        pair: advantagePairFromTrace(trace), naturalD20: natural, dcPrivate: params.dcPrivate, recorded: false, trace, rollWindowId: r.windowId,
      };
    }
    if (r.automatic.length > 0) {
      total = r.roll.total;
      trace = [...trace, { text: `${nomsDesReactions(pool, r.automatic)} : d20 ${r.roll.natural ?? "?"}`, value: total }];
    }
  }
  const verdict = params.echecDOffice ? "fail" : verdictFor(total, params.dc);

  // Les declencheurs partent AVANT l'enregistrement, pour que leur sortie
  // parte avec le jet dans le journal : un jet et ce qu'il a reveille se
  // relisent ensemble, jamais dans deux lignes a recoller.
  const fired = await fireForRoll(supabase, params.emit, verdict, total, params.dc);

  if (params.campaignId) {
    const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
    await insertDiceRoll(supabase, {
      sessionId,
      campaignId: params.campaignId,
      expression,
      ast: ast as unknown as Json,
      context: { modifier } as unknown as Json,
      result: total,
      detail: {
        who: params.who,
        what: params.what,
        chips: params.chips,
        // DD prive : les joueurs lisent « contre DD ? », jamais la valeur (regle 5).
        dc: params.dcPrivate ? null : params.dc,
        ...(params.dcPrivate ? { dcPrivate: true } : {}),
        verdict,
        trace,
        ...(fired ? { triggers: fired } : {}),
      } as unknown as Json,
      rolledBy: "player",
      visibilityLevel: secretVisibility(params.hidden, params.isAdmin),
      attribution: { entityId: params.entityId, kind: params.kind, naturalD20: naturalD20FromTrace(trace) },
    });
  }

  // V5-20 : dans la boucle du solo, c'est le tour qui crédite, une fois l'état d'avant relevé (`praticienDuTour`).
  if (params.pratique && params.emit && !params.react?.params.sansPratique) await apprendreDuJet(supabase, params.emit.ctx, { key: params.pratique, total, dc: params.dc });

  return {
    who: params.who,
    what: params.what,
    chips: params.chips,
    total,
    expression,
    dc: params.dc,
    verdict,
    hidden: params.hidden,
    pair: advantagePairFromTrace(trace),
    naturalD20: naturalD20FromTrace(trace) ?? null,
    dcPrivate: params.dcPrivate,
    recorded: params.campaignId !== null,
    trace,
    ...(fired ? { triggers: fired } : {}),
  };
}

/**
 * V4-105 (suite) — les états du personnage : ceux de son état de jeu (posés à
 * la main ou par le combat, synchronisés avec sa ligne d'initiative) et ceux
 * que posent ses effets qui durent, avec leur source. Les modificateurs des
 * effets eux-mêmes passent déjà par la fiche : seuls ceux des ÉTATS se lisent
 * ici, jamais deux fois. Coût : une lecture de l'état de jeu ; trois de plus
 * seulement s'il porte Charmé, Effrayé ou Empoigné en combat.
 */
async function etatsDuPersonnage(supabase: TypedClient, ctx: CharacterActionContext, qui: { callerIsGm: boolean; locale: Locale }): Promise<ProfilDEtats> {
  const [state, definitions] = await Promise.all([getEntityRuntimeState(supabase, ctx.entityId, ctx.campaignId), definitionsDEtatsDuRuleset(supabase, ctx.rulesetId)]);
  // Un état à source posé à la main (« par qui ? ») vit sur la ligne de combat : seulement alors, on la relit pour connaître la source.
  let surLaLigne: { payload: unknown }[] = [];
  if (ctx.campaignId && state.conditions.some((c) => demandeUneSource(c, definitions))) {
    const enCours = (await listCombatsForCampaign(supabase, ctx.campaignId)).find((c) => c.status === "running");
    const ligne = enCours ? (await listCombatParticipants(supabase, enCours.id)).find((l) => l.entity_id === ctx.entityId) : undefined;
    if (ligne) surLaLigne = await listFeatureEffectsForBearers(supabase, { campaignId: ctx.campaignId, entityIds: [], participantIds: [ligne.id] });
  }
  // V4-146 : un état dont il est immunisé ne compte pas : sa fiche (sa propre Aura de dévotion), et, s'il porte un état en
  // combat, les auras des PJ posés près de lui (Aura de courage d'un allié), lues comme l'Aura de protection.
  const recues = ctx.campaignId && state.conditions.length > 0 ? await receivedAurasFor(supabase, { entityId: ctx.entityId, campaignId: ctx.campaignId, locale: qui.locale, callerIsGm: qui.callerIsGm, self: ctx }) : [];
  const immunites = [...ctx.sheet.conditionImmunities, ...immunitesDEtat(recues.flatMap((e) => e.modifiers))];
  return profilDEtats({ conditions: conditionsWithSource(state.conditions, surLaLigne), effets: ctx.activeEffects.map(briquesDeLEffet), immunites, definitions });
}

/** V4-197 (Forme stellaire : Dragon) — le d20 d'un test de cette caractéristique compte au moins la valeur de la fiche. */
function plancherDuD20(ctx: CharacterActionContext, ability: Ability, skill?: Skill): { plancherDuD20?: { value: number; label: string } } {
  const v = plancherDuD20DuTest(ctx.sheet, ability, skill);
  return v ? { plancherDuD20: { value: v, label: "Plancher du d20" } } : {};
}

/** V4-130 — Puissance indomptable : le plancher d'un test ou d'une sauvegarde de Force (la valeur de Force), s'il compte. */
function plancherDeForce(ctx: CharacterActionContext, test: Parameters<typeof totalDeLaFiche>[1]): { plancher?: { value: number; label: string } } {
  const plancher = totalDeLaFiche(ctx.sheet, test, Number.NEGATIVE_INFINITY);
  return Number.isFinite(plancher) ? { plancher: { value: plancher, label: "Puissance indomptable" } } : {};
}

/** « (désavantage : Empoisonné) » pour le libellé du jet ; vide quand les états ne changent rien. */
function mentionDesEtats(avantage: AdvantageState, raisons: readonly string[]): string {
  if (avantage === "normal" || raisons.length === 0) return "";
  return ` (${avantage === "advantage" ? "avantage" : "désavantage"} : ${raisons.join(", ")})`;
}

export async function rollAbilityCheck(
  supabase: TypedClient,
  params: RollParams & { ability: Ability }
): Promise<CheckRollResult> {
  const check = await requireCanRollForEntity(supabase, params);
  if (!check.ok) return check;
  const isAdmin = await isWorldAdmin(supabase, { worldId: check.worldId, userId: params.callerId });
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { ok: false, reason: "not_found" };

  // V3.1-46 : le jet de caractéristique de la fiche (Touche-à-tout compris), pas le seul modificateur.
  const chips: Source[] = ctx.sheet.abilityChecks[params.ability].sources;
  const etats = testSelonEtats(await etatsDuPersonnage(supabase, ctx, { callerIsGm: isAdmin, locale: params.locale }), { ability: params.ability });
  const roll = await recordAndBuildOutcome(supabase, {
    campaignId: params.campaignId,
    entityId: check.entity.id,
    kind: "check",
    who: check.entity.name,
    what: `Test de ${ABILITY_LABELS[params.ability]}` + mentionDesEtats(etats.avantage, etats.raisons) + (params.reroll ? REROLL_SUFFIX : ""),
    chips,
    dice: ctx.sheet.abilityChecks[params.ability].dice,
    // V4-130 : l'avantage de la fiche (la Rage aux tests de Force) compte aussi.
    advantage: combinerTous(params.advantage, etats.avantage, avantageDeTestDeLaFiche(ctx.sheet, { kind: "ability", key: params.ability })),
    ...plancherDeForce(ctx, { kind: "ability", key: params.ability }),
    ...plancherDuD20(ctx, params.ability),
    pratique: ctx.competences?.lecteur.fond(FOND_DE_LA_CARACTERISTIQUE[params.ability]).key,
    dc: params.dc,
    hidden: params.hidden,
    isAdmin,
    dcPrivate: (params.dcPrivate ?? false) && isAdmin,
    react: { callerId: params.callerId, locale: params.locale, replay: { fn: "ability", ability: params.ability }, params: sansPreset(params), preset: params.preset },
    emit: {
      ctx,
      sheet: ctx.sheet,
      events: (passed, total, dc) =>
        eventsForCheck({ who: ctx.entityId, kind: "ability", key: params.ability, ability: params.ability, passed, total, dc }),
    },
  });
  return { ok: true, roll };
}

/**
 * V4-173 (ex-V4-141) — les faits d'un test qui vise une créature : les marques que le personnage lui a posées
 * (Marque du chasseur), ses états. Lus seulement si une règle de la fiche demande une marque (`lisLesMarques`).
 * `cible` : une ligne de combat (`participant:<id>`) ou une entité présente (`<id>`, hors combat).
 * Coût (docs/QUOTAS.md) : les effets de la ligne ou de l'entité visée (une lecture), la ligne en combat.
 */
export async function faitsDuTestVise(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; cible: string; callerIsGm: boolean }): Promise<{ faits: FaitsDuJet; label: string | null } | null> {
  if (!lisLesMarques(p.ctx.sheet.situationalModifiers)) return null;
  if (p.cible.startsWith("participant:")) {
    const ligne = await getCombatParticipantById(supabase, p.cible.slice("participant:".length));
    if (!ligne) return null;
    // Les effets du combat comme pour une attaque : directement pour le MJ, par une demande signée pour un joueur.
    const lignes = await listCombatParticipants(supabase, ligne.combat_id);
    const pcEntityIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: ligne.combat_id, participants: lignes, pcEntityIds, callerIsGm: p.callerIsGm });
    const { marques, situations } = marquesSurLaCible(effets, ligne, p.ctx.entityId, pcEntityIds);
    const etats = Array.isArray(ligne.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [];
    return { faits: { situations, marques, cible: etats }, label: ligne.label };
  }
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [p.cible], participantIds: [] });
  const effets = rows.flatMap((row) => effectFromRow(row, p.cible) ?? []);
  const { marques, situations } = marquesDe(effets, p.ctx.entityId);
  return { faits: { situations, marques }, label: null };
}

export async function rollSkillCheck(
  supabase: TypedClient,
  params: RollParams & {
    skill: Skill;
    /** V4-173 (ex-V4-141) : la créature cherchée ou pistée (`participant:<id>` ou l'id de son entité). */
    cible?: string | null;
  }
): Promise<CheckRollResult> {
  const check = await requireCanRollForEntity(supabase, params);
  if (!check.ok) return check;
  const isAdmin = await isWorldAdmin(supabase, { worldId: check.worldId, userId: params.callerId });
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { ok: false, reason: "not_found" };

  const skillResult = ctx.sheet.skills[params.skill];
  const governingAbility = ABILITY_LABELS[SKILL_ABILITIES[params.skill]];
  const etats = testSelonEtats(await etatsDuPersonnage(supabase, ctx, { callerIsGm: isAdmin, locale: params.locale }), { ability: SKILL_ABILITIES[params.skill] });
  // V4-173 (ex-V4-141) : contre la créature visée, les modificateurs en situation de la fiche (la Marque du chasseur).
  // V4-195 : `entity:<id>` (l'entité charmée visée hors combat) se lit comme l'id nu d'une entité présente.
  const cibleLue = params.cible?.startsWith("entity:") ? params.cible.slice("entity:".length) : params.cible;
  const vise = cibleLue && params.campaignId ? await faitsDuTestVise(supabase, { ctx, campaignId: params.campaignId, cible: cibleLue, callerIsGm: isAdmin }) : null;
  const enSituation = vise ? testEnSituation(ctx.sheet, params.skill, SKILL_ABILITIES[params.skill], vise.faits) : null;
  // V4-195 (Charmé à la table, esquisse A) : la créature cochée « Charmé par toi » ; le serveur vérifie le charme.
  const charme = params.cible && params.campaignId && estUnTestSocial(params.skill) ? await charmeeParLePersonnage(supabase, { campaignId: params.campaignId, sourceId: ctx.entityId, cible: params.cible, callerIsGm: isAdmin }) : null;
  const libelleVise = vise?.label ?? charme?.label ?? null;
  const contre = libelleVise ? ` contre ${libelleVise}` : "";
  const parLaSituation = (enSituation && enSituation.avantage !== "normal" ? mentionDesEtats(enSituation.avantage, enSituation.raisons) : "") + (charme?.charmee ? " (sous son charme : avantage)" : "");
  const roll = await recordAndBuildOutcome(supabase, {
    campaignId: params.campaignId,
    entityId: check.entity.id,
    kind: "check",
    who: check.entity.name,
    what: `${SKILL_LABELS_FR[params.skill]} — test de ${governingAbility}${contre}` + mentionDesEtats(etats.avantage, etats.raisons) + parLaSituation + (params.reroll ? REROLL_SUFFIX : ""),
    chips: skillResult.sources,
    dice: skillResult.dice,
    proficient: usesProficiency(skillResult),
    skill: params.skill,
    advantage: combinerTous(params.advantage, etats.avantage, avantageDeTestDeLaFiche(ctx.sheet, { kind: "skill", key: params.skill }), enSituation?.avantage ?? "normal", charme?.charmee ? "advantage" : "normal"),
    ...plancherDeForce(ctx, { kind: "skill", key: params.skill, ability: SKILL_ABILITIES[params.skill] }),
    ...plancherDuD20(ctx, SKILL_ABILITIES[params.skill], params.skill),
    pratique: ctx.competences?.lecteur.test(params.skill).key,
    dc: params.dc,
    hidden: params.hidden,
    isAdmin,
    dcPrivate: (params.dcPrivate ?? false) && isAdmin,
    react: { callerId: params.callerId, locale: params.locale, replay: { fn: "skill", skill: params.skill }, params: sansPreset(params), preset: params.preset },
    emit: {
      ctx,
      sheet: ctx.sheet,
      events: (passed, total, dc) =>
        eventsForCheck({
          who: ctx.entityId,
          kind: "skill",
          key: params.skill,
          ability: SKILL_ABILITIES[params.skill],
          passed,
          total,
          dc,
        }),
    },
  });
  // V4-173 (esquisse 1A) : un test de Perception réussi contre une créature Cachée la trouve (règles 2024 : Chercher
  // contre le total de son Se cacher, DD 15 à défaut). Écrit directement par le MJ, par un changement signé pour un joueur.
  if (params.skill === "perception" && params.cible?.startsWith("participant:") && params.campaignId && !roll.rollWindowId) {
    const ligne = await getCombatParticipantById(supabase, params.cible.slice("participant:".length));
    const caches = (Array.isArray(ligne?.conditions) ? ligne.conditions : []).filter((c): c is string => typeof c === "string" && perceptionConditions([c])[0] === "hidden");
    if (ligne && caches.length > 0 && roll.total >= (ligne.stealth_total ?? DD_SE_CACHER)) {
      await applyResolvedEffects(supabase, {
        campaignId: params.campaignId,
        callerId: params.callerId,
        actor: null,
        scene: null,
        spend: null,
        effects: caches.map((key) => ({ action: "remove_condition" as const, who: `participant:${ligne.id}`, key })),
        note: `${check.entity.name} trouve ${ligne.label}`,
        fromEventId: null,
        combatId: ligne.combat_id,
        ...(isAdmin ? {} : { signedWrites: { ownEntityIds: new Set([ctx.entityId]) } }),
      });
      return { ok: true, roll: { ...roll, revealed: ligne.label } };
    }
  }
  return { ok: true, roll };
}

/**
 * V5-27 (`specs/regles-sans-classes.md` §2.3) — le jet d'une compétence par
 * son nom (« Natation »), dans un jeu de règles sans classes : son niveau, ou
 * la moitié de sa meilleure voisine, sous les états qui pèsent sur son fond.
 */
export async function rollCompetenceCheck(supabase: TypedClient, params: RollParams & { competence: string }): Promise<CheckRollResult> {
  const check = await requireCanRollForEntity(supabase, params);
  if (!check.ok) return check;
  const isAdmin = await isWorldAdmin(supabase, { worldId: check.worldId, userId: params.callerId });
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  const c = ctx?.competences?.catalogue.find((x) => x.key === params.competence);
  if (!ctx?.competences || !c) return { ok: false, reason: "not_found" };
  const lu = ctx.competences.lecteur.lire(c.key);
  const ability = caracteristiqueDeLaCompetence(c);
  const plus = supplementsDeLaCompetence(ctx.sheet, c.checks);
  const etats = testSelonEtats(await etatsDuPersonnage(supabase, ctx, { callerIsGm: isAdmin, locale: params.locale }), { ability });
  const roll = await recordAndBuildOutcome(supabase, {
    campaignId: params.campaignId,
    entityId: check.entity.id,
    kind: "check",
    who: check.entity.name,
    what: `Test : ${c.name}` + mentionDesEtats(etats.avantage, etats.raisons) + (params.reroll ? REROLL_SUFFIX : ""),
    chips: [{ label: lu.borrowed ? `${lu.name} (la moitié)` : c.name, value: lu.level }, ...plus.chips],
    dice: plus.dice,
    proficient: lu.level > 0 && !lu.borrowed,
    advantage: combinerTous(params.advantage, etats.avantage, avantageDeTestDeLaFiche(ctx.sheet, { kind: "ability", key: ability }), plus.avantage),
    ...(talentFiable(lu) ? { plancherDuD20: { value: D20_DU_TALENT_FIABLE, label: "Plancher du d20" } } : {}),
    // Jamais pratiquée, elle apprend quand même : c'est elle qu'on essaie, pas sa voisine.
    pratique: c.key,
    dc: params.dc,
    hidden: params.hidden,
    isAdmin,
    dcPrivate: (params.dcPrivate ?? false) && isAdmin,
    react: { callerId: params.callerId, locale: params.locale, replay: { fn: "competence", competence: c.key }, params: sansPreset(params), preset: params.preset },
    emit: { ctx, sheet: ctx.sheet, events: (passed, total, dc) => eventsForCheck({ who: ctx.entityId, kind: "skill", key: c.key, ability, passed, total, dc }) },
  });
  return { ok: true, roll };
}

export async function rollSavingThrow(
  supabase: TypedClient,
  params: RollParams & { ability: Ability }
): Promise<CheckRollResult> {
  const check = await requireCanRollForEntity(supabase, params);
  if (!check.ok) return check;
  const isAdmin = await isWorldAdmin(supabase, { worldId: check.worldId, userId: params.callerId });
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { ok: false, reason: "not_found" };

  const saveResult = ctx.sheet.savingThrows[params.ability];
  // V4-105 (D9) : ratée d'office (Paralysé contre Force ou Dextérité), ou avec l'avantage, le désavantage des états (Entravé : Dextérité).
  const profil = await etatsDuPersonnage(supabase, ctx, { callerIsGm: isAdmin, locale: params.locale });
  const parSesEtats = sauvegardeSelonEtats(profil, params.ability);
  const avantageDesEtats: AdvantageState = parSesEtats === "advantage" || parSesEtats === "disadvantage" ? parSesEtats : "normal";
  const nomsDesEtats = raisonsDeSauvegarde(profil, params.ability);
  const roll = await recordAndBuildOutcome(supabase, {
    campaignId: params.campaignId,
    entityId: check.entity.id,
    kind: "save",
    who: check.entity.name,
    what: `Sauvegarde de ${ABILITY_LABELS[params.ability]}` + mentionDesEtats(avantageDesEtats, nomsDesEtats) + (params.reroll ? REROLL_SUFFIX : ""),
    chips: saveResult.sources,
    dice: saveResult.dice,
    // V4-130 : l'avantage de la fiche (Rage, Sens du danger sauf Neutralisé) compte aussi.
    advantage: combinerTous(params.advantage, avantageDesEtats, avantageDeSauvegardeDeLaFiche(ctx.sheet, params.ability, profil.etats)),
    ...plancherDeForce(ctx, { kind: "save", key: params.ability }),
    pratique: parSesEtats === "fail" ? null : ctx.competences?.lecteur.fond(FOND_DE_LA_CARACTERISTIQUE[params.ability]).key,
    ...(parSesEtats === "fail" ? { echecDOffice: nomsDesEtats.join(", ") } : {}),
    dc: params.dc,
    hidden: params.hidden,
    isAdmin,
    dcPrivate: (params.dcPrivate ?? false) && isAdmin,
    react: { callerId: params.callerId, locale: params.locale, replay: { fn: "save", ability: params.ability }, params: sansPreset(params), preset: params.preset },
    emit: {
      ctx,
      sheet: ctx.sheet,
      events: (passed, total, dc) => eventsForSave({ who: ctx.entityId, passed, total, dc }),
    },
  });
  return { ok: true, roll };
}

export async function rollInitiativeCheck(supabase: TypedClient, params: RollParams): Promise<CheckRollResult> {
  const check = await requireCanRollForEntity(supabase, params);
  if (!check.ok) return check;
  const isAdmin = await isWorldAdmin(supabase, { worldId: check.worldId, userId: params.callerId });
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { ok: false, reason: "not_found" };

  // Un test de Dextérité, plus ce que les règles posent sur `initiative` (Athlète accompli : l'avantage, Vigilant : un bonus).
  // L'avantage de la fiche se combine à celui demandé : ils s'annulent s'ils s'opposent, jamais ne s'empilent.
  const initiative = ctx.sheet.initiative;
  // V4-105 (suite) : un test de Dextérité, donc les états qui pèsent sur les tests (Empoisonné) et sur l'Initiative (Neutralisé, Invisible).
  const etats = testSelonEtats(await etatsDuPersonnage(supabase, ctx, { callerIsGm: isAdmin, locale: params.locale }), { ability: "dex", initiative: true });
  const roll = await recordAndBuildOutcome(supabase, {
    campaignId: params.campaignId,
    entityId: check.entity.id,
    kind: "check",
    who: check.entity.name,
    what: "Initiative" + mentionDesEtats(etats.avantage, etats.raisons),
    chips: initiative.sources,
    dice: initiative.dice,
    advantage: combinerTous(params.advantage, initiative.rollState, etats.avantage),
    dc: params.dc,
    hidden: params.hidden,
    isAdmin,
    dcPrivate: (params.dcPrivate ?? false) && isAdmin,
  });
  await apprendreDuJet(supabase, ctx, { key: ctx.competences?.lecteur.fond("reflexes").key, total: roll.total, dc: roll.dc });
  return { ok: true, roll };
}

export type HeroicRerollCheck = { kind: "ability"; ability: Ability } | { kind: "skill"; skill: Skill } | { kind: "save"; ability: Ability } | { kind: "competence"; competence: string };
export type HeroicRerollResult = CheckRollResult | { ok: false; reason: "no_inspiration" };

/**
 * V3.1-33 — bande d'apres-jet (decision A du 5 octobre) : un test rate se
 * relance en depensant l'Inspiration heroique. Le serveur retire le point
 * PUIS lance le nouveau jet (regle 8) ; le client ne fournit ni valeur ni
 * resultat. Le point se depense meme quand l'interrupteur « inspiration »
 * des joueurs est coupe : c'est la regle qui le consomme, pas une
 * correction a la main (ADR 0043). « Une fois par jet » est tenu par
 * l'ecran ; le serveur, lui, ne laisse jamais depenser un point absent.
 */
export async function rerollWithHeroicInspiration(
  supabase: TypedClient,
  params: Omit<RollParams, "campaignId" | "reroll"> & { campaignId: string; check: HeroicRerollCheck }
): Promise<HeroicRerollResult> {
  const access = await requireCanRollForEntity(supabase, params);
  if (!access.ok) return access;
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  if (state.inspiration < 1) return { ok: false, reason: "no_inspiration" };

  await changeInspiration(supabase, { entityId: params.entityId, campaignId: params.campaignId, delta: -1, actorUserId: params.callerId });

  const rollParams = { ...params, reroll: true };
  if (params.check.kind === "skill") return rollSkillCheck(supabase, { ...rollParams, skill: params.check.skill });
  if (params.check.kind === "competence") return rollCompetenceCheck(supabase, { ...rollParams, competence: params.check.competence });
  if (params.check.kind === "save") return rollSavingThrow(supabase, { ...rollParams, ability: params.check.ability });
  return rollAbilityCheck(supabase, { ...rollParams, ability: params.check.ability });
}

export type FreeformRollErrorReason = "invalid_pool" | "advantage_needs_one_d20";
export type FreeformRollResult = { ok: true; roll: RollOutcome } | { ok: false; reason: FreeformRollErrorReason };

/**
 * Jet libre de l'outil de des (V2-M11, etendu par V3.1-33, ADR 0035) :
 * des empiles, modificateur, avantage / desavantage sur le d20, libelle, DD
 * et secret. Le serveur lance (regle 8) ; le client n'envoie jamais un
 * resultat. N'importe quel membre de la campagne peut en faire un (RLS
 * `dice_rolls_insert`) ; seul le MJ pose un DD prive.
 */
export async function rollFreeformCheck(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    pool: Partial<Record<DieType, number>>;
    who: string;
    hidden: boolean;
    modifier?: number;
    advantage?: AdvantageState;
    /** Le nom du bouton qui a pre-rempli l'outil (« Dague — touche ») ; « Jet libre » sinon. */
    label?: string | null;
    dc?: number | null;
    dcPrivate?: boolean;
  }
): Promise<FreeformRollResult> {
  const modifier = params.modifier ?? 0;
  const built = buildToolFormula({ pool: params.pool, modifier, advantage: params.advantage ?? "normal" });
  if (!built.ok) return { ok: false, reason: built.reason === "empty_pool" ? "invalid_pool" : built.reason };

  const campaign = await getCampaignById(supabase, params.campaignId);
  const isAdmin = campaign ? await isWorldAdmin(supabase, { worldId: campaign.world_id, userId: params.callerId }) : false;

  // meme moteur que les autres jets (formule -> AST -> evaluate), jamais un
  // calcul manuel parallele.
  const ast = parseFormula(built.formula);
  const { value: total, trace } = evaluate(ast, {}, serverRng, "roll");
  const expression = formatFormulaNode(ast);

  const dc = params.dc ?? null;
  const verdict = toolVerdict({ total, dc, hasD20: (params.pool.d20 ?? 0) > 0 });
  const dcPrivate = (params.dcPrivate ?? false) && isAdmin && dc !== null;
  const what = params.label?.trim() || "Jet libre";
  const chips: Source[] = modifier !== 0 ? [{ label: "Modificateur", value: modifier }] : [];
  const naturalD20 = naturalD20FromTrace(trace);

  // V3.1-89 : un jet libre va au personnage que le lanceur a réclamé dans
  // cette campagne ; sans personnage (le MJ), il n'est attribué à personne.
  const [sessionId, claimedEntityId] = await Promise.all([
    getOrOpenSessionForCampaign(supabase, params.campaignId),
    getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.callerId }),
  ]);
  await insertDiceRoll(supabase, {
    sessionId,
    campaignId: params.campaignId,
    expression,
    ast: ast as unknown as Json,
    context: { modifier } as unknown as Json,
    result: total,
    detail: {
      who: params.who,
      what,
      chips,
      trace,
      dc: dcPrivate ? null : dc,
      ...(dcPrivate ? { dcPrivate: true } : {}),
      verdict,
    } as unknown as Json,
    rolledBy: isAdmin ? "gm" : "player",
    visibilityLevel: secretVisibility(params.hidden, isAdmin),
    attribution: { entityId: claimedEntityId, kind: "free", naturalD20 },
  });

  return {
    ok: true,
    roll: {
      who: params.who,
      what,
      chips,
      total,
      expression,
      dc,
      verdict,
      hidden: params.hidden,
      pair: advantagePairFromTrace(trace),
      naturalD20: naturalD20 ?? null,
      dcPrivate,
      recorded: true,
      trace,
    },
  };
}

/**
 * V3.1-35 — les dés de l'accueil, hors de tout monde : le serveur lance
 * (règle 8), mais rien n'est écrit (pas de campagne, donc ni journal ni
 * statistiques). Même formule et même verdict que le jet de l'outil.
 */
export function rollFreeformUnrecorded(params: {
  pool: Partial<Record<DieType, number>>;
  modifier: number;
  advantage: AdvantageState;
  label: string | null;
  dc: number | null;
}): FreeformRollResult {
  const built = buildToolFormula({ pool: params.pool, modifier: params.modifier, advantage: params.advantage });
  if (!built.ok) return { ok: false, reason: built.reason === "empty_pool" ? "invalid_pool" : built.reason };
  const ast = parseFormula(built.formula);
  const { value: total, trace } = evaluate(ast, {}, serverRng, "roll");
  const verdict = toolVerdict({ total, dc: params.dc, hasD20: (params.pool.d20 ?? 0) > 0 });
  return {
    ok: true,
    roll: {
      who: "Vous",
      what: params.label?.trim() || "Jet libre",
      chips: params.modifier !== 0 ? [{ label: "Modificateur", value: params.modifier }] : [],
      total,
      expression: formatFormulaNode(ast),
      dc: params.dc,
      verdict,
      hidden: false,
      pair: advantagePairFromTrace(trace),
      naturalD20: naturalD20FromTrace(trace) ?? null,
      dcPrivate: false,
      recorded: false,
      trace,
    },
  };
}

/** V2-M11 : nom du PJ revendique par ce compte dans cette campagne, pour attribuer un jet libre — "MJ" si aucun (voir l'appelant). */
export async function getClaimedCharacterName(
  supabase: TypedClient,
  params: { campaignId: string; userId: string }
): Promise<string | null> {
  const entityId = await getClaimedCharacterEntityId(supabase, params);
  if (!entityId) return null;
  const entity = await getEntityById(supabase, entityId);
  return entity?.name ?? null;
}
