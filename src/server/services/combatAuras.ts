import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { aurasCovering, immunitesDEtatRecues, porteUneAura, type AuraSource } from "@/src/core/rules/auras";
import { aurasDeLaLanceuseSur } from "@/src/core/rules/forcedSaveFailure";
import type { ForcedSaveFailuresBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { distance, type Point } from "@/src/core/rules/geometry";
import { abriDesModificateurs, MARQUE_CHATIMENT_DE_PROTECTION } from "@/src/core/rules/abri";
import { esquiveDesModificateurs } from "@/src/core/rules/roublard";
import type { ActiveEffect } from "@/src/core/rules/sheet";
import { getActiveCombatForCampaign, listCombatParticipants, type CombatParticipantRow } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import type { Locale } from "@/src/i18n/request";
import { effetsDesZonesPour } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

/** Aucune aura du SRD ne dépasse 9 m (Aura étendue) ; une marge, pour ne charger que les fiches proches. */
const PORTEE_MAX_AURA = 18;

const posOf = (p: CombatParticipantRow): Point | null => (p.pos_x !== null && p.pos_y !== null ? { x: Number(p.pos_x), y: Number(p.pos_y) } : null);
/** V4-146 (esquisse A) : les lignes dans l'aura desquelles le MJ a dit celle-ci, sans plan (absente avant la migration : rien). */
const declareesDe = (p: CombatParticipantRow): string[] => (Array.isArray(p.in_aura_of) ? p.in_aura_of : []);
/** Une source à lire pour cette cible : dite par le MJ, ou posée à portée d'une cible posée. */
const aPortee = (source: CombatParticipantRow, cible: CombatParticipantRow, posCible: Point | null) => {
  if (declareesDe(cible).includes(source.id)) return true;
  const pos = posOf(source);
  return pos !== null && posCible !== null && distance(pos, posCible) <= PORTEE_MAX_AURA;
};
const conditionsOf = (p: CombatParticipantRow) => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);

function sourcesOf(ctx: Pick<CharacterActionContext, "characterData" | "sheet">, row: CombatParticipantRow, team: string): AuraSource[] {
  return ctx.sheet.features
    .filter((f) => (f.auras ?? []).length > 0)
    .map((f) => ({ id: row.id, pos: posOf(row), team, conditions: conditionsOf(row), numbers: actorNumbersFor(ctx, f.key), label: f.label, auras: f.auras ?? [] }));
}

/**
 * V3.1-169 (ADR 0077) — les auras qu'un personnage reçoit sur le plan du
 * combat en cours : celles des PJ posés près de lui (Aura de protection), et
 * les siennes si elles le couvrent (`self`). Rendues comme des effets en
 * couche 7, à passer à `resolveCharacterActionContext` ; recalculées à chaque
 * jet, jamais stockées (règle 16). Rien hors combat ; sans position, seules
 * ses propres auras et celles que le MJ a dites à la main (V4-146, `in_aura_of`).
 *
 * `self` : la fiche déjà chargée du personnage (ses propres auras), pour ne
 * pas la relire.
 *
 * Coût (QUOTAS) : le combat, ses participants (lecture signée chez une
 * joueuse), les PJ de la campagne, et une fiche par AUTRE PJ posé à 18 m ou
 * moins ; appelé seulement par les jets qui lisent une aura (sauvegardes).
 */
