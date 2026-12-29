import "server-only";
import { sourcesDesMarques, sourcesPortees } from "@/src/core/rules/lumieres";
import { lisLesMarques, passiveEnSituation } from "@/src/core/rules/situation";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { effetsDuCombat, marquesSurLaCible } from "@/src/server/services/marquesEtTransferts";
import { zonesDeLaVue } from "@/src/server/services/zonesLecture";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Point } from "@/src/core/rules/geometry";
import { attackSight, canSee, lightAt, lumiereQuiRegne, perceptionConditions, porteeDansLeNoir, porteeDeLInvisible, sensesFromStatBlock, type LightSource, type Lighting, type LumiereDuCombat, lumierePourLaVue, type Perceiver, type PerceptionWorld, type Sight } from "@/src/core/rules/perception";
import { traitsDeLaLigne } from "@/src/server/services/participantSave";
import { porteeDansLeNoirDesTraits } from "@/src/core/rules/pouvoirsDuConvoque";
import { zStatBlockBlockData, zTraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import { getCombatById, listCombatParticipants, listCombatsForCampaign, updateCombat, updateCombatParticipant } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { lumiereDuLanceur } from "@/src/server/services/lumiereDuLanceur";
import type { Locale } from "@/src/i18n/request";
import { estNeutralise } from "@/src/core/rules/roublard";
import type { CoverLevel } from "@/src/core/worldgen/spacePlan";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-181 (ADR 0078) — la perception en combat, côté serveur : qui voit qui
 * d'après le noyau (`perception.ts`), le masquage des joueuses (drapeau
 * d'accès `hidden_from_players`), et ce que la vue fait à une attaque.
 *
 * Coût (QUOTAS) : rien du tout tant que le combat est en plein jour et que
 * personne n'est Aveuglé, Invisible ni Caché (le cas courant). Sinon, une
 * fiche par PJ du combat et, pour une attaque, le bloc de stats d'un monstre.
 */

const ETATS_QUI_COMPTENT = ["blinded", "invisible", "hidden"];

const posOf = (p: CombatParticipantRow): Point | null => (p.pos_x !== null && p.pos_y !== null ? { x: Number(p.pos_x), y: Number(p.pos_y) } : null);
const conditionsOf = (p: CombatParticipantRow) =>
  perceptionConditions(Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);

/** V4-187 : les lumières que portent les créatures sans fiche (marque `lumiere:` sur leur ligne de combat). */
const lumieresDesLignes = (rows: readonly CombatParticipantRow[]): LightSource[] =>
  rows.flatMap((r) => {
    const pos = posOf(r);
    return pos ? sourcesDesMarques(pos, r.conditions) : [];
  });

export function lightingOf(combat: Pick<CombatRow, "lighting">): Lighting {
  // V4-146 : le plein soleil est une lumière vive pour la vue.
  return lumierePourLaVue(combat.lighting);
}

/** Le cas courant : rien ne gêne la vue, aucune fiche à lire. */
export function perceptionIsTrivial(combat: Pick<CombatRow, "lighting">, rows: readonly CombatParticipantRow[]): boolean {
  return lightingOf(combat) === "bright" && !rows.some((r) => conditionsOf(r).some((c) => ETATS_QUI_COMPTENT.includes(c)));
}

/** Un PJ vu par le moteur : ses sens et sa lumière viennent de sa fiche ; sa Perception passive aussi. */
function perceiverFromSheet(row: CombatParticipantRow, ctx: CharacterActionContext): { who: Perceiver; passive: number; lumieres: LightSource[]; ctx: CharacterActionContext } {
  const senses: Perceiver["senses"] = {};
  for (const [k, v] of Object.entries(ctx.sheet.senses)) if (v && v.value > 0) senses[k as keyof Perceiver["senses"]] = v.value;
  const pos = posOf(row);
  return {
    // V4-110 : la Vision du diable (`sight.darkness`) voit dans les ténèbres comme en plein jour, à sa portée.
    who: { id: row.id, pos, conditions: conditionsOf(row), senses, hiddenTotal: row.stealth_total, seesInDarkness: porteeDansLeNoir(ctx.sheet.worldCapabilities), seesInvisible: porteeDeLInvisible(ctx.sheet.worldCapabilities), zoneSource: ctx.entityId, ...(ctx.sheet.unseenByDarkvision ? { hidesFromDarkvision: true } : {}) },
    passive: ctx.sheet.passives.perception.value,
    // V4-187 : la lumière de la fiche en rond, et la lanterne sourde, un cône à part.
    lumieres: pos ? sourcesPortees(pos, ctx.sheet.light, ctx.activeEffects) : [],
    ctx,
  };
}

/**
 * V4-107 — la Perception passive d'un PJ contre une cible précise : la proie de
 * sa Marque du chasseur, qu'il a l'Avantage à trouver (+5). Les effets du combat
 * ne sont lus que si une règle de sa fiche le demande (`lisLesMarques`).
 */
function passiveContre(v: { passive: number; ctx: CharacterActionContext }, cible: CombatParticipantRow, effets: readonly ActiveDurableEffect[] | null, pcIds: ReadonlySet<string>): number {
  if (!effets) return v.passive;
  const { marques, situations } = marquesSurLaCible(effets, cible, v.ctx.entityId, pcIds);
  if (marques.length === 0) return v.passive;
  return passiveEnSituation(v.ctx.sheet.passives.perception, v.ctx.sheet.situationalModifiers, "perception", "wis", { marques, situations });
}

/** Une créature vue par le moteur : ses sens lus dans son bloc de stats (règle ou wiki) ; sans bloc, aucun sens. */
async function perceiverFromStatBlock(supabase: TypedClient, row: CombatParticipantRow, worldId: string, locale: Locale): Promise<{ who: Perceiver; passive: number | null }> {
  let lus: ReturnType<typeof sensesFromStatBlock> = { senses: {}, passivePerception: null };
  let dansLeNoir: number | undefined;
  if (row.rule_key) {
    const entry = await getRuleEntryForWorld(supabase, worldId, row.rule_key, locale);
    const stat = zStatBlockBlockData.safeParse(entry?.blocks.find((b) => b.blockType === "stat_block")?.data);
    if (stat.success) lus = sensesFromStatBlock(stat.data.senses);
    // V4-258 (Vision du diable d'une créature convoquée) : ce que les traits de sa forme lui font voir dans les ténèbres.
    const traits = zTraitsBlockData.safeParse(entry?.blocks.find((b) => b.blockType === "traits")?.data);
    if (stat.success && traits.success) dansLeNoir = porteeDansLeNoirDesTraits(traitsDeLaLigne({ statBlock: stat.data, traits: traits.data.traits }, row.label));
  } else if (row.source_kind === "entity" && row.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [row.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (lu?.success) lus = sensesFromStatBlock(lu.data.senses);
  }
  return { who: { id: row.id, pos: posOf(row), conditions: conditionsOf(row), senses: lus.senses, hiddenTotal: row.stealth_total, ...(dansLeNoir !== undefined ? { seesInDarkness: dansLeNoir } : {}) }, passive: lus.passivePerception };
}

/**
 * Recalculer le masquage des joueuses : un adversaire est masqué quand aucun
 * PJ du combat ne le voit (Perception passive contre un Caché). Écrit seulement
 * les lignes qui changent : le MJ directement, une joueuse par changement
 * signé (elle n'écrit pas les lignes des autres). Rend le nombre de lignes changées.
 */
export async function recomputeMasking(
  supabase: TypedClient,
  params: { campaignId: string; combat: CombatRow; callerIsGm: boolean; locale: Locale; rows?: CombatParticipantRow[] },
): Promise<number> {
  const rows = params.rows ?? (params.callerIsGm ? await listCombatParticipants(supabase, params.combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: params.combat.id }));
  const pcIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const estPj = (r: CombatParticipantRow) => r.entity_id !== null && pcIds.has(r.entity_id);
  const adversaires = rows.filter((r) => !r.is_ally && !estPj(r));
  const pjs = rows.filter(estPj);

  // V4-108 (D6) : les zones qui changent la vue (Ténèbres, Toile), lues seulement quand un objet de sort est posé.
  const zonesVue = pjs.length > 0 ? await zonesDeLaVue(supabase, { campaignId: params.campaignId, combatId: params.combat.id, lignes: rows, pcEntityIds: pcIds, callerIsGm: params.callerIsGm }) : [];
  let voulu: Map<string, boolean>;
  if ((perceptionIsTrivial(params.combat, rows) && zonesVue.length === 0) || pjs.length === 0) {
    voulu = new Map(adversaires.map((r) => [r.id, false]));
  } else {
    const fiches = await Promise.all(pjs.map((r) => resolveCharacterActionContext(supabase, r.entity_id!, params.campaignId, params.locale)));
    const vus = pjs.flatMap((r, i) => (fiches[i] ? [perceiverFromSheet(r, fiches[i]!)] : []));
    const effets = vus.some((v) => lisLesMarques(v.ctx.sheet.situationalModifiers))
      ? await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: params.combat.id, participants: rows, pcEntityIds: pcIds, callerIsGm: params.callerIsGm })
      : null;
    const monde: PerceptionWorld = {
      ambient: lightingOf(params.combat),
      sources: [...vus.flatMap((v) => v.lumieres), ...lumieresDesLignes(rows)],
      planned: rows.filter((r) => posOf(r) !== null).length >= 2,
      zones: zonesVue,
    };
    voulu = new Map(
      adversaires.map((r) => {
        const cible: Perceiver = { id: r.id, pos: posOf(r), conditions: conditionsOf(r), senses: {}, hiddenTotal: r.stealth_total };
        return [r.id, !vus.some((v) => canSee(v.who, cible, monde, { perception: passiveContre(v, r, effets, pcIds) }) !== "unseen")];
      }),
    );
  }

  const changements = adversaires.filter((r) => voulu.get(r.id) !== r.hidden_from_players);
  if (changements.length === 0) return 0;
  if (params.callerIsGm) {
    for (const r of changements) await updateCombatParticipant(supabase, r.id, { hiddenFromPlayers: voulu.get(r.id)! });
  } else {
    await applySignedEngineChange(supabase, {
      campaignId: params.campaignId,
      changes: changements.map((r) => ({ kind: "perception" as const, id: r.id, perception: { hidden_from_players: voulu.get(r.id)! } })),
    });
  }
  return changements.length;
}

