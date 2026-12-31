import "server-only";
import { nomsDesLanguesPour } from "@/src/server/services/languesDuRuleset";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { resolveCheckRoll } from "@/src/core/rules/action";
import { SKILL_ABILITIES, usesProficiency, type Skill } from "@/src/core/rules/sheet";
import { abilityModifier } from "@/src/core/rules/combat";
import { ACTIONS_SRD, outilSrd } from "@/src/core/rules/actionsSrd";
import { attitudeDnd, cleDInfluenceRatee, comprendLaPersonne, estUneInfluence, influenceExigeDEtreCompris, testDInfluence, type AttitudeDnd } from "@/src/core/rules/influence";
import { ceQuOnApprend, competencePourLaCreature } from "@/src/core/rules/etudier";
import { coutDeLEquipement, testAvecOutil, usageDOutil } from "@/src/core/rules/outils";
import { dcForTier } from "@/src/core/rules/checkDifficulty";
import { facetsRevealedByCheck } from "@/src/core/rules/facetReveal";
import { saitReconnaitre } from "@/src/core/rules/competences";
import { defensesEnMots } from "@/src/core/rules/reveler";
import { typeDeCreatureSrd } from "@/src/core/rules/targetRestriction";
import { zActionsBlockData, zStatBlockBlockData, zTraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { getActiveCombatForCampaign, getCombatById, getCombatParticipantById, listCombatParticipants, updateCombatParticipant, listPlayerCombatViewRows, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getCampaignById, getClaimedCharacterEntityId, isCampaignGm, listCampaignCharacters, listCampaignIdsForCharacter } from "@/src/server/repos/campaigns";
import { resolveEquipmentData } from "@/src/server/services/resolvedRuleset";
import { orderParticipants } from "@/src/server/services/combatOrder";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { insertDiceRoll } from "@/src/server/repos/diceRolls";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { getCampaign } from "@/src/server/services/campaigns";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { actionEnPlusDuMonstre, interagirPour, reecrireLesUsagesDuTour, spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";
import { EMPTY_TURN_USAGE, zTurnUsage } from "@/src/core/rules/rollWindow";
import { ONCE_ORDRE_DES_EFFETS, type PreferenceDOrdre } from "@/src/core/rules/effetsSimultanes";
import { serverRng } from "@/src/server/services/rng";
import { COMPETENCES_DE_CHERCHER } from "@/src/core/rules/solPiege";
import { chercherLeSolPiege } from "@/src/server/services/solPiegeTable";
import { SKILL_LABELS_FR } from "@/src/i18n/fr";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/** Ce qu'on joue : l'interaction gratuite, Influencer, Étudier, Chercher, ou Utiliser un outil. */
export type ActionRestante =
  | { kind: "interaction" }
  | { kind: "influence"; cibleId: string; skill: Skill; /** Le MJ seul : la créature accepte ou refuse sans test. */ disposition?: "disposee" | "reticente" }
  | { kind: "study"; cibleId: string }
  /** V4-195 (Croissance d'épines) : Chercher, un test de Sagesse ; perce les sols piégés du plan. */
  | { kind: "search"; skill: Skill }
  | { kind: "utilize"; outil: string; usage: string };

export type ActionRestanteResult =
  | { ok: true; texte: string; over: boolean; interdit: string | null; jet: { total: number; dd: number; reussi: boolean } | null }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" | "not_gm" | "bad_target" | "bad_tool" };

/** Une cible du menu : la créature, et ce qu'on peut faire d'elle. */
export interface CibleDesActions {
  id: string;
  label: string;
  /** La compétence de savoir de son type (Étudier) ; `null` : aucun domaine ne la couvre, ou type inconnu. */
  etude: Skill | null;
  /** Les compétences d'Influence permises sur elle (le Dressage seulement sur une Bête ou une Monstruosité). */
  influences: Skill[];
}

export interface OptionsDesActions {
  cibles: CibleDesActions[];
  /** Les outils du sac qui ont un usage au SRD, avec leurs usages et leurs DD. */
  outils: { cle: string; nom: string; maitrise: boolean; usages: { cle: string; nom: string; dd: number }[] }[];
}

/** Qui appelle, et la ligne qu'il fait agir : le MJ pour tous, une joueuse pour son seul PJ (comme `playCommonAction`). */
async function acces(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; userId: string },
): Promise<{ ok: true; combat: CombatRow; lignes: CombatParticipantRow[]; row: CombatParticipantRow; callerIsGm: boolean } | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" }> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId })) === "ok";
  let lignes: CombatParticipantRow[];
  if (callerIsGm) {
    const row = await getCombatParticipantById(supabase, params.participantId);
    if (!row || row.combat_id !== combat.id) return { ok: false, reason: "not_found" };
    lignes = await listCombatParticipants(supabase, combat.id);
  } else {
    const mine = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    if (!mine) return { ok: false, reason: "no_character" };
    const vue = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.participantId);
    if (!vue) return { ok: false, reason: "not_found" };
    if (vue.side !== "ally" || vue.entity_id !== mine) return { ok: false, reason: "not_yours" };
    lignes = await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  }
  const row = lignes.find((l) => l.id === params.participantId);
  return row ? { ok: true, combat, lignes, row, callerIsGm } : { ok: false, reason: "not_found" };
}

