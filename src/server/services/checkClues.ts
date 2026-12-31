import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { bonusDeCachette } from "@/src/core/butin/objetAssemble";
import { z } from "zod";
import type { Database } from "@/src/types/database";
import { ABILITY_LABELS, SKILL_ABILITIES, type Ability, type Skill } from "@/src/core/rules/abilities";
import { DEFAULT_CONCEAL_DC, estUnSavoirDeCreature, facetsRevealedByCheck, type RevealCheck } from "@/src/core/rules/facetReveal";
import { conditionsShift } from "@/src/core/rules/fineDc";
import { zDcDetail } from "@/src/core/schemas/runtimeState";
import { playerViewOfInventory, playerViewOfStatblock } from "@/src/core/rules/facets";
import { presentsIci } from "@/src/core/rules/scenePresence";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { concealedMarks, markFacet } from "@/src/core/rules/concealedMarks";
import { intrigueSeedOfSegment } from "@/src/core/intrigues/contact";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { SceneState } from "@/src/core/rules/scene";
import { readSearchScope } from "@/src/core/rules/searchReach";
import { BLOCS_DU_PLAN, indicesAPortee, motsDeLaPiece, planDepuisBlocs, presDe } from "@/src/server/services/scenePlan";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getCombatById, getCombatParticipantById } from "@/src/server/repos/combats";
import { nameInventoryItems, revealFacets } from "@/src/server/services/facetDiscoveries";
import { deguisementDe, FACETTE_NATURE, natureEnMots } from "@/src/core/rules/deguisements";
import { reconnaitUneCreature } from "@/src/server/services/reconnaitUneCreature";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { sortAReconnaitreChez } from "@/src/server/services/npcSpellCasting";
import { facetteSortReconnu } from "@/src/core/rules/npcSpells";
import { formatCpFr, PERSONALITY_POLES_FR, WORLDVIEW_POLES_FR } from "@/src/i18n/fr";
import { psycheRevealedByInsight } from "@/src/core/psyche/psycheDecouverte";
import { poleBandLabel } from "@/src/core/psyche/poles";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zWorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import type { Locale } from "@/src/i18n/request";
import { connuDuPiege, ddDuPiegeCache, facetteDuPiege, piegesDeLaPiece, remarquer } from "@/src/core/rules/pieges";
import { pieceCourante } from "@/src/core/rules/scene";
import { zTrapsBlockData } from "@/src/core/schemas/blocks/traps";

type TypedClient = SupabaseClient<Database>;

/** Ce qu'il faut lire d'un tour joué : un jet de compétence ou de caractéristique, son verdict, sa cible. */
const zCheckTurn = z.object({
  intent: z.object({
    kind: z.enum(["skill_check", "ability_check"]),
    action_id: z.string(),
    target_id: z.string().nullable().optional(),
  }),
  check: z.object({ total: z.number(), dc: z.number().nullable(), verdict: z.enum(["success", "fail"]).nullable(), dc_detail: zDcDetail.optional() }),
});

/** V4-98 : le total du test de cette compétence que le tour a déjà lancé, ou `null`. */
export function totalDuTest(detail: unknown, competence: string): number | null {
  const lu = zCheckTurn.safeParse(detail);
  return lu.success && lu.data.intent.kind === "skill_check" && lu.data.intent.action_id === competence ? lu.data.check.total : null;
}

const zSearchTurn = z.object({
  intent: z.object({
    kind: z.literal("skill_check"),
    action_id: z.enum(["investigation", "perception"]),
    target_id: z.string().nullable().optional(),
  }),
});

/** V3.2-126 — Le tour est-il une fouille des lieux (Investigation ou Perception, sans personne visée) ? */
export function estUneFouille(detail: unknown): boolean {
  const lu = zSearchTurn.safeParse(detail);
  return lu.success && !lu.data.intent.target_id;
}

function checkOf(kind: "skill_check" | "ability_check", actionId: string): RevealCheck | null {
  if (kind === "skill_check") return actionId in SKILL_ABILITIES ? { kind: "skill", key: actionId as Skill } : null;
  return (["str", "dex", "con", "int", "wis", "cha"] as const).includes(actionId as Ability) ? { kind: "ability", key: actionId as Ability } : null;
}