/**
 * V4-133 (Forme ombreuse, Fusion avec l'ombre) — la lumière à la place d'un
 * participant : l'ambiante du combat, éclaircie par les lumières que portent
 * les PJ posés sur le plan (les mêmes sources que le masquage). En pleine
 * lumière, ou sans position, l'ambiante : aucune lecture. Sinon, la liste des
 * PJ de la campagne et leurs fiches (celles déjà chargées sont réutilisées).
 */
export async function lumiereEnPlace(
  supabase: TypedClient,
  params: {
    combat: Pick<CombatRow, "lighting" | "id">;
    rows: readonly CombatParticipantRow[];
    who: CombatParticipantRow;
    campaignId: string;
    locale: Locale;
    loaded?: readonly CharacterActionContext[];
    /** V4-181 : pour lire les zones qui éclairent (une joueuse passe par la lecture signée). Absent : le MJ. */
    callerIsGm?: boolean;
    /** V4-197 (Foulée d'ombre) : une zone de ténèbres sur la place y fait régner les Ténèbres (`lumiereQuiRegne`). */
    regne?: boolean;
  },
): Promise<Lighting> {
  const pos = posOf(params.who);
  if (lightingOf(params.combat) === "bright" && !params.regne) return "bright";
  return (await lecteurDeLumiere(supabase, params))(pos);
}