/** Le profil d'une créature du combat : son Intelligence, son type (clé du SRD), ses compétences et caractéristiques. */
async function profilDeLaLigne(
  supabase: TypedClient,
  row: CombatParticipantRow,
  worldId: string,
  locale: Locale,
): Promise<{ int: number | null; type: string | null; skills: { name: string; bonus: number }[]; abilities: Record<string, number> | null; langues: string | null }> {
  if (row.rule_key) {
    const entry = await getRuleEntryForWorld(supabase, worldId, row.rule_key, locale);
    const stat = zStatBlockBlockData.safeParse(entry?.blocks.find((b) => b.blockType === "stat_block")?.data);
    if (stat.success) return { int: stat.data.abilities.int, type: typeDeCreatureSrd(stat.data.creature_type), skills: stat.data.skills ?? [], abilities: stat.data.abilities, langues: stat.data.languages ?? null };
  } else if (row.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [row.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (lu?.success) return { int: lu.data.abilities.int, type: typeDeCreatureSrd(lu.data.creature_type), skills: Object.entries(lu.data.skills ?? {}).map(([name, bonus]) => ({ name, bonus })), abilities: lu.data.abilities, langues: lu.data.languages ?? null };
  }
  return { int: null, type: null, skills: [], abilities: null, langues: null };
}

const NOMS_DE_COMPETENCE: Partial<Record<Skill, RegExp>> = {
  persuasion: /^persuasion$/i,
  deception: /^(deception|tromperie)$/i,
  intimidation: /^intimidation$/i,
  performance: /^(performance|repr[ée]sentation)$/i,
  animal_handling: /^(animal handling|dressage)$/i,
  arcana: /^(arcana|arcanes)$/i,
  history: /^(history|histoire)$/i,
  nature: /^nature$/i,
  religion: /^religion$/i,
  investigation: /^investigation$/i,
};

/** Le modificateur d'un test : la fiche d'un PJ, sinon la compétence écrite d'une créature, sinon sa caractéristique. */
function modificateurDuTest(ctx: CharacterActionContext | null, profil: Awaited<ReturnType<typeof profilDeLaLigne>> | null, skill: Skill): { mod: number; etat: "normal" | "advantage" | "disadvantage"; des: CharacterActionContext["sheet"]["skills"][Skill]["dice"] } {
  if (ctx) {
    const s = ctx.sheet.skills[skill];
    return { mod: s.mod, etat: s.rollState, des: s.dice };
  }
  const motif = NOMS_DE_COMPETENCE[skill];
  const ecrit = motif && profil ? profil.skills.find((k) => motif.test(k.name.trim())) : undefined;
  if (ecrit) return { mod: ecrit.bonus, etat: "normal", des: [] };
  return { mod: abilityModifier(profil?.abilities?.[SKILL_ABILITIES[skill]] ?? 10), etat: "normal", des: [] };
}

const ATTITUDE_FR: Record<AttitudeDnd, string> = { amicale: "amicale", indifferente: "indifférente", hostile: "hostile" };

/**
 * V4-90 — ce que le menu propose (esquisse A) : les autres créatures du combat
 * (Influencer, Étudier) et les outils du sac du PJ (Utiliser). Lu à
 * l'ouverture du menu seulement. Coût : l'accès, les lignes, la fiche du PJ,
 * le bloc de stats de chaque autre créature.
 */
export async function optionsDesActionsRestantes(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; userId: string; locale: Locale },
): Promise<{ ok: true; options: OptionsDesActions } | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" }> {
  const a = await acces(supabase, params);
  if (!a.ok) return a;
  const campaign = await getCampaign(supabase, params.campaignId);
  if (!campaign) return { ok: false, reason: "not_found" };
  // Une joueuse ne voit pas les créatures masquées (règle 5) : la vue signée les porte déjà filtrées.
  // V4-166 : un objet posé (des chausse-trappes, l'Arme spirituelle) n'est pas une créature à influencer ni à étudier.
  const autres = a.lignes.filter((l) => l.id !== a.row.id && !estObjetDeSort(l) && !(l.hidden_from_players && !a.callerIsGm));
  const profils = await Promise.all(autres.map((l) => profilDeLaLigne(supabase, l, campaign.worldId, params.locale)));
  const cibles = autres.map((l, i) => ({
    id: l.id,
    label: l.label,
    etude: competencePourLaCreature(profils[i]!.type),
    influences: ACTIONS_SRD.influencer.competences.filter((s) => estUneInfluence(s, profils[i]!.type)),
  }));
  const ctx = a.row.entity_id ? await resolveCharacterActionContext(supabase, a.row.entity_id, params.campaignId, params.locale) : null;
  const dansLeSac = new Set(
    (ctx?.inventoryData?.items ?? []).flatMap((item) => {
      const ref = (item as { ref?: { kind: string; key?: string } }).ref;
      return ref?.kind === "rule" && ref.key ? [ref.key] : [];
    }),
  );
  const outils = [...dansLeSac].flatMap((cle) => {
    const o = outilSrd(cle);
    return o ? [{ cle, nom: o.nom, maitrise: ctx?.sheet.toolProficiencies.includes(cle) ?? false, usages: o.usages.map((u) => ({ cle: u.cle, nom: u.nom, dd: u.dd })) }] : [];
  });
  return { ok: true, options: { cibles, outils } };
}

