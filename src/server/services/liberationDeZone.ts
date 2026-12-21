import "server-only";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { SKILL_ABILITIES, type Skill } from "@/src/core/rules/abilities";
import { combinerTous, immunitesDEtat, profilDEtats, testSelonEtats } from "@/src/core/rules/etats";
import { litLeSoleil, modificateursDesTraits, testAuSoleil } from "@/src/core/rules/situation";
import { ligneEnPleinSoleil } from "@/src/server/services/pleinSoleil";
import { modificateurJetPnj, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { liberationsDesEffets, type Liberation } from "@/src/core/rules/zones";
import { getCombatById, getCombatParticipantById, listCombatParticipants, listPlayerCombatViewRows, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCampaign } from "@/src/server/services/campaigns";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { CONDITION_LABELS_FR } from "@/src/i18n/fr";
import { rollAbilityCheck, rollSkillCheck } from "@/src/server/services/checkRolls";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { deleteFeatureEffect } from "@/src/server/repos/activeEffects";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { evaluate } from "@/src/core/formula/evaluate";
import { loadMonsterBlocks } from "@/src/server/services/participantSave";
import { serverRng } from "@/src/server/services/rng";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { fenetreSurTestDeMonstre } from "@/src/server/services/degagementALaTable";
import { etatsDeLaLigne, spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";
import { liberationsDeLaLigne, lireLesZones, posOf } from "@/src/server/services/zonesLecture";
import { distance } from "@/src/core/rules/geometry";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

const NOMS_DE_COMPETENCE: Partial<Record<string, string>> = { athletics: "Athlétisme", acrobatics: "Acrobaties" };
const NOMS_DE_CARAC: Record<Liberation["ability"], string> = { str: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", wis: "Sagesse", cha: "Charisme" };

export type LiberationResult =
  | { ok: true; reussi: boolean | null; phrase: string; over: boolean; interdit: string | null }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" | "nothing_to_escape" };

/**
 * V4-108 — se libérer d'une zone qui entrave (la Toile d'araignée) à la
 * table : une action, un test (Force (Athlétisme) contre le DD du sort, figé
 * au lancement) lancé par le serveur ; réussi, les états de la zone tombent.
 * Le MJ fait agir tout le monde ; une joueuse, son seul PJ (le service le
 * revérifie). Un PJ lance par sa fiche (le jet s'inscrit au volet des dés,
 * fenêtres de réaction comprises) ; un PNJ par son bloc de stats.
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, les lignes, les effets du
 * combat (une lecture), la fiche ou le bloc de stats, une écriture du compte
 * du tour, une écriture des états si réussi, une ligne de journal.
 */
export async function seLibererDeLaZone(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; zoneId: string; userId: string; locale: Locale },
): Promise<LiberationResult> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId })) === "ok";

  let lignes: CombatParticipantRow[];
  let mine: string | null = null;
  if (callerIsGm) {
    const row = await getCombatParticipantById(supabase, params.participantId);
    if (!row || row.combat_id !== combat.id) return { ok: false, reason: "not_found" };
    lignes = await listCombatParticipants(supabase, combat.id);
  } else {
    mine = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    if (!mine) return { ok: false, reason: "no_character" };
    const vue = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.participantId);
    if (!vue) return { ok: false, reason: "not_found" };
    if (vue.side !== "ally" || vue.entity_id !== mine) return { ok: false, reason: "not_yours" };
    lignes = await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  }
  const ligne = lignes.find((l) => l.id === params.participantId);
  if (!ligne) return { ok: false, reason: "not_found" };

  const pcEntityIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const scene = await lireLesZones(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds, callerIsGm });
  // V4-193 (Frappe piégeuse) : ou un effet qui dure dont on se libère (sa clé est alors l'instance de l'effet).
  const effetsDuCombatLus = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm });
  // Une autre créature à portée peut aussi tenter de libérer le porteur (« une créature à portée de la cible »).
  const ici = posOf(ligne);
  const autres = {
    distanceA: (cle: string) => {
      const l = scene.ligneDe(cle);
      const la = l ? posOf(l) : null;
      return ici && la ? distance(ici, la) : null;
    },
    nomDe: (cle: string) => scene.ligneDe(cle)?.label ?? "une autre créature",
  };
  const liberation = [...liberationsDeLaLigne(scene, ligne), ...liberationsDesEffets(effetsDuCombatLus, porteurDeLaLigne(ligne, pcEntityIds), autres)].find((l) => l.zoneId === params.zoneId);
  if (!liberation) return { ok: false, reason: "nothing_to_escape" };

  // L'action du tour : un état qui l'interdit (Neutralisé) ne paie rien et ne lance rien.
  const paye = await spendTurnBudgetFor(supabase, { campaignId: params.campaignId, actor: { participantId: ligne.id }, kind: "action", attacksPerAction: 1, callerIsGm, callerId: params.userId });
  const interdit = paye?.interdit ?? null;
  const over = paye?.over === true;
  const nomJet = liberation.skill ? (NOMS_DE_COMPETENCE[liberation.skill] ?? liberation.skill) : NOMS_DE_CARAC[liberation.ability];
  if (interdit) {
    const phrase = `${ligne.label} ne peut pas tenter de se libérer de ${liberation.label} (${interdit}).`;
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: ligne, after: ligne, note: phrase, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
    return { ok: true, reussi: null, phrase, over, interdit };
  }

  const estPj = ligne.entity_id !== null && pcEntityIds.has(ligne.entity_id);
  const skill = liberation.skill && liberation.skill in SKILL_ABILITIES ? (liberation.skill as Skill) : null;
  let reussi: boolean | null;
  let detail: string;
  if (estPj && !skill) {
    // V4-132 (SRD 5.1) : un test de caractéristique seul (le piège de 2014 : Force DD 13), lancé sur la fiche du PJ.
    const t = await testDeCaracteristique(supabase, { campaignId: params.campaignId, ligne, estPj, ability: liberation.ability, dc: liberation.dc, userId: params.userId, locale: params.locale });
    if (!t) return { ok: false, reason: "not_found" };
    reussi = t.reussi;
    detail = t.detail;
  } else if (estPj && skill) {
    // Un PJ : le jet de sa fiche, inscrit au volet des dés ; une fenêtre de réaction ouverte laisse le verdict en suspens.
    const jet = await rollSkillCheck(supabase, { entityId: ligne.entity_id!, campaignId: params.campaignId, callerId: params.userId, advantage: "normal", dc: liberation.dc, hidden: false, locale: params.locale, skill });
    if (!jet.ok) return { ok: false, reason: "not_found" };
    reussi = jet.roll.rollWindowId ? null : jet.roll.verdict === "success";
    detail = jet.roll.rollWindowId ? `${nomJet} en attente d'une réaction` : `${nomJet} : ${jet.roll.total} contre DD ${liberation.dc}`;
  } else {
    // Un PNJ (ou un test sans compétence) : son bloc de stats, sinon la caractéristique seule (10 faute de bloc).
    const blocs = ligne.rule_key ? await loadMonsterBlocks(supabase, { worldId: (await getCampaign(supabase, params.campaignId))?.worldId ?? "", ruleKey: ligne.rule_key, locale: params.locale }) : null;
    const stat = blocs?.statBlock;
    const fiche = {
      abilities: stat?.abilities ?? { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      skills: Object.fromEntries((stat?.skills ?? []).map((s) => [s.name, s.bonus])),
    };
    const mod = skill ? modificateurJetPnj(fiche, { kind: "skill", key: skill, label: nomJet }) : Math.floor((fiche.abilities[liberation.ability] - 10) / 2);
    // V4-190 : la Sensibilité au soleil (désavantage), sous la pastille « Plein soleil » ou dans un Nimbe sacré.
    const traits = modificateursDesTraits(blocs?.traits);
    const soleil = litLeSoleil(traits, ["check"])
      ? testAuSoleil(traits, await ligneEnPleinSoleil(supabase, { campaignId: params.campaignId, lighting: combat.lighting ?? null, lignes, pcEntityIds, ligne, callerIsGm })).avantage
      : "normal";
    // V4-195 (Apaisement des émotions) : l'immunité qu'un effet donne au monstre réprime aussi l'état déjà posé ; ses effets sont déjà lus.
    const immunitesDuMonstre = immunitesDEtat(effetsDuCombatLus.filter((e) => e.bearer === porteurDeLaLigne(ligne, pcEntityIds)).flatMap((e) => e.modifiers));
    const etatsDuMonstre = Array.isArray(ligne.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [];
    const profilDuMonstre = profilDEtats({ conditions: etatsDuMonstre.map((key) => ({ key, sourceId: null })), immunites: immunitesDuMonstre, definitions: await definitionsDEtatsDeLaCampagne(supabase, params.campaignId) });
    const issue = combinerTous(testSelonEtats(profilDuMonstre, { ability: liberation.ability }).avantage, soleil);
    const jet = resoudreJetPnj(mod, liberation.dc, serverRng, issue, ligne.conditions as readonly unknown[] | null);
    reussi = jet.reussi;
    const auSoleil = soleil === "disadvantage" ? " en plein soleil (désavantage)" : "";
    detail = jet.automatique ? `${nomJet} : raté d'office` : `${nomJet}${auSoleil} : ${jet.total} (dé : ${jet.naturel}) contre DD ${liberation.dc}`;
    // V4-156 : un monstre réussit son test (le geste du MJ) ; un PJ qui peut réagir (Mots cinglants) reçoit la fenêtre.
    if (callerIsGm && !estPj && jet.reussi && !jet.automatique) {
      const f = await fenetreSurTestDeMonstre(supabase, {
        campaignId: params.campaignId,
        combat,
        lignes,
        monstre: ligne,
        jet: { naturel: jet.naturel, total: jet.total },
        dc: liberation.dc,
        label: `${ligne.label} se libère de ${liberation.label} : ${jet.total} contre DD ${liberation.dc}`,
        reprise: { campaignId: params.campaignId, combatId: combat.id, participantId: ligne.id, phrase: `${ligne.label} tente de se libérer de ${liberation.label} (${detail})`, zoneConditions: [...liberation.conditions] },
        locale: params.locale,
      });
      if (f.kind === "window") {
        reussi = null;
        detail = `${detail}, en attente des réactions`;
      } else {
        reussi = f.reussi;
        if (f.noms) detail = `${detail} ; ${f.noms}`;
      }
    }
  }

  const libere = liberation.porteur ? scene.ligneDe(liberation.porteur)?.label ?? null : null;
  const tente = libere ? `tente de libérer ${libere} de ${liberation.label.replace(/ \([^)]*\)$/, "")}` : `tente de se libérer de ${liberation.label}`;
  // V4-166 : l'état tombé, en français au journal (« Entravé », pas « restrained »).
  // V4-195 (Détection des pensées) : sans état, c'est l'effet qui tombe, et le sort de la source avec lui.
  const tombes = liberation.conditions.length > 0 ? `${liberation.conditions.map((c) => CONDITION_LABELS_FR[c.charAt(0).toUpperCase() + c.slice(1)] ?? c).join(", ")} tombe` : liberation.finALaSource ? "le sort prend fin" : "l'effet tombe";
  const phrase =
    reussi === null
      ? `${ligne.label} ${tente} (${detail}).`
      : reussi
        ? libere
          ? `${ligne.label} libère ${libere} de ${liberation.label.replace(/ \([^)]*\)$/, "")} (${detail}) : ${tombes}.`
          : `${ligne.label} se libère de ${liberation.label} (${detail}) : ${tombes}.`
        : `${ligne.label} ${tente} (${detail}) : raté.`;
  if (reussi) {
    const qui = liberation.porteur ?? porteurDeLaLigne(ligne, pcEntityIds);
    // V4-193 : l'effet dont on s'est libéré tombe, ses états ensuite : le MJ et la joueuse pour son propre personnage
    // l'effacent ; une joueuse qui libère une autre créature, par une écriture signée (`effect_remove`).
    if (liberation.effet) {
      if (callerIsGm || (mine !== null && qui === mine)) await deleteFeatureEffect(supabase, liberation.zoneId);
      else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "effect_remove", id: liberation.zoneId }] });
    }
    // V4-195 (Détection des pensées) : « en cas de réussite, le sort prend fin » : les effets étiquetés de la source tombent.
    if (liberation.finALaSource) await finirLeSortDeLaSource(supabase, { campaignId: params.campaignId, callerId: params.userId, callerIsGm, fin: liberation.finALaSource, label: liberation.label });
    await applyResolvedEffects(supabase, {
      campaignId: params.campaignId,
      callerId: params.userId,
      actor: null,
      scene: null,
      spend: null,
      effects: liberation.conditions.map((key) => ({ action: "remove_condition" as const, who: qui, key })),
      note: phrase,
      fromEventId: null,
      combatId: combat.id,
      participants: lignes,
      ...(callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set(mine ? [mine] : []) } }),
    });
  } else if (reussi === false && liberation.failDamage) {
    // V4-132 (Piège à mâchoires) : chaque test raté inflige ses dégâts à la créature retenue, dés du serveur (règle 8).
    const montant = Math.max(0, evaluate(liberation.failDamage.amount, {}, serverRng, "roll").value);
    const qui = porteurDeLaLigne(ligne, pcEntityIds);
    const note = `${phrase} ${ligne.label} subit ${montant} dégât${montant > 1 ? "s" : ""} (${liberation.failDamage.damage_type}).`;
    await applyResolvedEffects(supabase, {
      campaignId: params.campaignId,
      callerId: params.userId,
      actor: null,
      scene: null,
      spend: null,
      effects: [{ action: "deal_damage", who: qui, amount: montant, damage_type: liberation.failDamage.damage_type }],
      note,
      fromEventId: null,
      combatId: combat.id,
      participants: lignes,
      ...(callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set(mine ? [mine] : []) } }),
    });
    return { ok: true, reussi, phrase: note, over, interdit: null };
  } else {
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: ligne, after: ligne, note: phrase, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
  }
  return { ok: true, reussi, phrase, over, interdit: null };
}