/**
 * V4-197 (Foulée d'ombre) — la lumière en n'importe quel point du plan du
 * combat, les sources lues une fois : l'ambiante, les lumières portées par les
 * PJ et les lignes, les zones qui éclairent ; `regne`, les zones de ténèbres
 * aussi. Pour trier des places sans relire la base à chaque point.
 * Coût : en plein jour sans `regne`, aucune lecture ; sinon les PJ de la
 * campagne, les zones (si un objet de sort est posé), les fiches des PJ posés.
 */
export async function lecteurDeLumiere(
  supabase: TypedClient,
  params: { combat: Pick<CombatRow, "lighting" | "id">; rows: readonly CombatParticipantRow[]; campaignId: string; locale: Locale; loaded?: readonly CharacterActionContext[]; callerIsGm?: boolean; regne?: boolean },
): Promise<(p: Point | null) => Lighting> {
  const ambient = lightingOf(params.combat);
  if (ambient === "bright" && !params.regne) return () => "bright";
  const pcIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  // V4-181 : une zone qui éclaire (Mur prismatique), lue seulement quand un objet de sort est posé.
  const zones = await zonesDeLaVue(supabase, { campaignId: params.campaignId, combatId: params.combat.id, lignes: params.rows, pcEntityIds: pcIds, callerIsGm: params.callerIsGm ?? true });
  const pjs = params.rows.filter((r) => r.entity_id !== null && pcIds.has(r.entity_id) && posOf(r) !== null);
  const fiches = await Promise.all(pjs.map((r) => params.loaded?.find((c) => c.entityId === r.entity_id) ?? resolveCharacterActionContext(supabase, r.entity_id!, params.campaignId, params.locale)));
  const sources = pjs.flatMap((r, i) => {
    const fiche = fiches[i];
    return fiche ? perceiverFromSheet(r, fiche).lumieres : [];
  });
  const monde = { ambient, sources: [...sources, ...lumieresDesLignes(params.rows)], zones };
  return (p) => (params.regne ? lumiereQuiRegne(p, monde) : lightAt(p, monde));
}