/**
 * V4-90 — jouer à la table l'interaction gratuite, Influencer, Étudier ou
 * Utiliser un outil (esquisse A, choix de l'auteur). Le serveur lance le dé
 * (règle 8) et fixe le DD : l'Influence d'après l'Intelligence et le camp de
 * la créature (un ennemi est Hostile, un allié Amical) ; l'Étude, la
 * compétence du type de la créature contre un DD moyen ; l'outil, le DD de son
 * usage et la règle des outils. Accorder ou refuser sans test reste au MJ.
 * Chaque geste paie l'action (l'interaction, d'abord la gratuite du tour).
 *
 * Coût : l'accès, les lignes, la fiche du PJ, un bloc de stats, une écriture
 * du compte de tour, un jet, une ligne de journal ; l'Étude d'une fiche du
 * wiki réussie, ses facettes découvertes (une lecture, une écriture).
 */
export async function jouerActionRestante(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; userId: string; locale: Locale; action: ActionRestante },
): Promise<ActionRestanteResult> {
  const a = await acces(supabase, params);
  if (!a.ok) return a;
  const { combat, lignes, row, callerIsGm } = a;
  const campaign = await getCampaign(supabase, params.campaignId);
  if (!campaign) return { ok: false, reason: "not_found" };
  const ctx = row.entity_id ? await resolveCharacterActionContext(supabase, row.entity_id, params.campaignId, params.locale) : null;
  const qui = ctx?.entityName ?? row.label;
  const action = params.action;

  const journal = async (note: string) =>
    journalCombatEvent(supabase, combat, { target: "participant", targetId: row.id, before: row, after: row, note, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });

  if (action.kind === "interaction") {
    // V4-195 (Hâte) : Utiliser un objet entre dans l'action en plus (la fiche d'un PJ, les effets d'un monstre).
    const hate = ctx ? ctx.sheet.actionEnPlusLimitee === true : await actionEnPlusDuMonstre(supabase, { campaignId: params.campaignId, participantId: row.id, callerIsGm });
    const r = await interagirPour(supabase, { campaignId: params.campaignId, actor: { participantId: row.id }, gratuitesParTour: ACTIONS_SRD.interaction.gratuitesParTour, callerIsGm, callerId: params.userId, ...(hate ? { actionLimitee: true } : {}) });
    const texte = r?.interdit
      ? `${qui} ne peut pas interagir avec un objet (${r.interdit}).`
      : r?.actionLimitee
        ? `${qui} interagit encore avec un objet, avec l'action en plus de Hâte.`
        : r?.payee === "action"
        ? `${qui} interagit encore avec un objet : l'interaction gratuite est prise, celle-ci coûte l'action${r.over ? " (déjà dépensée)" : ""}.`
        : `${qui} interagit avec un objet (interaction gratuite du tour).`;
    await journal(texte);
    return { ok: true, texte, over: r?.over === true, interdit: r?.interdit ?? null, jet: null };
  }

  // Les trois autres sont l'action du tour.
  const paie = async () => spendTurnBudgetFor(supabase, { campaignId: params.campaignId, actor: { participantId: row.id }, kind: "action", attacksPerAction: ctx?.sheet.attacksPerAction ?? 1, callerIsGm, callerId: params.userId });

  // `dd` : `null` pour un test sans DD du moteur (Chercher) : le jet se range sans verdict.
  const lancer = async (p: { quoi: string; mod: number; etat: "normal" | "advantage" | "disadvantage"; des: CharacterActionContext["sheet"]["skills"][Skill]["dice"]; dd: number | null }) => {
    const jet = resolveCheckRoll({ modifier: p.mod, advantage: p.etat, bonusDice: p.des }, serverRng);
    const reussi = p.dd !== null && jet.total >= p.dd;
    const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
    await insertDiceRoll(supabase, {
      sessionId,
      campaignId: params.campaignId,
      expression: jet.expression,
      ast: jet.ast as Json,
      context: { mod: p.mod, ...(p.dd !== null ? { dc: p.dd } : {}) },
      result: jet.total,
      detail: { who: qui, what: p.quoi, trace: jet.trace, ...(p.dd !== null ? { dc: p.dd, verdict: reussi ? "success" : "fail" } : {}) } as unknown as Json,
      rolledBy: callerIsGm ? "gm" : "player",
      visibilityLevel: "public",
      attribution: { entityId: row.entity_id, kind: "check" },
    });
    return { total: jet.total, dd: p.dd ?? 0, reussi };
  };

  if (action.kind === "utilize") {
    const usage = usageDOutil(action.outil, action.usage);
    const outil = outilSrd(action.outil);
    if (!usage || !outil) return { ok: false, reason: "bad_tool" };
    const skill = usage.competence ?? null;
    const base = ctx ? ctx.sheet.abilities[usage.caracteristique].mod : 0;
    const t = testAvecOutil({ bonusDeBase: base, bonusDeMaitrise: ctx?.sheet.proficiencyBonus ?? 0, outilMaitrise: ctx?.sheet.toolProficiencies.includes(action.outil) ?? false, competenceMaitrisee: skill && ctx ? usesProficiency(ctx.sheet.skills[skill]) : false });
    // La compétence maîtrisée sans l'outil : son bonus vaut mieux que la caractéristique seule.
    const mod = Math.max(t.bonus, skill && ctx ? ctx.sheet.skills[skill].mod : t.bonus);
    const r = await paie();
    if (r?.interdit) {
      const texte = `${qui} ne peut pas utiliser ${outil.nom.toLowerCase()} (${r.interdit}).`;
      await journal(texte);
      return { ok: true, texte, over: true, interdit: r.interdit, jet: null };
    }
    const jet = await lancer({ quoi: `${outil.nom} : ${usage.nom}`, mod, etat: t.avantage ? "advantage" : "normal", des: [], dd: usage.dd });
    const texte = `${qui} — ${outil.nom}, ${usage.nom} : ${jet.total} contre DD ${jet.dd}${t.avantage ? " (avantage : outil et compétence maîtrisés)" : ""}, ${jet.reussi ? "réussite" : "échec"}.`;
    await journal(texte);
    return { ok: true, texte, over: r?.over === true, interdit: null, jet };
  }

  if (action.kind === "search") {
    if (!COMPETENCES_DE_CHERCHER.includes(action.skill)) return { ok: false, reason: "bad_target" };
    const r = await paie();
    if (r?.interdit) {
      const texte = `${qui} ne peut pas chercher (${r.interdit}).`;
      await journal(texte);
      return { ok: true, texte, over: true, interdit: r.interdit, jet: null };
    }
    const m = modificateurDuTest(ctx, ctx ? null : await profilDeLaLigne(supabase, row, campaign.worldId, params.locale), action.skill);
    // Pas de DD fixé par le moteur pour une fouille quelconque : le total se dit, le MJ dit ce qu'on trouve ; un sol piégé du plan a le sien.
    const total = (await lancer({ quoi: `Chercher (${SKILL_LABELS_FR[action.skill]})`, mod: m.mod, etat: m.etat, des: m.des, dd: null })).total;
    const pcEntityIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    const percees = await chercherLeSolPiege(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds, callerIsGm, ligne: row, skill: action.skill, total });
    const texte = `${qui} cherche (${SKILL_LABELS_FR[action.skill]}) : ${total}.${percees.length > 0 ? ` ${qui} reconnaît que le sol est piégé : ${percees.join(", ")}.` : " Le MJ dit ce qu'on trouve."}`;
    await journal(texte);
    return { ok: true, texte, over: r?.over === true, interdit: null, jet: null };
  }

  const cible = lignes.find((l) => l.id === action.cibleId);
  if (!cible || cible.id === row.id || (cible.hidden_from_players && !callerIsGm)) return { ok: false, reason: "bad_target" };
  const profil = await profilDeLaLigne(supabase, cible, campaign.worldId, params.locale);
  const profilDuLanceur = ctx ? profil : await profilDeLaLigne(supabase, row, campaign.worldId, params.locale);

  if (action.kind === "influence") {
    if (!estUneInfluence(action.skill, profil.type)) return { ok: false, reason: "bad_target" };
    if (action.disposition && !callerIsGm) return { ok: false, reason: "not_gm" };
    // V4-185 : déjà ratée de cette manière ce combat : l'essai n'a pas lieu, rien n'est payé (le MJ peut toujours accorder).
    const cleRatee = cleDInfluenceRatee(cible.id, action.skill);
    const usage = zTurnUsage.safeParse(row.turn_usage);
    if (!action.disposition && usage.success && usage.data.once[cleRatee] !== undefined) {
      const texte = `${cible.label} a déjà repoussé ${qui} de cette manière (${SKILL_LABELS_FR[action.skill]}) : pas de nouvel essai avant 24 heures.`;
      await journal(texte);
      return { ok: true, texte, over: false, interdit: null, jet: null };
    }
    const r = await paie();
    if (r?.interdit) {
      const texte = `${qui} ne peut pas influencer ${cible.label} (${r.interdit}).`;
      await journal(texte);
      return { ok: true, texte, over: true, interdit: r.interdit, jet: null };
    }
    if (action.disposition) {
      const texte = action.disposition === "disposee" ? `${cible.label} accède à la demande de ${qui}, sans test.` : `${cible.label} refuse la demande de ${qui}, sans test.`;
      await journal(texte);
      return { ok: true, texte, over: r?.over === true, interdit: null, jet: null };
    }
    // V4-183 : tromper ou persuader une créature qui ne comprend pas le personnage n'a pas lieu (l'action est déjà payée : elle a parlé).
    if (influenceExigeDEtreCompris(action.skill) && comprendLaPersonne(profil.langues, ctx?.languages ?? ["common"], await nomsDesLanguesPour(supabase, params.campaignId, ctx?.languages)) === false) {
      const texte = `${cible.label} ne comprend pas ce que ${qui} lui dit : ${SKILL_LABELS_FR[action.skill]} impossible sans une langue commune.`;
      await journal(texte);
      return { ok: true, texte, over: r?.over === true, interdit: null, jet: null };
    }
    // En combat, le camp fait l'attitude (comme en solo, `attitudeDnd`) : un ennemi est Hostile, un allié Amical.
    const attitude = attitudeDnd({ amitie: null, camp: cible.is_ally === row.is_ally ? "allie" : "ennemi" });
    const test = testDInfluence({ intelligence: profil.int, attitude });
    const m = modificateurDuTest(ctx, profilDuLanceur, action.skill);
    const etat = m.etat === "normal" ? test.avantage : m.etat === test.avantage || test.avantage === "normal" ? m.etat : "normal";
    const jet = await lancer({ quoi: `Influencer ${cible.label} (${SKILL_LABELS_FR[action.skill]})`, mod: m.mod, etat, des: m.des, dd: test.dd });
    if (!jet.reussi) await reecrireLesUsagesDuTour(supabase, { campaignId: params.campaignId, actor: { participantId: row.id }, callerIsGm }, (once, stamp) => ({ ...once, [cleRatee]: stamp }));
    const texte = `${qui} tente d'influencer ${cible.label} (${SKILL_LABELS_FR[action.skill]}, ${ATTITUDE_FR[attitude]}) : ${jet.total} contre DD ${jet.dd}, ${jet.reussi ? "réussite, la créature fait ce qui est demandé" : "échec, pas de nouvel essai de la même manière avant 24 heures"}.`;
    await journal(texte);
    return { ok: true, texte, over: r?.over === true, interdit: null, jet };
  }

  // Étudier : la compétence du type de la créature, contre un DD moyen.
  const skill = competencePourLaCreature(profil.type);
  if (!skill) return { ok: false, reason: "bad_target" };
  const r = await paie();
  if (r?.interdit) {
    const texte = `${qui} ne peut pas étudier ${cible.label} (${r.interdit}).`;
    await journal(texte);
    return { ok: true, texte, over: true, interdit: r.interdit, jet: null };
  }
  const m = modificateurDuTest(ctx, profilDuLanceur, skill);
  const jet = await lancer({ quoi: `Étudier ${cible.label} (${SKILL_LABELS_FR[skill]})`, mod: m.mod, etat: m.etat, des: m.des, dd: dcForTier("moyen") });
  let appris = "";
  // V5-46 : sans classes, un savoir au palier 5 dit aussi ce qui la blesse.
  const reconnait = ctx?.competences ? saitReconnaitre(ctx.competences.lecteur.test(skill)) : false;
  // Une fiche du wiki : ce qu'on apprend entre dans sa fiche découverte (par la personne qui joue).
  if (jet.reussi && cible.entity_id && !cible.rule_key) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [cible.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (lu?.success) {
      const known = (await listFacetDiscoveries(supabase, { campaignId: params.campaignId, entityIds: [cible.entity_id], userId: params.userId })).get(cible.entity_id) ?? new Set<string>();
      const facets = facetsRevealedByCheck({ check: { kind: "skill", key: skill }, total: jet.total, dc: jet.dd, npc: { sheet: { actions: lu.data.actions.length, traits: lu.data.traits.length }, gear: null }, known, reconnait });
      const { revealed } = facets.length > 0 ? await revealFacets(supabase, { campaignId: params.campaignId, entityId: cible.entity_id, facets, userId: params.userId }) : { revealed: [] };
      if (revealed.length > 0) appris = ` Sa fiche découverte s'enrichit (${revealed.length} ${revealed.length > 1 ? "éléments" : "élément"}).`;
    }
  }
  // V4-183 : un monstre du ruleset (sans fiche du wiki) : ce qu'on apprend, dit en mots dans le journal.
  if (jet.reussi && cible.rule_key) {
    const entry = await getRuleEntryForWorld(supabase, campaign.worldId, cible.rule_key, params.locale);
    const stat = zStatBlockBlockData.safeParse(entry?.blocks.find((b) => b.blockType === "stat_block")?.data);
    const traits = zTraitsBlockData.safeParse(entry?.blocks.find((b) => b.blockType === "traits")?.data);
    const actions = zActionsBlockData.safeParse(entry?.blocks.find((b) => b.blockType === "actions")?.data);
    const monstre = {
      traits: traits.success ? traits.data.traits.map((x) => x.name) : [],
      actions: actions.success ? actions.data.actions.map((x) => x.name) : [],
      ac: stat.success ? stat.data.armor_class : null,
      hp: stat.success ? stat.data.hit_points : null,
      ...(stat.success ? { defenses: defensesEnMots({ immunites: stat.data.damage_immunities ?? [], resistances: stat.data.damage_resistances ?? [], vulnerabilites: stat.data.damage_vulnerabilities ?? [], etats: stat.data.condition_immunities ?? [] }) } : {}),
    };
    const facets = facetsRevealedByCheck({ check: { kind: "skill", key: skill }, total: jet.total, dc: jet.dd, npc: { sheet: { actions: monstre.actions.length, traits: monstre.traits.length }, gear: null }, known: new Set(), reconnait });
    const dit = ceQuOnApprend(facets, monstre);
    if (dit) appris = ` On en sait désormais : ${dit}.`;
  }
  const texte = `${qui} étudie ${cible.label} (${SKILL_LABELS_FR[skill]}) : ${jet.total} contre DD ${jet.dd}, ${jet.reussi ? "réussite" : "échec"}.${appris}${jet.reussi && !appris ? " Le MJ dit ce qu'on sait de ce genre de créature." : ""}`;
  await journal(texte);
  return { ok: true, texte, over: r?.over === true, interdit: null, jet };
}


