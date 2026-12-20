import "server-only";
import { modDeLutte } from "@/src/core/rules/moine";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { cleDEtat, combinerTous, immunitesDEtat, profilDEtats, testSelonEtats } from "@/src/core/rules/etats";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { litLeSoleil, modificateursDesTraits, testAuSoleil } from "@/src/core/rules/situation";
import { ligneEnPleinSoleil } from "@/src/server/services/pleinSoleil";
import { ddDeLaFiche, ddDeLutte, meilleurJet } from "@/src/core/rules/lutte";
import { evasionAuDesavantage } from "@/src/core/rules/declencheursDeMonstre";
import { modificateurJetPnj, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { outcomeOf, type PendingRoll } from "@/src/core/rules/rollWindow";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { Ability } from "@/src/core/rules/abilities";
import { deleteFeatureEffect, listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { checkCombatAccess, getParticipantCharacteristics, journalCombatEvent, patchCombatParticipant } from "@/src/server/services/combats";
import { empoignadesTenues } from "@/src/server/services/etatsPosesAvecSource";
import { serverRng } from "@/src/server/services/rng";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { gatherReactors, interveneOnRoll, nomsDesReactions } from "@/src/server/services/rollWindows";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-156 — un monstre tente de se dégager d'une empoignade, à la table (le geste du MJ).
 *
 * Comme en solo (V4-68, `seDegager`) : Athlétisme ou Acrobaties, le meilleur, contre le DD de lutte de
 * celle ou celui qui le tient (8 + Force + maîtrise), lancé par le serveur (règle 8), avec ce que ses
 * états font au test. Un test réussi ouvre la fenêtre de réaction de la table (ADR 0075) : un PJ qui peut
 * y répondre (Mots cinglants à 18 m) la reçoit sur son bandeau ; le MJ, auteur du jet, la reprend
 * (`reprendreDegagementALaTable`). Réussi, l'état Empoigné et l'effet qui le tient partent.
 *
 * L'empoignade doit avoir sa source (posée avec « par qui », ou par le moteur) : sans elle, ni DD ni
 * agrippeur, et le MJ tranche à la main.
 *
 * Coût : au geste du MJ seulement ; le combat, l'accès, les lignes, les effets de la ligne empoignée,
 * la fiche du monstre et celle de l'agrippeur ; les fiches des PJ du combat (réactions) sur un test
 * réussi ; une écriture de la ligne et une suppression d'effet s'il se dégage ; une ligne de journal.
 */

export type RefusDegagement = "not_found" | "not_running" | "forbidden" | "pas_empoigne" | "sans_agrippeur" | "fiche_illisible";

/** Ce qu'il faut d'une fiche de monstre pour un test : ses caractéristiques (valeurs), ses compétences, son FP. */
interface FicheDeTest {
  abilities: Record<Ability, number>;
  skills: Record<string, number>;
  challenge_rating: string | number | null;
  /** V4-190 : ses traits, pour la Sensibilité au soleil. */
  traits: readonly { name: string }[];
}

const etatsDe = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

async function ficheDeTest(supabase: TypedClient, p: CombatParticipantRow, campaignId: string, locale: Locale): Promise<FicheDeTest | null> {
  if (p.source_kind === "entity" && p.entity_id) {
    const bloc = (await listBlocksByTypeForEntities(supabase, [p.entity_id], "statblock"))[0];
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (!lu?.success) return null;
    return { abilities: lu.data.abilities, skills: lu.data.skills ?? {}, challenge_rating: lu.data.challenge_rating ?? null, traits: lu.data.traits ?? [] };
  }
  if (p.source_kind === "statblock" && p.rule_key) {
    const car = await getParticipantCharacteristics(supabase, { participant: p, campaignId, locale });
    if (car.kind !== "monster") return null;
    const s = car.statBlock;
    return { abilities: s.abilities, skills: Object.fromEntries((s.skills ?? []).map((k) => [k.name, k.bonus])), challenge_rating: s.challenge_rating, traits: car.traits?.traits ?? [] };
  }
  return null;
}

/** Le DD de lutte de l'agrippeur : un PJ d'après sa fiche, un monstre d'après la sienne. */
async function ddDeLAgrippeur(supabase: TypedClient, l: CombatParticipantRow, estPj: boolean, campaignId: string, locale: Locale): Promise<number | null> {
  if (estPj && l.entity_id) {
    const ctx = await resolveCharacterActionContext(supabase, l.entity_id, campaignId, locale);
    return ctx ? ddDeLutte({ forMod: modDeLutte(ctx.sheet), maitrise: ctx.sheet.proficiencyBonus }) : null;
  }
  const fiche = await ficheDeTest(supabase, l, campaignId, locale);
  return fiche ? ddDeLaFiche(fiche) : null;
}

/** Ce que la rangée « Se dégager » montre au MJ avant le clic : la compétence, le bonus, le DD et l'agrippeur. */
export interface ApercuDegagement {
  competence: "athletics" | "acrobatics";
  bonus: number;
  dd: number;
  agrippeur: string;
}

/** Le test, sans le lancer : `null` si la ligne n'est pas empoignée avec sa source, ou si une fiche manque. */
async function preparer(
  supabase: TypedClient,
  p: { campaignId: string; locale: Locale; lignes: CombatParticipantRow[]; pnj: CombatParticipantRow; /** V4-146 : la pastille « Plein soleil » du combat. */ lighting: string | null },
): Promise<{ ok: true; apercu: ApercuDegagement; issue: "fail" | "advantage" | "disadvantage" | "normal" | null; auSoleil: boolean; parLaPrise: boolean; effetId: string; agrippeur: CombatParticipantRow } | { ok: false; reason: RefusDegagement }> {
  if (!etatsDe(p.pnj).some((c) => cleDEtat(c) === "grappled")) return { ok: false, reason: "pas_empoigne" };
  const prise = (await empoignadesTenues(supabase, { campaignId: p.campaignId, lignes: [p.pnj] })).find((x) => x.cibleId === p.pnj.id);
  const agrippeur = prise ? p.lignes.find((l) => l.id === prise.sourceId) : undefined;
  if (!prise || !agrippeur) return { ok: false, reason: "sans_agrippeur" };
  const pcs = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const [fiche, dd] = await Promise.all([
    ficheDeTest(supabase, p.pnj, p.campaignId, p.locale),
    ddDeLAgrippeur(supabase, agrippeur, agrippeur.entity_id !== null && pcs.has(agrippeur.entity_id), p.campaignId, p.locale),
  ]);
  if (!fiche || dd === null) return { ok: false, reason: "fiche_illisible" };
  // V4-195 (Apaisement des émotions) : l'immunité qu'un effet donne au monstre réprime aussi l'état déjà posé (Effrayé).
  // Coût (QUOTAS) : une lecture de ses effets, seulement s'il porte un autre état que l'empoignade.
  const autresEtats = etatsDe(p.pnj).some((c) => cleDEtat(c) !== "grappled");
  const immunites = autresEtats
    ? immunitesDEtat(
        (await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [], participantIds: [p.pnj.id] })).flatMap((r) => effectFromRow(r, `participant:${p.pnj.id}`)?.modifiers ?? []),
      )
    : [];
  const profil = profilDEtats({ conditions: etatsDe(p.pnj).map((key) => ({ key: cleDEtat(key), sourceId: null })), immunites });
  // V4-190 : la Sensibilité au soleil (désavantage), sous la pastille « Plein soleil » ou dans un Nimbe sacré.
  const traits = modificateursDesTraits(fiche.traits);
  const soleil = litLeSoleil(traits, ["check"])
    ? testAuSoleil(traits, await ligneEnPleinSoleil(supabase, { campaignId: p.campaignId, lighting: p.lighting, lignes: p.lignes, pcEntityIds: pcs, ligne: p.pnj, callerIsGm: true })).avantage
    : "normal";
  // V4-198 : l'agrippeur dont la fiche le dit (la Mimique : « s'extraire […] subissent le Désavantage ») impose le désavantage.
  const ficheAgrippeur = agrippeur.entity_id && !pcs.has(agrippeur.entity_id) ? zStatblockBlockData.safeParse((await listBlocksByTypeForEntities(supabase, [agrippeur.entity_id], "statblock"))[0]?.data) : null;
  const parLAgrippeur = ficheAgrippeur?.success && evasionAuDesavantage([...ficheAgrippeur.data.traits, ...ficheAgrippeur.data.actions]) ? "disadvantage" : "normal";
  const choix = meilleurJet(
    (["athletics", "acrobatics"] as const).map((k) => ({ cle: k, bonus: modificateurJetPnj(fiche, { kind: "skill", key: k, label: k }), issue: combinerTous(testSelonEtats(profil, { ability: k === "athletics" ? "str" : "dex" }).avantage, soleil, parLAgrippeur) })),
  );
  return { ok: true, apercu: { competence: choix.cle, bonus: choix.bonus, dd, agrippeur: agrippeur.label }, issue: choix.issue, auSoleil: soleil === "disadvantage", parLaPrise: parLAgrippeur === "disadvantage", effetId: prise.effetId, agrippeur };
}