/**
 * V4-110 (Maître des ombres) — la lumière à la place d'un personnage, toutes
 * les sources lues : en combat, sa case (`lumiereEnPlace` : l'ambiante et les
 * lumières que portent les PJ posés) ; hors combat, `lumiereDuLanceur` (la
 * scène, et la lumière qu'il porte). Passée à `castSpell` par ses appelants
 * (`lireLumiere`) : `characterActions` ne peut pas importer ce module, qui
 * relit les fiches. Coût : la liste des combats ; en combat sombre, les
 * lignes et les fiches des PJ.
 */
export async function lumiereDuLanceurEnPlace(
  supabase: TypedClient,
  p: { campaignId: string | null; ctx: CharacterActionContext; locale: Locale },
): Promise<Lighting | null> {
  if (!p.campaignId) return null;
  const combat = (await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running");
  if (combat) {
    const rows = await listCombatParticipants(supabase, combat.id);
    const moi = rows.find((r) => r.entity_id === p.ctx.entityId);
    if (moi) return lumiereEnPlace(supabase, { combat, rows, who: moi, campaignId: p.campaignId, locale: p.locale, loaded: [p.ctx] });
  }
  return lumiereDuLanceur(supabase, { campaignId: p.campaignId, ctx: p.ctx });
}

/**
 * V4-113 (brique C12) — « un espace inoccupé que vous voyez » : le personnage
 * voit-il ce point du plan ? Ses sens et son état (Aveuglé) viennent de sa
 * fiche, la lumière au point de l'ambiante et des sources des PJ (comme
 * `lumiereEnPlace`). Les murs d'un plan de table ne sont pas lus : le MJ
 * tranche une vue coupée. Coût : en plein jour sans Aveuglé, aucune lecture.
 */
export async function voitLePoint(
  supabase: TypedClient,
  params: { combat: Pick<CombatRow, "lighting" | "id">; rows: readonly CombatParticipantRow[]; who: CombatParticipantRow; point: Point; fiche: CharacterActionContext; campaignId: string; locale: Locale },
): Promise<boolean> {
  const moi = perceiverFromSheet(params.who, params.fiche);
  if (lightingOf(params.combat) === "bright" && !moi.who.conditions.includes("blinded")) return true;
  // La lumière AU POINT (ambiante et sources des PJ) tient lieu d'ambiante : le noyau n'a plus qu'à lire les sens.
  const lumiere = await lumiereEnPlace(supabase, { ...params, who: { ...params.who, pos_x: params.point.x, pos_y: params.point.y }, loaded: [params.fiche] });
  const monde: PerceptionWorld = { ambient: lumiere, sources: [], planned: true };
  const lieu: Perceiver = { id: "__point__", pos: params.point, conditions: [], senses: {} };
  return canSee(moi.who, lieu, monde) !== "unseen";
}

/**
 * Ce que la vue fait à une attaque de `attaquant` sur `cible` : `normal` dans
 * le cas courant (aucune lecture). Les fiches déjà chargées sont réutilisées.
 */
export async function attackSightFor(
  supabase: TypedClient,
  params: {
    combat: CombatRow;
    rows: readonly CombatParticipantRow[];
    attacker: CombatParticipantRow;
    target: CombatParticipantRow;
    campaignId: string;
    worldId: string;
    locale: Locale;
    pcEntityIds: ReadonlySet<string>;
    loaded?: readonly CharacterActionContext[];
    /** V4-107 : pour lire les effets du combat (une joueuse passe par la lecture signée). Absent : le MJ. */
    callerIsGm?: boolean;
  },
): Promise<{ sight: "advantage" | "disadvantage" | "normal"; attackerSees: Sight; targetSees: Sight }> {
  // V4-108 (D6) : une zone de vue (Ténèbres) ne se lit que quand un objet de sort est posé sur le plan.
  const zonesVue = await zonesDeLaVue(supabase, { campaignId: params.campaignId, combatId: params.combat.id, lignes: params.rows, pcEntityIds: params.pcEntityIds, callerIsGm: params.callerIsGm ?? true });
  if (perceptionIsTrivial(params.combat, [params.attacker, params.target]) && zonesVue.length === 0) return { sight: "normal", attackerSees: "clear", targetSees: "clear" };
  const vu = async (r: CombatParticipantRow) => {
    if (r.entity_id && params.pcEntityIds.has(r.entity_id)) {
      const ctx = params.loaded?.find((c) => c.entityId === r.entity_id) ?? (await resolveCharacterActionContext(supabase, r.entity_id, params.campaignId, params.locale));
      if (ctx) return perceiverFromSheet(r, ctx);
    }
    const s = await perceiverFromStatBlock(supabase, r, params.worldId, params.locale);
    return { who: s.who, passive: s.passive ?? 10, lumieres: [] as LightSource[], ctx: null };
  };
  const [a, t] = await Promise.all([vu(params.attacker), vu(params.target)]);
  const monde: PerceptionWorld = {
    ambient: lightingOf(params.combat),
    sources: [...a.lumieres, ...t.lumieres, ...lumieresDesLignes(params.rows)],
    planned: params.rows.filter((r) => posOf(r) !== null).length >= 2,
    zones: zonesVue,
  };
  // V4-107 : la rôdeuse a l'Avantage à trouver la proie de sa Marque (+5 à sa Perception passive contre elle).
  const effets = a.ctx && lisLesMarques(a.ctx.sheet.situationalModifiers)
    ? await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: params.combat.id, participants: params.rows, pcEntityIds: params.pcEntityIds, callerIsGm: params.callerIsGm ?? true })
    : null;
  const passiveDeLAttaquant = a.ctx ? passiveContre({ passive: a.passive, ctx: a.ctx }, params.target, effets, params.pcEntityIds) : a.passive;
  const attackerSees = canSee(a.who, t.who, monde, { perception: passiveDeLAttaquant });
  const targetSees = canSee(t.who, a.who, monde, { perception: t.passive });
  return { sight: attackSight({ attackerSeesTarget: attackerSees, targetSeesAttacker: targetSees }), attackerSees, targetSees };
}