/** V3.2-86 — L'entité d'un participant de combat de cette partie, ou `null` (créature anonyme, autre partie). Deux lectures. */
async function entityOfParticipant(supabase: TypedClient, participantId: string, campaignId: string): Promise<string | null> {
  const participant = await getCombatParticipantById(supabase, participantId);
  if (!participant?.entity_id) return null;
  const combat = await getCombatById(supabase, participant.combat_id);
  return combat?.campaign_id === campaignId ? participant.entity_id : null;
}

/** Le nom d'une fiche, pour une phrase de fait établi. */
async function nomDe(supabase: TypedClient, entityId: string): Promise<string> {
  return (await listEntitiesByIds(supabase, [entityId]))[0]?.name ?? "ce personnage";
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/**
 * La fiche qu'un jet regarde (V3.2-50, V3.2-109, V3.2-116) : celle de la cible
 * (`entity:<id>`, ou l'entité d'un participant de ce combat) ; sans cible, le
 * seul autre présent de la pièce, ou le lieu lui-même s'il n'y a personne ou
 * si la phrase le nomme (« je fouille la pièce », V4-242).
 * V3.2-277 : partagée par la révélation et le DD fin d'une fouille, pour que
 * les deux regardent la même chose.
 */
async function cibleDuJet(
  supabase: TypedClient,
  params: { campaignId: string; actorEntityId: string; targetId: string | null; text?: string }
): Promise<{ entityId: string; lieuFouille: SceneState | null } | null> {
  // V3.2-126 : la scène, quand on fouille le lieu lui-même (ses indices ont une place dans la pièce).
  let lieuFouille: SceneState | null = null;
  let entityId: string | null = params.targetId?.startsWith("entity:")
    ? params.targetId.slice("entity:".length)
    : params.targetId?.startsWith("participant:")
      ? await entityOfParticipant(supabase, params.targetId.slice("participant:".length), params.campaignId)
      : null;
  if (!entityId && !params.targetId) {
    const scene = await getSceneState(supabase, params.campaignId);
    const here = scene ? [...new Set(presentsIci(scene).map((p) => p.entityId))].filter((id) => id !== params.actorEntityId) : [];
    // V4-242 : « je fouille toute la pièce » nomme le lieu, même si quelqu'un s'y trouve.
    const nommeLaPiece = scene !== null && readSearchScope(params.text ?? "", motsDeLaPiece(scene)) === "room";
    if (here.length === 1 && !nommeLaPiece) entityId = here[0]!;
    // V3.2-109 : personne d'autre dans la pièce, on fouille le lieu lui-même (les indices d'une intrigue y sont posés).
    // V3.2-116 : le lieu seul, jamais ceux qui le contiennent : un indice ne se dévoile qu'à portée des sens.
    else if ((here.length === 0 || nommeLaPiece) && scene?.locationId) {
      entityId = scene.locationId;
      lieuFouille = scene;
    }
  }
  if (!entityId || entityId === params.actorEntityId) return null;
  return { entityId, lieuFouille };
}

/** Les signes dissimulés des blocs texte d'une fiche ; dans un lieu fouillé, seulement ceux à portée (V3.2-126). */
function marquesAPortee(
  blocks: readonly { block_type: string; data: unknown; display_order: number }[],
  lieuFouille: SceneState | null,
  p: { actorEntityId: string; text: string }
): { marks: ReturnType<typeof concealedMarks>; repereDe: Map<string, string | null> } {
  let marks = blocks.filter((b) => b.block_type === "text").flatMap((b) => {
    const lu = zTextBlockData.safeParse(b.data);
    return lu.success ? concealedMarks(lu.data.segments) : [];
  });
  const repereDe = new Map<string, string | null>();
  if (lieuFouille) {
    const lu = planDepuisBlocs(blocks, lieuFouille);
    const scope = readSearchScope(p.text, motsDeLaPiece(lieuFouille));
    const aPortee = indicesAPortee(lu, lieuFouille, { pcId: p.actorEntityId, scope });
    if (aPortee !== null) {
      for (const a of aPortee) repereDe.set(a.id, a.landmark);
      marks = marks.filter((m) => repereDe.has(m.id));
    }
  }
  return { marks, repereDe };
}

/**
 * V4-96 — Les pièges de la pièce fouillée (bloc « Pièges » du lieu), avec leur fiche.
 * Un piège se remarque de toute la pièce : il n'a pas de place plus fine qu'elle.
 */
function piegesFouilles(blocks: readonly { block_type: string; data: unknown }[], lieuFouille: SceneState | null) {
  if (!lieuFouille) return [];
  const row = blocks.find((b) => b.block_type === "traps");
  const lu = row ? zTrapsBlockData.safeParse(row.data) : null;
  return lu?.success ? piegesDeLaPiece(lu.data, pieceCourante(lieuFouille)) : [];
}

/**
 * V3.2-277 (ADR 0147 §2) — Le DD d'une fouille : le plus petit DD parmi les
 * choses cachées que la révélation regardera (objets cachés, `conceal_dc` ;
 * signes dissimulés à portée), ou `null` s'il n'y a rien. Même cible et même
 * portée que `revealCluesFromCheck`. Coût : la scène au plus, une lecture des
 * blocs de la cible.
 */
export async function ddDesChosesCachees(
  supabase: TypedClient,
  params: { campaignId: string; actorEntityId: string; targetId: string | null; text: string }
): Promise<number | null> {
  const cible = await cibleDuJet(supabase, params);
  if (!cible) return null;
  const types = cible.lieuFouille ? ["inventory", "text", "traps", ...BLOCS_DU_PLAN] : ["inventory", "text"];
  const blocks = await listBlocksByTypesForEntities(supabase, [cible.entityId], types);
  const gearRow = blocks.find((b) => b.block_type === "inventory");
  const gear = gearRow ? zInventoryBlockData.safeParse(gearRow.data) : null;
  const objets = gear?.success ? gear.data.items.filter((i) => i.concealed === true).map((i) => (i.conceal_dc ?? DEFAULT_CONCEAL_DC) + bonusDeCachette(i)) : [];
  const { marks } = marquesAPortee(blocks, cible.lieuFouille, { actorEntityId: params.actorEntityId, text: params.text });
  // V4-96 : les choses encore cachées des pièges de la pièce (le DD de leur fiche, une fouille vaut pour les deux compétences).
  const pieges = piegesFouilles(blocks, cible.lieuFouille).flatMap((i) => {
    const dd = ddDuPiegeCache(i.piege, new Set(), null);
    return dd === null ? [] : [dd];
  });
  const dds = [...objets, ...marks.map((m) => m.dc), ...pieges];
  return dds.length > 0 ? Math.min(...dds) : null;
}

/**
 * V3.2-50 (ADR 0118 §5) — Après un jet réussi qui vise un PNJ (« j'observe
 * Mabelle »), le moteur choisit ce qu'il fait découvrir (`facetsRevealedByCheck`),
 * l'écrit pour la personne qui a lancé (`entity_facet_discoveries`, lié au tour),
 * et rend une phrase de fait établi pour la narration : l'IA raconte la
 * découverte, elle ne la choisit pas.
 *
 * Un jet raté, ou réussi sans rien de neuf (un objet caché a son propre DD
 * secret, `conceal_dc`), donnent la même phrase « Rien trouvé » : on ne sait
 * jamais s'il n'y avait rien.
 *
 * La cible : celle du jet (`entity:<id>`) ; sans cible, le seul PNJ de la
 * pièce s'il n'y en a qu'un, ou le lieu lui-même s'il n'y a personne
 * (V3.2-109 : les indices d'une intrigue y sont posés). En combat (V3.2-86), une cible `participant:<id>`
 * se lit comme l'entité de ce participant, s'il en a une et si son combat est
 * celui de cette partie ; une créature anonyme ne révèle rien.
 *
 * Réservé au MJ du monde (en solo : la personne qui joue), seul à lire les
 * blocs `gm` de la fiche. Coût : rien si le tour n'est pas un jet réussi ;
 * sinon une lecture de la scène au plus, une des blocs et une des facettes du
 * PNJ, une écriture groupée, et la résolution des noms d'objets découverts.
 */
export async function revealCluesFromCheck(
  supabase: TypedClient,
  params: {
    campaignId: string;
    world: { id: string; slug: string };
    locale: Locale;
    actorEntityId: string;
    callerId: string;
    eventId: string;
    detail: unknown;
    /** V3.2-126 — la phrase du tour : elle dit si l'on fouille « ici » ou toute la pièce. */
    text?: string;
  }
): Promise<{ facts: string[]; revealed: number; intrigueClues?: { seed: number; text: string }[] }> {
  const none = { facts: [], revealed: 0 };
  const parsed = zCheckTurn.safeParse(params.detail);
  if (!parsed.success) return none;
  const { intent, check } = parsed.data;
  if (check.verdict === null || check.dc === null) return none;
  const kind = checkOf(intent.kind, intent.action_id);
  if (!kind) return none;
  if (!(await isWorldAdmin(supabase, { worldId: params.world.id, userId: params.callerId }))) return none;

  const cible = await cibleDuJet(supabase, { campaignId: params.campaignId, actorEntityId: params.actorEntityId, targetId: intent.target_id ?? null, text: params.text });
  if (!cible) return none;
  const { entityId, lieuFouille } = cible;

  // V3.2-147 : un jet d'Arcanes sur un PNJ qu'on a vu lancer un sort le nomme, lié au tour (« Annuler ce tour » le retire).
  // Le DD a été fixé par le moteur à la proposition du jet, d'après le niveau du sort (`sortAReconnaitreChez`).
  if (kind.kind === "skill" && kind.key === "arcana") {
    const sort = await sortAReconnaitreChez(supabase, { campaignId: params.campaignId, npcEntityId: entityId, callerId: params.callerId, locale: params.locale });
    if (sort) {
      if (check.verdict !== "success" || check.total < sort.dd) {
        return { facts: [`${await nomDe(supabase, entityId)} : le personnage ne reconnaît pas le sort qu'il a vu lancer. Ne le nomme pas.`], revealed: 0 };
      }
      const { revealed } = await revealFacets(supabase, { campaignId: params.campaignId, entityId, facets: [facetteSortReconnu(sort.key)], userId: params.callerId, sourceEventId: params.eventId });
      return { facts: [`Le personnage reconnaît le sort que ${await nomDe(supabase, entityId)} a lancé : ${sort.nom} (niveau ${sort.niveau}).`], revealed: revealed.length };
    }
  }

  // Le lieu fouillé : ses blocs « Pièces » et « Plans des pièces » viennent dans la même lecture.
  // V3.2-63 : et sa psyché, que la Perspicacité perçoit.
  const types = lieuFouille
    ? ["statblock", "inventory", "personality", "worldview", "traps", ...BLOCS_DU_PLAN]
    : ["statblock", "inventory", "text", "personality", "worldview"];
  const [blocks, knownByEntity] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [entityId], types),
    listFacetDiscoveries(supabase, { campaignId: params.campaignId, entityIds: [entityId], userId: params.callerId }),
  ]);
  const sheetRow = blocks.find((b) => b.block_type === "statblock");
  const gearRow = blocks.find((b) => b.block_type === "inventory");
  const sheet = sheetRow ? zStatblockBlockData.safeParse(sheetRow.data) : null;
  const gear = gearRow ? zInventoryBlockData.safeParse(gearRow.data) : null;
  const sheetData = sheet?.success ? sheet.data : null;
  const gearData = gear?.success ? gear.data : null;
  // V3.2-81 : ses signes distinctifs dissimulés (un tatouage sous la manche), dans ses blocs texte.
  // V3.2-126 : dans le lieu, seule la zone fouillée compte (« ici », environ 3 m, ou toute la pièce) ;
  // un indice ailleurs dans la pièce, ou dans une autre pièce, n'est jamais trouvé, quel que soit le jet.
  const { marks, repereDe } = marquesAPortee(blocks, lieuFouille, { actorEntityId: params.actorEntityId, text: params.text ?? "" });
  const persRow = blocks.find((b) => b.block_type === "personality");
  const visionRow = blocks.find((b) => b.block_type === "worldview");
  const pers = persRow ? zPersonalityBlockData.safeParse(persRow.data) : null;
  const vision = visionRow ? zWorldviewBlockData.safeParse(visionRow.data) : null;
  const persData = pers?.success ? pers.data : null;
  const visionData = vision?.success ? vision.data : null;
  const lisPsyche = kind.kind === "skill" && kind.key === "insight" && (persData !== null || visionData !== null);
  // V4-184 (choix de l'auteur) : la Perspicacité perce aussi un métamorphe sous sa forme d'emprunt, contre 10 + sa Tromperie.
  const deguise = kind.kind === "skill" && kind.key === "insight" && sheetData ? deguisementDe(sheetData) : null;
  const nameOf = async () => (await listEntitiesByIds(supabase, [entityId]))[0]?.name ?? "ce personnage";
  // Retour de l'auteur (27 novembre) : un jet raté et une fouille vide disent la même chose,
  // pour que la personne qui joue ne sache pas s'il n'y avait rien ou si son jet était trop faible.
  const nothingFound = async () => ({
    facts: [`Rien trouvé sur ${await nameOf()} : ne dis pas s'il y avait quelque chose à trouver, et n'invente aucun détail.`],
    revealed: 0,
  });
  // V4-96 : les pièges de la pièce fouillée.
  const pieges = piegesFouilles(blocks, lieuFouille);
  // V3.2-126 : fouiller un lieu sans rien à portée dit « rien trouvé », comme une fouille ratée.
  if (!sheetData && !gearData && marks.length === 0 && !lisPsyche && pieges.length === 0) return lieuFouille ? nothingFound() : none;
  if (check.verdict === "fail") return nothingFound();

  const known = knownByEntity.get(entityId) ?? new Set<string>();
  // V3.2-277 (ADR 0147 §2) : les conditions de la scène (pénombre, hâte…) pèsent sur chaque chose cachée comme sur
  // le DD du jet ; on les retire du total pour le comparer au DD propre de chaque chose. La marge ne change pas.
  const decalage = check.dc_detail ? conditionsShift(check.dc_detail) : 0;
  const facets = [
    ...facetsRevealedByCheck({
      reconnait: sheetData !== null && estUnSavoirDeCreature(kind) && (await reconnaitUneCreature(supabase, { campaignId: params.campaignId, entityId: params.actorEntityId, skill: kind.key as Skill })),
      check: kind,
      total: check.total - decalage,
      dc: check.dc - decalage,
      npc: { sheet: sheetData ? { actions: sheetData.actions.length, traits: sheetData.traits.length } : null, gear: gearData, marks },
      known,
    }),
    // V3.2-63 : la Perspicacité lit aussi sa psyché ; une aspiration cachée ne se découvre que comme ça (ou par un aveu, plus tard).
    ...(lisPsyche ? psycheRevealedByInsight({ margin: check.total - check.dc, personality: persData, worldview: visionData, known }) : []),
    ...(deguise && !known.has(FACETTE_NATURE) && check.total - decalage >= deguise.dd ? [FACETTE_NATURE] : []),
    // V4-96 : ce que la fouille remarque des pièges de la pièce, au DD de leur fiche (Chercher ou Étudier, le moteur fouille avec l'une ou l'autre).
    ...(kind.kind === "skill"
      ? pieges.flatMap((i) => remarquer(i.piege, { competence: kind.key, total: check.total - decalage, fouille: true }).map((d) => facetteDuPiege(i.instance.id, d)))
      : []),
  ];
  if (facets.length === 0) return nothingFound();
  const { revealed } = await revealFacets(supabase, { campaignId: params.campaignId, entityId, facets, userId: params.callerId, sourceEventId: params.eventId });
  if (revealed.length === 0) return nothingFound();

  // La phrase dit seulement ce qui vient d'être découvert, construite comme la vue joueur.
  const fresh = new Set(revealed);
  const parts: string[] = [];
  if (sheetData) {
    const view = playerViewOfStatblock(sheetData, fresh);
    for (const [ability, score] of Object.entries(view.abilities)) {
      parts.push(`${ABILITY_LABELS[ability as Ability]} ${score} (${signed(Math.floor((score - 10) / 2))})`);
    }
    if (view.ac !== undefined) parts.push(`CA ${view.ac}`);
    if (view.hp !== undefined) parts.push(`${view.hp} PV`);
    for (const action of view.actions) parts.push(`sait se battre : ${action.name}`);
    // V4-90 (Étude) : ce que le savoir apprend de ce genre de créature.
    for (const trait of view.traits) parts.push(`trait : ${trait.name}`);
    // V5-46 : ce qui la blesse, pour qui a poussé ce savoir.
    if (view.defenses) parts.push(view.defenses.length > 0 ? view.defenses.join(", ") : "ni immunité, ni résistance, ni vulnérabilité");
  }
  if (gearData) {
    const view = playerViewOfInventory(gearData, fresh);
    const named = await nameInventoryItems(supabase, {
      world: params.world,
      locale: params.locale,
      items: view.items.map((i) => ({ id: i.id, qty: i.qty, ...("ref" in i ? { ref: i.ref } : { label: i.label }) })),
    });
    for (const item of named) parts.push(`${item.name} (caché)`);
    if (view.currency) {
      const c = view.currency;
      parts.push(`bourse : ${formatCpFr(c.pp * 1000 + c.gp * 100 + c.ep * 50 + c.sp * 10 + c.cp)}`);
    }
  }
  // V4-184 : sa vraie nature, percée.
  if (fresh.has(FACETTE_NATURE)) parts.push(`nature : ${natureEnMots(sheetData?.creature_type ?? null)}`);
  // V3.2-63 : ce que la Perspicacité a perçu de sa psyché, en mots.
  if (persData) {
    for (const pole of persData.poles) if (fresh.has(`pole:${pole.key}`)) parts.push(`tempérament : ${poleBandLabel(PERSONALITY_POLES_FR[pole.key], pole.value)}`);
    for (const a of persData.aspirations) if (fresh.has(`aspiration:${a.id}`)) parts.push(`aspire en secret à : ${a.text}`);
    persData.lines.forEach((l, i) => {
      if (fresh.has(`line:${i}`)) parts.push(`ne franchira pas cette ligne : ${l}`);
    });
    persData.limits.forEach((l, i) => {
      if (fresh.has(`limit:${i}`)) parts.push(`limite : ${l}`);
    });
  }
  if (visionData) {
    for (const pole of visionData.poles) if (fresh.has(`worldview:${pole.key}`)) parts.push(`conviction : ${poleBandLabel(WORLDVIEW_POLES_FR[pole.key], pole.value)}`);
  }
  // V3.2-112 : un indice d'intrigue se dit « indice », et revient à l'appelant pour ouvrir une offre de quête.
  const intrigueClues: { seed: number; text: string }[] = [];
  for (const mark of marks) {
    if (!fresh.has(markFacet(mark.id))) continue;
    const seed = intrigueSeedOfSegment(mark.id);
    if (seed !== null) intrigueClues.push({ seed, text: mark.text });
    const ou = presDe(repereDe.get(mark.id) ?? null);
    const quoi = seed !== null ? "indice" : "signe distinctif";
    parts.push(`${quoi}${ou ? ` ${ou}` : ""} : ${mark.text}`);
  }
  // V4-96 : un piège remarqué se dit avec ce qu'on en a vu et comment on le neutralise ; jamais son DD.
  for (const i of pieges) {
    const vus = i.piege.detection.filter((d) => fresh.has(facetteDuPiege(i.instance.id, d.id)));
    if (vus.length === 0) continue;
    const connu = connuDuPiege(i.instance.id, new Set([...known, ...fresh]));
    const comment = i.piege.neutralisation.filter((n) => connu.has(n.requiert)).map((n) => n.texte);
    parts.push(`piège (${i.piege.nom.toLowerCase()}${i.instance.objet ? `, sur ${i.instance.objet}` : ""}) : ${vus.map((d) => d.quoi).join(", ")}${comment.length > 0 ? ` ; pour le neutraliser : ${comment.join(" ou ")}` : ""}`);
  }
  if (parts.length === 0) return { facts: [], revealed: revealed.length };
  return { facts: [`Indices découverts sur ${await nameOf()} : ${parts.join(", ")}.`], revealed: revealed.length, ...(intrigueClues.length > 0 ? { intrigueClues } : {}) };
}