export async function receivedAurasFor(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; locale: Locale; callerIsGm: boolean; self?: CharacterActionContext },
): Promise<ActiveEffect[]> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || (combat.status !== "running" && combat.status !== "rolling")) return [];
  const participants = params.callerIsGm
    ? await listCombatParticipants(supabase, combat.id)
    : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const cible = participants.find((p) => p.entity_id === params.entityId);
  if (!cible) return [];
  const posCible = posOf(cible);
  // V4-146 (esquisse A) : sans jeton, seules comptent ses propres auras et celles que le MJ a dites.
  if (!posCible && !params.self && declareesDe(cible).length === 0) return [];

  const pcs = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const teamOf = (p: CombatParticipantRow) => (p.is_ally || (p.entity_id !== null && pcs.has(p.entity_id)) ? "pj" : "adv");

  const proches = participants.filter((p) => p.id !== cible.id && p.entity_id !== null && pcs.has(p.entity_id) && aPortee(p, cible, posCible));
  const fiches = await Promise.all(proches.map((p) => resolveCharacterActionContext(supabase, p.entity_id!, params.campaignId, params.locale)));
  const sources: AuraSource[] = proches.flatMap((p, i) => {
    const ctx = fiches[i];
    return ctx ? sourcesOf(ctx, p, teamOf(p)) : [];
  });
  if (params.self) sources.push(...sourcesOf(params.self, cible, teamOf(cible)));

  // V4-167 : ce que donnent les zones où il se tient (Sanctuaire de dame Nature), lu comme une aura.
  const zones = await effetsDesZonesPour(supabase, { campaignId: params.campaignId, lignes: participants, pcEntityIds: pcs, cible, callerIsGm: params.callerIsGm });
  return [...enEffets(aurasCovering({ target: { id: cible.id, pos: posCible, team: teamOf(cible), declared: declareesDe(cible) }, sources })), ...zones];
}

/** Les auras reçues, en effets de couche 7 pour `resolveCharacterActionContext`. */
function enEffets(recues: ReturnType<typeof aurasCovering>): ActiveEffect[] {
  return recues.map((r) => ({
    key: r.key,
    label: r.label,
    modifiers: r.modifiers.map((m) => ({ target: m.target, op: m.op, ...(m.value === undefined ? {} : { value: m.value }), source: r.key, label: `${r.label} (aura)`, layer: 7 as const })),
  }));
}

/**
 * V4-169 — en solo, la fiche du personnage avec les auras qu'il porte lui-même
 * (Aura de protection d'un paladin) : le tour des PNJ lit ses sauvegardes
 * dessus. Le solo n'a qu'un PJ, et un compagnon PNJ ne porte pas d'aura de
 * fiche : ses propres auras sont les seules qu'il puisse recevoir.
 *
 * Coût (QUOTAS) : rien quand aucune de ses auras ne le couvre (le cas courant) ;
 * sinon une relecture de sa fiche, une fois par tour des PNJ.
 */
export async function ficheAvecSesPropresAuras(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; ligne: CombatParticipantRow; campaignId: string; locale: Locale; /** V4-167 : les lignes du combat, pour les zones (déjà lues par le tour des PNJ). */ lignes?: readonly CombatParticipantRow[] },
): Promise<CharacterActionContext> {
  const { ctx, ligne } = params;
  const recues = aurasCovering({ target: { id: ligne.id, pos: posOf(ligne), team: "pj", declared: declareesDe(ligne) }, sources: sourcesOf(ctx, ligne, "pj") });
  // V4-167 : et ce que donnent les zones où il se tient (Sanctuaire de dame Nature) ; rien sans objet de sort sur le plan.
  const zones = params.lignes
    ? await effetsDesZonesPour(supabase, { campaignId: params.campaignId, lignes: params.lignes, pcEntityIds: new Set([ctx.entityId]), cible: ligne, callerIsGm: true })
    : [];
  if (recues.length === 0 && zones.length === 0) return ctx;
  return (await resolveCharacterActionContext(supabase, ctx.entityId, params.campaignId, params.locale, { receivedAuras: [...enEffets(recues), ...zones] })) ?? ctx;
}

/**
 * La fiche d'un personnage avec les auras qu'il reçoit : relue seulement si
 * une aura le couvre (le cas courant ne coûte que la lecture du combat).
 */