/**
 * V4-132 — un test de caractéristique contre un DD, en combat : un PJ le lance
 * sur sa fiche (inscrit au volet des dés ; une fenêtre de réaction ouverte laisse
 * le verdict en suspens, `null`), un PNJ par son bloc de stats (10 faute de
 * bloc), avec les états de sa ligne. Dés du serveur (règle 8). `null` : la
 * fiche du PJ est introuvable.
 */
export async function testDeCaracteristique(
  supabase: TypedClient,
  p: { campaignId: string; ligne: CombatParticipantRow; estPj: boolean; ability: Liberation["ability"]; dc: number; userId: string; locale: Locale },
): Promise<{ reussi: boolean | null; detail: string } | null> {
  const nom = NOMS_DE_CARAC[p.ability];
  if (p.estPj && p.ligne.entity_id) {
    const jet = await rollAbilityCheck(supabase, { entityId: p.ligne.entity_id, campaignId: p.campaignId, callerId: p.userId, advantage: "normal", dc: p.dc, hidden: false, locale: p.locale, ability: p.ability });
    if (!jet.ok) return null;
    return jet.roll.rollWindowId ? { reussi: null, detail: `${nom} en attente d'une réaction` } : { reussi: jet.roll.verdict === "success", detail: `${nom} : ${jet.roll.total} contre DD ${p.dc}` };
  }
  const blocs = p.ligne.rule_key ? await loadMonsterBlocks(supabase, { worldId: (await getCampaign(supabase, p.campaignId))?.worldId ?? "", ruleKey: p.ligne.rule_key, locale: p.locale }) : null;
  const caracs = blocs?.statBlock?.abilities ?? { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const mod = Math.floor((caracs[p.ability] - 10) / 2);
  const issue = testSelonEtats(etatsDeLaLigne(p.ligne, undefined, await definitionsDEtatsDeLaCampagne(supabase, p.campaignId)), { ability: p.ability }).avantage;
  const jet = resoudreJetPnj(mod, p.dc, serverRng, issue, p.ligne.conditions as readonly unknown[] | null);
  return { reussi: jet.reussi, detail: jet.automatique ? `${nom} : raté d'office` : `${nom} : ${jet.total} (dé : ${jet.naturel}) contre DD ${p.dc}` };
}

/**
 * V4-195 (Détection des pensées) — la libération réussie met fin au sort de la source : ses effets qui portent les
 * étiquettes données tombent, par le même chemin que les fins d'effet des sorts (`finDEffetsSolo`). Une lecture des
 * effets de la source et une écriture ; un échec d'écriture est dit au journal du serveur, le MJ finit le sort.
 */
export async function finirLeSortDeLaSource(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; callerIsGm: boolean; fin: NonNullable<Liberation["finALaSource"]>; label: string }
): Promise<void> {
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return;
  const { finDEffetsSolo } = await import("@/src/server/services/revelerReleverDissiperSolo");
  try {
    await finDEffetsSolo(supabase, {
      campaignId: p.campaignId,
      rulesetId: campagne.rulesetId,
      callerId: p.callerId,
      casterEntityId: p.fin.source,
      spellLabel: p.label,
      targetId: p.fin.source,
      targetLabel: p.label,
      text: "",
      resolu: { action: "end_effect", who: p.fin.source, tags: [...p.fin.tags], which: "all" },
      rng: serverRng,
      joueuse: !p.callerIsGm,
    });
  } catch (e) {
    console.error("V4-195 : le sort de la source n'a pas pu prendre fin", p.fin, e);
  }
}