const zAttackTurn = z.object({
  intent: z.object({ target_id: z.string().nullable().optional() }),
  ac: z.number(),
});

/**
 * V3.2-62 — Une attaque contre un PNJ montre sa classe d'armure : le fait du
 * tour la dit déjà (« contre CA 15 — touché »). Le moteur l'enregistre comme
 * facette `ac`, liée au tour (« Annuler ce tour » la retire, V3.2-83) ; la
 * fiche découverte remplace alors l'estimation par la valeur exacte.
 *
 * Sans CA connue du moteur (`ac: null`), rien n'est révélé. Mêmes cibles et
 * même garde que les indices. Coût : rien hors d'une attaque ciblée ; sinon
 * deux lectures au plus pour un participant, une des facettes, une écriture.
 */
export async function revealAcFromAttack(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; actorEntityId: string; callerId: string; eventId: string; detail: unknown }
): Promise<boolean> {
  const parsed = zAttackTurn.safeParse(params.detail);
  if (!parsed.success) return false;
  const target = parsed.data.intent.target_id;
  if (!target) return false;
  const entityId = target.startsWith("entity:")
    ? target.slice("entity:".length)
    : target.startsWith("participant:")
      ? await entityOfParticipant(supabase, target.slice("participant:".length), params.campaignId)
      : null;
  if (!entityId || entityId === params.actorEntityId) return false;
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return false;
  const { revealed } = await revealFacets(supabase, {
    campaignId: params.campaignId,
    entityId,
    facets: ["ac"],
    userId: params.callerId,
    sourceEventId: params.eventId,
  });
  return revealed.length > 0;
}