export async function withReceivedAuras(
  supabase: TypedClient,
  ctx: CharacterActionContext,
  params: { campaignId: string; locale: Locale; callerIsGm: boolean },
): Promise<CharacterActionContext> {
  const auras = await receivedAurasFor(supabase, { entityId: ctx.entityId, ...params, self: ctx });
  if (auras.length === 0) return ctx;
  return (await resolveCharacterActionContext(supabase, ctx.entityId, params.campaignId, params.locale, { receivedAuras: auras })) ?? ctx;
}

/** V4-131 — une créature visée par un état : sa clé dans le tour, sa ligne de combat (s'il y en a une), sa fiche de PJ. */
export interface CibleDUnEtat {
  who: string;
  participant: CombatParticipantRow | null;
  /** L'entité d'un PJ (qui a une fiche) ; `null` : un monstre ou un PNJ sans fiche. */
  pcEntityId: string | null;
}

/**
 * V4-131 — les états contre lesquels chaque créature visée est immunisée :
 * ceux de sa fiche de PJ (règles et effets qui durent : Rage aveugle, Aura de
 * dévotion pour le paladin lui-même) et ceux des auras des PJ posés près
 * d'elle (Aura de dévotion, Aura de courage d'un allié). Un PNJ allié reçoit
 * les auras, pas de fiche. Recalculé à chaque fois, jamais stocké (règle 16).
 *
 * Coût (QUOTAS) : une fiche par PJ visé et par PJ posé à 18 m ou moins d'une
 * cible, chacune lue une seule fois ; appelé seulement quand un effet pose un
 * état. Les participants sont déjà lus par l'appelant.
 */
export async function immunitesDEtatDesCibles(
  supabase: TypedClient,
  params: {
    campaignId: string;
    locale: Locale;
    participants: readonly CombatParticipantRow[];
    pcEntityIds: ReadonlySet<string>;
    cibles: readonly CibleDUnEtat[];
    /** Les fiches déjà lues par l'appelant, pour ne pas les relire. */
    loaded?: readonly CharacterActionContext[];
  },
): Promise<Record<string, string[]>> {
  const fiches = new Map<string, Promise<CharacterActionContext | null>>();
  for (const c of params.loaded ?? []) fiches.set(c.entityId, Promise.resolve(c));
  const fiche = (entityId: string) => {
    if (!fiches.has(entityId)) fiches.set(entityId, resolveCharacterActionContext(supabase, entityId, params.campaignId, params.locale));
    return fiches.get(entityId)!;
  };
  const teamOf = (p: CombatParticipantRow) => (p.is_ally || (p.entity_id !== null && params.pcEntityIds.has(p.entity_id)) ? "pj" : "adv");
  const out: Record<string, string[]> = {};
  for (const c of params.cibles) {
    const propres = c.pcEntityId ? ((await fiche(c.pcEntityId))?.sheet.conditionImmunities ?? []) : [];
    const pos = c.participant ? posOf(c.participant) : null;
    let recues: string[] = [];
    if (c.participant) {
      const ligne = c.participant;
      // V4-146 (esquisse A) : sa propre aura (posé ou non), celles des PJ posés à portée, celles que le MJ a dites.
      const proches = params.participants.filter((p) => p.entity_id !== null && params.pcEntityIds.has(p.entity_id) && (p.id === ligne.id || aPortee(p, ligne, pos)));
      const sources: AuraSource[] = [];
      for (const p of proches) {
        const ctx = await fiche(p.entity_id!);
        if (ctx) sources.push(...sourcesOf(ctx, p, teamOf(p)));
      }
      recues = immunitesDEtatRecues({ target: { id: ligne.id, pos, team: teamOf(ligne), declared: declareesDe(ligne) }, sources });
    }
    const toutes = [...new Set([...propres, ...recues])];
    if (toutes.length > 0) out[c.who] = toutes;
  }
  return out;
}