const COMPETENCE_FR = { athletics: "Athlétisme", acrobatics: "Acrobaties" } as const;

/** Lecture des droits et du combat, commune à l'aperçu et au geste (le MJ seulement). */
async function ouvrir(supabase: TypedClient, params: { campaignId: string; combatId: string; userId: string; participantId: string }) {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false as const, reason: "not_found" as const };
  if (combat.status !== "running") return { ok: false as const, reason: "not_running" as const };
  if ((await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId })) !== "ok") return { ok: false as const, reason: "forbidden" as const };
  const lignes = await listCombatParticipants(supabase, combat.id);
  const pnj = lignes.find((l) => l.id === params.participantId);
  if (!pnj) return { ok: false as const, reason: "not_found" as const };
  return { ok: true as const, combat, lignes, pnj };
}

/** L'aperçu de la rangée (compétence, bonus, DD, agrippeur). Coût : celui de `preparer`, sans écriture. */
export async function apercuDegagement(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; userId: string; participantId: string; locale: Locale },
): Promise<{ ok: true; apercu: ApercuDegagement } | { ok: false; reason: RefusDegagement }> {
  const o = await ouvrir(supabase, params);
  if (!o.ok) return o;
  const prep = await preparer(supabase, { campaignId: params.campaignId, locale: params.locale, lignes: o.lignes, pnj: o.pnj, lighting: o.combat.lighting ?? null });
  return prep.ok ? { ok: true, apercu: prep.apercu } : prep;
}