/**
 * V4-183, V4-185 — équiper ou ranger un objet depuis la fiche pendant son
 * tour, en combat : une arme est l'interaction avec un objet (la gratuite du
 * tour, puis l'action) ; un bouclier, l'action Utiliser ; une armure prend des
 * minutes (rien n'est compté, le journal le dit). Hors combat, hors de son
 * tour, rien. Jamais bloquant : l'objet est déjà équipé, un échec ici se
 * journalise. Coût : les campagnes du personnage, le combat actif de chacune ;
 * en combat, la catégorie d'armure de l'objet (une lecture), l'écriture du
 * compte de tour et une ligne de journal.
 */
export async function interactionALEquipement(supabase: TypedClient, params: { entityId: string; userId: string; nomDeLObjet: string; cleDeRegle: string | null; enfiler: boolean; /** V4-401 (« vite mise ») : le facteur du temps d'une armure. */ facteur?: number }): Promise<void> {
  const campagnes = await listCampaignIdsForCharacter(supabase, params.entityId);
  for (const campaignId of campagnes) {
    const combat = await getActiveCombatForCampaign(supabase, campaignId);
    if (!combat || combat.status !== "running") continue;
    const callerIsGm = await isCampaignGm(supabase, { campaignId, userId: params.userId });
    const lignes = callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId, combatId: combat.id });
    const ligne = lignes.find((l) => l.entity_id === params.entityId);
    if (!ligne) continue;
    const ordre = orderParticipants(lignes);
    if (ordre[combat.turn_index]?.id !== ligne.id) continue;
    const campagne = await getCampaignById(supabase, campaignId);
    const armure = params.cleDeRegle && campagne ? ((await resolveEquipmentData(supabase, campagne.ruleset_id, [params.cleDeRegle])).armor[params.cleDeRegle] ?? null) : null;
    const cout = coutDeLEquipement(armure?.category ?? null, params.enfiler, params.facteur);
    let note: string;
    if (cout.kind === "minutes") {
      note = `${ligne.label} ${params.enfiler ? "revêt" : "ôte"} ${params.nomDeLObjet} : cela prend ${cout.minutes} minute${cout.minutes > 1 ? "s" : ""}, pas le temps d'un tour de combat (rien n'est compté, le MJ tranche).`;
    } else if (cout.kind === "action") {
      const r = await spendTurnBudgetFor(supabase, { campaignId, actor: { participantId: ligne.id }, kind: "action", attacksPerAction: 1, callerIsGm, callerId: params.userId });
      note = r?.interdit ? `${ligne.label} ne peut pas manier ${params.nomDeLObjet} (${r.interdit}).` : `${ligne.label} ${params.enfiler ? "prend" : "range"} ${params.nomDeLObjet} : l'action Utiliser${r?.over ? " (déjà dépensée)" : ""}.`;
    } else {
      const r = await interagirPour(supabase, { campaignId, actor: { participantId: ligne.id }, gratuitesParTour: ACTIONS_SRD.interaction.gratuitesParTour, callerIsGm, callerId: params.userId, seulementSonTour: true });
      if (!r) continue;
      note = r.payee === "action" ? `${ligne.label} change d'équipement (${params.nomDeLObjet}) : seconde interaction, elle prend l'action${r.over ? " (déjà dépensée)" : ""}.` : `${ligne.label} change d'équipement (${params.nomDeLObjet}) : interaction gratuite du tour.`;
    }
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: ligne, after: ligne, note, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
  }
}