/**
 * V4-146 — les immunités des lignes qui portent déjà un état (un PJ ou un allié) : sous l'Aura de dévotion, un Charmé
 * déjà posé n'a plus d'effet (« cet état n'a aucun effet sur lui tant qu'il s'y trouve »). Rendues par id de ligne.
 *
 * Coût (QUOTAS) : rien pour une ligne sans état (le cas courant) ; sinon celui d'`immunitesDEtatDesCibles`.
 */
export async function immunitesDesLignesAvecEtats(
  supabase: TypedClient,
  params: {
    campaignId: string;
    locale: Locale;
    participants: readonly CombatParticipantRow[];
    pcEntityIds: ReadonlySet<string>;
    lignes: readonly (CombatParticipantRow | null | undefined)[];
    loaded?: readonly CharacterActionContext[];
  },
): Promise<Record<string, string[]>> {
  const cibles: CibleDUnEtat[] = params.lignes
    .filter((l): l is CombatParticipantRow => !!l && conditionsOf(l).length > 0 && (l.is_ally || (l.entity_id !== null && params.pcEntityIds.has(l.entity_id))))
    .map((l) => ({ who: l.id, participant: l, pcEntityId: l.entity_id !== null && params.pcEntityIds.has(l.entity_id) ? l.entity_id : null }));
  if (cibles.length === 0) return {};
  return immunitesDEtatDesCibles(supabase, { campaignId: params.campaignId, locale: params.locale, participants: params.participants, pcEntityIds: params.pcEntityIds, cibles, ...(params.loaded ? { loaded: params.loaded } : {}) });
}

/** V4-152 : les états qui allument une aura d'abri (`while_conditions`) ; sans l'un d'eux sur un PJ, rien n'est lu. */
const ALLUMENT_UN_ABRI: readonly string[] = [MARQUE_CHATIMENT_DE_PROTECTION];

/**
 * V4-152 — l'abri qu'une créature reçoit des auras des PJ (Châtiment de
 * protection) : 0, 2 ou 5, à ajouter à sa CA au moment de l'attaque, au plus
 * fort avec celui du plan. Recalculé à chaque attaque, jamais stocké (règle 16).
 *
 * Coût (QUOTAS) : rien dans le cas courant (aucun PJ ne porte la marque) ;
 * sinon une fiche par PJ marqué à portée de la cible. Les participants sont
 * déjà lus par l'appelant.
 */
export async function abriRecuDesAuras(
  supabase: TypedClient,
  params: {
    campaignId: string;
    locale: Locale;
    participants: readonly CombatParticipantRow[];
    pcEntityIds: ReadonlySet<string>;
    cible: CombatParticipantRow;
    loaded?: readonly CharacterActionContext[];
    /** V4-167 : la lecture des effets du combat (zones) est signée chez une joueuse. Absent : MJ (le solo). */
    callerIsGm?: boolean;
  },
): Promise<{ bonus: number; source: string | null }> {
  const pos = posOf(params.cible);
  // V4-167 : l'abri d'une zone où se tient la cible (Sanctuaire de dame Nature), au plus fort avec celui des auras.
  const deZones = await effetsDesZonesPour(supabase, { campaignId: params.campaignId, lignes: params.participants, pcEntityIds: params.pcEntityIds, cible: params.cible, callerIsGm: params.callerIsGm ?? true });
  const abriDeZone = abriDesModificateurs(deZones.flatMap((z) => z.modifiers));
  const sourceDeZone = abriDeZone > 0 ? (deZones.find((z) => abriDesModificateurs(z.modifiers) === abriDeZone)?.label ?? null) : null;
  const allumes = params.participants.filter(
    (p) => p.entity_id !== null && params.pcEntityIds.has(p.entity_id) && conditionsOf(p).some((c) => ALLUMENT_UN_ABRI.includes(c)) && (p.id === params.cible.id || aPortee(p, params.cible, pos)),
  );
  if (allumes.length === 0) return { bonus: abriDeZone, source: sourceDeZone };
  const teamOf = (p: CombatParticipantRow) => (p.is_ally || (p.entity_id !== null && params.pcEntityIds.has(p.entity_id)) ? "pj" : "adv");
  const sources: AuraSource[] = [];
  for (const p of allumes) {
    const ctx = params.loaded?.find((c) => c.entityId === p.entity_id) ?? (await resolveCharacterActionContext(supabase, p.entity_id!, params.campaignId, params.locale));
    if (ctx) sources.push(...sourcesOf(ctx, p, teamOf(p)));
  }
  const recues = aurasCovering({ target: { id: params.cible.id, pos, team: teamOf(params.cible), declared: declareesDe(params.cible) }, sources });
  const bonus = abriDesModificateurs(recues.flatMap((r) => r.modifiers));
  if (abriDeZone > bonus) return { bonus: abriDeZone, source: sourceDeZone };
  return { bonus, source: bonus > 0 ? (recues.find((r) => abriDesModificateurs(r.modifiers) === bonus)?.label ?? null) : null };
}