/** Le monstre se dégage : l'état et l'effet qui le tient partent, une ligne au journal (annulable). */
async function liberer(supabase: TypedClient, p: { pnj: CombatParticipantRow; effetId: string; userId: string; faits: string[] }): Promise<void> {
  await patchCombatParticipant(supabase, { participantId: p.pnj.id, patch: { conditions: etatsDe(p.pnj).filter((c) => cleDEtat(c) !== "grappled") }, actorUserId: p.userId, note: p.faits.join(" ") });
  await deleteFeatureEffect(supabase, p.effetId);
}

export async function seDegagerALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; userId: string; participantId: string; locale: Locale },
): Promise<{ ok: true; faits: string[]; enAttente: boolean } | { ok: false; reason: RefusDegagement }> {
  const o = await ouvrir(supabase, params);
  if (!o.ok) return o;
  const { combat, lignes, pnj } = o;
  const prep = await preparer(supabase, { campaignId: params.campaignId, locale: params.locale, lignes, pnj, lighting: combat.lighting ?? null });
  if (!prep.ok) return prep;
  const { apercu, agrippeur } = prep;
  const jet = resoudreJetPnj(apercu.bonus, apercu.dd, serverRng, prep.issue, pnj.conditions as readonly unknown[] | null);
  const lu = `${COMPETENCE_FR[apercu.competence]}${prep.auSoleil ? " en plein soleil (désavantage)" : prep.parLaPrise ? " contre une prise qui colle (désavantage)" : ""} : ${jet.automatique ? "raté d'office" : `${jet.total} contre DD ${apercu.dd}`}`;
  const phrase = `${pnj.label} tente de se dégager (prise de ${agrippeur.label}) : ${lu}`;
  let reussi = jet.reussi;
  const faits: string[] = [];
  // Réussi : la fenêtre de la table, pour les PJ qui peuvent réagir à ce test (Mots cinglants).
  if (jet.reussi && !jet.automatique) {
    const f = await fenetreSurTestDeMonstre(supabase, {
      campaignId: params.campaignId,
      combat,
      lignes,
      monstre: pnj,
      jet: { naturel: jet.naturel, total: jet.total },
      dc: apercu.dd,
      label: `${pnj.label} se dégage de la prise de ${agrippeur.label} : ${jet.total} contre DD ${apercu.dd}`,
      reprise: { campaignId: params.campaignId, combatId: combat.id, participantId: pnj.id, effetId: prep.effetId, phrase },
      locale: params.locale,
    });
    if (f.kind === "window") {
      faits.push(`${phrase}, en attente des réactions.`);
      await journalCombatEvent(supabase, combat, { target: "participant", targetId: pnj.id, before: pnj, after: pnj, note: faits.join(" "), actorUserId: params.userId, actor: "gm" });
      return { ok: true, faits, enAttente: true };
    }
    if (f.noms) faits.push(`Réaction : ${f.noms}.`);
    reussi = f.reussi;
  }
  if (!reussi) {
    faits.unshift(`${phrase} — raté.`);
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: pnj.id, before: pnj, after: pnj, note: faits.join(" "), actorUserId: params.userId, actor: "gm" });
    return { ok: true, faits, enAttente: false };
  }
  faits.unshift(`${phrase} — ${pnj.label} se dégage : ${agrippeur.label} ne le tient plus.`);
  await liberer(supabase, { pnj, effetId: prep.effetId, userId: params.userId, faits });
  return { ok: true, faits, enAttente: false };
}