/**
 * Le MJ règle la lumière ambiante ; le masquage des joueuses est aussitôt
 * recalculé. (Pas de journal : ce n'est pas un coup de la partie, et « Annuler »
 * ne défait que les coups.)
 */
export async function setCombatLighting(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; lighting: LumiereDuCombat; actorUserId: string; locale: Locale },
): Promise<CombatRow | null> {
  const avant = await getCombatById(supabase, params.combatId);
  if (!avant || avant.campaign_id !== params.campaignId) return null;
  const apres = await updateCombat(supabase, params.combatId, { lighting: params.lighting });
  await recomputeMasking(supabase, { campaignId: params.campaignId, combat: apres, callerIsGm: true, locale: params.locale });
  return apres;
}

/** Après une écriture du moteur : ne recalcule que si un état qui compte pour la vue a changé. */
export function touchesPerception(conditionKeys: readonly string[]): boolean {
  return perceptionConditions(conditionKeys).some((c) => ETATS_QUI_COMPTENT.includes(c));
}

/**
 * V4-90 — ce que chaque ennemi debout voit de `who`, et l'abri entre eux :
 * de quoi dire s'il peut se cacher (`conditionPourSeCacher`). `null` : `who`
 * n'est pas posé, ou personne d'autre ne l'est (sans plan, rien ne se mesure).
 * L'abri vient de l'appelant (obstacles du combat à la table, plan de la pièce
 * en solo). Coût : rien de plus qu'une attaque quand le combat est en plein
 * jour sans zone de vue ; sinon le bloc de stats de chaque ennemi posé.
 */