/** V4-197 : les modificateurs d'aura qui jouent sur les dégâts subis (Aura de garde : Résistance). */
const DEFENSE_DE_DEGATS = /^(resist|immune|vulnerable)\./;

/**
 * V4-197 (Aura de garde) — à la table, les défenses contre les dégâts que donnent à un PJ les auras des autres PJ
 * posés près de lui (Résistance aux dégâts nécrotiques, psychiques et radiants), en effets de couche 7 pour
 * `resolveCharacterActionContext`. Seules les fiches des PJ porteurs d'une aura (paladin de niveau 6 ou plus) se lisent.
 *
 * Coût (QUOTAS) : les blocs de personnage des PJ posés à 18 m ou moins de la cible (une lecture), puis une fiche par
 * paladin parmi eux ; rien quand aucun autre PJ n'est posé près d'elle.
 */
export async function aurasDeDefensePour(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; cible: CombatParticipantRow; locale: Locale },
): Promise<ActiveEffect[]> {
  return aurasDesPjProches(supabase, { ...p, filtre: DEFENSE_DE_DEGATS });
}

/**
 * V4-197 (Aura d'entrain) — le bonus de Vitesse, en pieds, que les auras des autres PJ posés près d'elle donnent à
 * une créature au moment où elle bouge (`speed`, ajouté) : là où elle part, et là où elle arrive (`arrivee`, pour
 * « pénètre dans l'aura »), en une seule lecture. Même coût qu'`aurasDeDefensePour`.
 */
export async function vitesseDesAurasPour(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; cible: CombatParticipantRow; locale: Locale; arrivee?: Point },
): Promise<{ depart: number; arrivee: number }> {
  const positions = [posOf(p.cible), ...(p.arrivee ? [p.arrivee] : [])];
  const parPos = await aurasDesPjProchesAux(supabase, { ...p, filtre: /^speed$/, positions });
  const pieds = (effets: readonly ActiveEffect[] | undefined) => (effets ?? []).flatMap((e) => e.modifiers).reduce((t, m) => t + (m.op === "add" && m.value !== undefined ? m.value : 0), 0);
  return { depart: pieds(parPos[0]), arrivee: p.arrivee ? pieds(parPos[1]) : 0 };
}

async function aurasDesPjProches(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; cible: CombatParticipantRow; locale: Locale; filtre: RegExp },
): Promise<ActiveEffect[]> {
  return (await aurasDesPjProchesAux(supabase, { ...p, positions: [posOf(p.cible)] }))[0] ?? [];
}