/**
 * Ce qu'il faut pour reprendre un test de monstre suspendu : une empoignade (`effetId`, l'effet qui la tient)
 * ou une zone qui entrave (`zoneConditions`, les états qu'elle pose, V4-108).
 */
export interface RepriseDeTestDeMonstre {
  campaignId: string;
  combatId: string;
  participantId: string;
  phrase: string;
  effetId?: string;
  zoneConditions?: string[];
}

/**
 * V4-156 — le test réussi d'un monstre, lancé par le serveur à la demande du MJ : les PJ du combat qui peuvent
 * y réagir (Mots cinglants à 18 m) reçoivent la fenêtre de la table (ADR 0075), le MJ en est l'auteur. Sans
 * réaction possible, l'issue après celles jouées d'office.
 */
export async function fenetreSurTestDeMonstre(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combat: CombatRow;
    lignes: readonly CombatParticipantRow[];
    monstre: CombatParticipantRow;
    jet: { naturel: number; total: number };
    dc: number;
    label: string;
    reprise: RepriseDeTestDeMonstre;
    locale: Locale;
  },
): Promise<{ kind: "window" } | { kind: "continue"; reussi: boolean; noms: string | null }> {
  const pjs = (await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc);
  const roll: PendingRoll = { kind: "check", roller: `participant:${p.monstre.id}`, target: null, natural: p.jet.naturel, total: p.jet.total, critRange: 20, ac: null, dc: p.dc, acBonus: 0, damage: null };
  const pool = await gatherReactors(supabase, { campaignId: p.campaignId, participants: p.lignes, pcs: pjs, loaded: [], locale: p.locale });
  const r = await interveneOnRoll(supabase, {
    callerIsGm: true,
    campaignId: p.campaignId,
    combat: p.combat,
    roll,
    pool,
    label: p.label,
    resume: { ...p.reprise },
    origin: "table_monster_check",
    locale: p.locale,
  });
  if (r.kind === "window") return { kind: "window" };
  return { kind: "continue", reussi: outcomeOf(r.roll) === "success", noms: r.automatic.length > 0 ? nomsDesReactions(pool, r.automatic) : null };
}

/**
 * La reprise par le MJ (auteur du jet) d'un test de monstre suspendu par une réaction (origine
 * `table_monster_check`) : tranché par le jet modifié, sans relancer de dé. Réussi, l'empoignade cède
 * ou les états de la zone tombent.
 */
export async function reprendreDegagementALaTable(
  supabase: TypedClient,
  params: { callerId: string; reussi: boolean; reprise: RepriseDeTestDeMonstre },
): Promise<string[]> {
  const r = params.reprise;
  const combat = await getCombatById(supabase, r.combatId);
  if (!combat || combat.campaign_id !== r.campaignId || combat.status !== "running") return ["Le combat n'est plus en cours : le test n'est pas appliqué."];
  const lignes = await listCombatParticipants(supabase, combat.id);
  const pnj = lignes.find((l) => l.id === r.participantId);
  if (!pnj) return ["Le monstre n'est plus au combat."];
  if (!params.reussi) {
    const faits = [`${r.phrase} — raté après la réaction : ${r.zoneConditions ? "il reste pris" : "la prise tient"}.`];
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: pnj.id, before: pnj, after: pnj, note: faits.join(" "), actorUserId: params.callerId, actor: "gm" });
    return faits;
  }
  if (r.zoneConditions) {
    const faits = [`${r.phrase} — ${pnj.label} se libère malgré la réaction : ${r.zoneConditions.join(", ")} tombe.`];
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: r.campaignId,
      callerId: params.callerId,
      actor: null,
      scene: null,
      spend: null,
      effects: r.zoneConditions.map((key) => ({ action: "remove_condition" as const, who: `participant:${pnj.id}`, key })),
      note: faits.join(" "),
      fromEventId: null,
      combatId: combat.id,
      participants: lignes,
      gmJournal: true,
    });
    return [...faits, ...changes];
  }
  const faits = [`${r.phrase} — ${pnj.label} se dégage malgré la réaction.`];
  if (r.effetId) await liberer(supabase, { pnj, effetId: r.effetId, userId: params.callerId, faits });
  return faits;
}