/**
 * V4-185 — le MJ pose l'ordre des effets simultanés d'un monstre : sur sa
 * ligne, dans les usages du tour (`ONCE_ORDRE_DES_EFFETS`). La route est
 * gardée MJ. Coût : la ligne, une écriture, une ligne de journal.
 */
export async function poserOrdreDuMonstre(supabase: TypedClient, params: { campaignId: string; combatId: string; participantId: string; preference: PreferenceDOrdre; userId: string }): Promise<boolean> {
  const combat = await getCombatById(supabase, params.combatId);
  const ligne = await getCombatParticipantById(supabase, params.participantId);
  if (!combat || combat.campaign_id !== params.campaignId || !ligne || ligne.combat_id !== combat.id) return false;
  const lu = zTurnUsage.safeParse(ligne.turn_usage);
  const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
  await updateCombatParticipant(supabase, ligne.id, { turnUsage: { ...usage, once: { ...usage.once, [ONCE_ORDRE_DES_EFFETS]: params.preference } } as unknown as Json });
  const note = `${ligne.label}, effets au même moment : ${params.preference === "soins" ? "soins d'abord" : params.preference === "degats" ? "dégâts d'abord" : "dans l'ordre d'arrivée"} (MJ)`;
  await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: ligne, after: ligne, note, actorUserId: params.userId, actor: "gm" });
  return true;
}