/** Les auras reçues des autres PJ, pour la même cible à plusieurs positions : les fiches ne se lisent qu'une fois. */
async function aurasDesPjProchesAux(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; cible: CombatParticipantRow; locale: Locale; filtre: RegExp; positions: readonly (Point | null)[] },
): Promise<ActiveEffect[][]> {
  const vide = p.positions.map(() => [] as ActiveEffect[]);
  const proches = p.lignes.filter((l) => l.id !== p.cible.id && l.entity_id !== null && p.pcEntityIds.has(l.entity_id) && p.positions.some((pos) => aPortee(l, p.cible, pos)));
  if (proches.length === 0) return vide;
  const blocs = await listBlocksByTypeForEntities(supabase, proches.map((l) => l.entity_id!), "character");
  const porteurs = proches.filter((l) => blocs.some((b) => b.entity_id === l.entity_id && porteUneAura(b.data)));
  if (porteurs.length === 0) return vide;
  const fiches = await Promise.all(porteurs.map((l) => resolveCharacterActionContext(supabase, l.entity_id!, p.campaignId, p.locale)));
  const sources = porteurs.flatMap((l, i) => (fiches[i] ? sourcesOf(fiches[i]!, l, "pj") : []));
  return p.positions.map((pos) =>
    enEffets(
      aurasCovering({ target: { id: p.cible.id, pos, team: "pj", declared: declareesDe(p.cible) }, sources })
        .map((r) => ({ ...r, modifiers: r.modifiers.filter((m) => p.filtre.test(m.target)) }))
        .filter((r) => r.modifiers.length > 0),
    ),
  );
}

/**
 * V4-197 (Adversité diminuée) — pour chaque cible, les règles de la lanceuse dont l'aura la couvre quand ses règles
 * de sauvegarde le demandent (`within_own_aura`) : une adversaire posée à son rayon, ou dite dans l'aura par le MJ.
 *
 * Coût (QUOTAS) : rien sans règle qui nomme une aura ; sinon les PJ de la campagne (une lecture), pour les camps.
 */
export async function aurasDeLaLanceusePourSauvegardes(
  supabase: TypedClient,
  p: {
    campaignId: string;
    regles: ForcedSaveFailuresBlockData["failures"];
    ctx: Pick<CharacterActionContext, "sheet">;
    lanceuse: CombatParticipantRow | undefined;
    cibles: readonly CombatParticipantRow[];
    pcEntityIds?: ReadonlySet<string>;
  },
): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!p.lanceuse || !p.regles.some((r) => r.within_own_aura)) return out;
  const pcs = p.pcEntityIds ?? new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const teamOf = (l: CombatParticipantRow) => (l.is_ally || (l.entity_id !== null && pcs.has(l.entity_id)) ? "pj" : "adv");
  const lanceuse = { id: p.lanceuse.id, pos: posOf(p.lanceuse), team: teamOf(p.lanceuse) };
  for (const c of p.cibles) {
    const cles = aurasDeLaLanceuseSur({ regles: p.regles, aptitudes: p.ctx.sheet.features, lanceuse, cible: { pos: posOf(c), team: teamOf(c), declared: declareesDe(c) } });
    if (cles.length > 0) out.set(c.id, cles);
  }
  return out;
}

/**
 * V4-197 (Aura de garde, solo) — les défenses aux dégâts que les auras du personnage donnent à un allié posé près de
 * lui (un compagnon) : sa fiche déjà chargée, sans lecture de plus.
 */
export function defensesDesAurasDuPjPour(ctx: Pick<CharacterActionContext, "characterData" | "sheet">, ligneDuPj: CombatParticipantRow, allie: CombatParticipantRow): ActiveEffect["modifiers"] {
  return aurasCovering({ target: { id: allie.id, pos: posOf(allie), team: "pj", declared: declareesDe(allie) }, sources: sourcesOf(ctx, ligneDuPj, "pj") })
    .flatMap((r) => enEffets([r]))
    .flatMap((e) => e.modifiers)
    .filter((m) => DEFENSE_DE_DEGATS.test(m.target));
}