export async function vuesPourSeCacher(
  supabase: TypedClient,
  params: {
    combat: CombatRow;
    rows: readonly CombatParticipantRow[];
    who: CombatParticipantRow;
    campaignId: string;
    worldId: string;
    locale: Locale;
    pcEntityIds: ReadonlySet<string>;
    callerIsGm: boolean;
    abri: (ennemi: CombatParticipantRow) => CoverLevel;
    fiche?: CharacterActionContext | null;
  },
): Promise<{ label: string; voit: Sight; abri: CoverLevel }[] | null> {
  if (!posOf(params.who) || params.rows.filter((r) => posOf(r) !== null).length < 2) return null;
  const ennemis = params.rows.filter(
    (r) => r.id !== params.who.id && r.is_ally !== params.who.is_ally && (r.hp_current ?? 1) > 0 && posOf(r) !== null && !estNeutralise(Array.isArray(r.conditions) ? r.conditions.filter((c): c is string => typeof c === "string") : []),
  );
  if (ennemis.length === 0) return [];
  const zonesVue = await zonesDeLaVue(supabase, { campaignId: params.campaignId, combatId: params.combat.id, lignes: params.rows, pcEntityIds: params.pcEntityIds, callerIsGm: params.callerIsGm });
  // Qui se cache est vu sans son Caché d'avant : on mesure s'il peut l'être.
  const moiSheet = params.fiche ? perceiverFromSheet(params.who, params.fiche) : null;
  const moi: Perceiver = { ...(moiSheet?.who ?? { id: params.who.id, pos: posOf(params.who), senses: {} }), conditions: conditionsOf(params.who).filter((c) => c !== "hidden") };
  const trivial = perceptionIsTrivial(params.combat, [params.who, ...ennemis]) && zonesVue.length === 0;
  const vus = trivial
    ? ennemis.map((e) => ({ e, who: null as Perceiver | null, lumieres: [] as LightSource[] }))
    : await Promise.all(
        ennemis.map(async (e) => {
          if (e.entity_id && params.pcEntityIds.has(e.entity_id)) {
            const ctx = await resolveCharacterActionContext(supabase, e.entity_id, params.campaignId, params.locale);
            if (ctx) {
              const p = perceiverFromSheet(e, ctx);
              return { e, who: p.who, lumieres: p.lumieres };
            }
          }
          return { e, who: (await perceiverFromStatBlock(supabase, e, params.worldId, params.locale)).who, lumieres: [] as LightSource[] };
        }),
      );
  const monde: PerceptionWorld = {
    ambient: lightingOf(params.combat),
    sources: [...(moiSheet?.lumieres ?? []), ...vus.flatMap((v) => v.lumieres), ...lumieresDesLignes(params.rows)],
    planned: true,
    zones: zonesVue,
  };
  return vus.map((v) => ({ label: v.e.label, voit: v.who ? canSee(v.who, moi, monde) : "clear", abri: params.abri(v.e) }));
}