/** V4-197 (Aura d'entrain, solo) — le bonus de Vitesse (pieds) que les auras du personnage donnent à un allié posé près de lui. */
export function vitesseDesAurasDuPjPour(ctx: Pick<CharacterActionContext, "characterData" | "sheet">, ligneDuPj: CombatParticipantRow, allie: CombatParticipantRow): number {
  return aurasCovering({ target: { id: allie.id, pos: posOf(allie), team: "pj", declared: declareesDe(allie) }, sources: sourcesOf(ctx, ligneDuPj, "pj") })
    .flatMap((r) => r.modifiers)
    .reduce((t, m) => t + (m.target === "speed" && m.op === "add" && m.value !== undefined ? m.value : 0), 0);
}

/**
 * V4-197 (Esquive cavalière) — à la table, l'Esquive totale que les auras des PJ posés près d'elles donnent aux
 * créatures qui ne sont pas des PJ joués (PNJ alliés, adversaires si l'aura les touche) : par ligne, les
 * caractéristiques protégées. Le camp de chaque cible décide (`affects`), comme pour les autres auras ; seul un
 * porteur soumis lui aussi au même effet (`memeEffet`) partage son Esquive.
 *
 * Coût (QUOTAS) : rien quand aucun PJ n'est posé près d'une cible (ou dit dans son aura) ; sinon les blocs de
 * personnage de ces PJ (une lecture), puis une fiche par porteur d'aura (paladin 6+, barde 14+).
 */
export async function esquivesDesAurasPour(
  supabase: TypedClient,
  p: {
    campaignId: string;
    lignes: readonly CombatParticipantRow[];
    pcEntityIds: ReadonlySet<string>;
    cibles: readonly CombatParticipantRow[];
    locale: Locale;
    /** « La même sauvegarde » : les lignes que l'effet soumet aussi à ce jet ; seul un porteur parmi elles partage. */
    memeEffet: ReadonlySet<string>;
  },
): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const proches = p.lignes.filter((l) => l.entity_id !== null && p.pcEntityIds.has(l.entity_id) && p.memeEffet.has(l.id) && p.cibles.some((c) => c.id !== l.id && aPortee(l, c, posOf(c))));
  if (proches.length === 0) return out;
  const blocs = await listBlocksByTypeForEntities(supabase, proches.map((l) => l.entity_id!), "character");
  const porteurs = proches.filter((l) => blocs.some((b) => b.entity_id === l.entity_id && porteUneAura(b.data)));
  if (porteurs.length === 0) return out;
  const fiches = await Promise.all(porteurs.map((l) => resolveCharacterActionContext(supabase, l.entity_id!, p.campaignId, p.locale)));
  const teamOf = (l: CombatParticipantRow) => (l.is_ally || (l.entity_id !== null && p.pcEntityIds.has(l.entity_id)) ? "pj" : "adv");
  const sources = porteurs.flatMap((l, i) => (fiches[i] ? sourcesOf(fiches[i]!, l, teamOf(l)) : []));
  for (const c of p.cibles) {
    const recues = aurasCovering({ target: { id: c.id, pos: posOf(c), team: teamOf(c), declared: declareesDe(c) }, sources: sources.filter((s) => s.id !== c.id) });
    const caracs = esquiveDesModificateurs(recues.flatMap((r) => r.modifiers));
    if (caracs.length > 0) out.set(c.id, caracs);
  }
  return out;
}

/** V4-197 (Esquive cavalière, solo) — l'Esquive totale que les auras du personnage donnent à un allié posé près de lui. */
export function esquiveDesAurasDuPjPour(ctx: Pick<CharacterActionContext, "characterData" | "sheet">, ligneDuPj: CombatParticipantRow, allie: CombatParticipantRow): string[] {
  if (allie.id === ligneDuPj.id) return [];
  return esquiveDesModificateurs(aurasCovering({ target: { id: allie.id, pos: posOf(allie), team: "pj", declared: declareesDe(allie) }, sources: sourcesOf(ctx, ligneDuPj, "pj") }).flatMap((r) => r.modifiers));
}
