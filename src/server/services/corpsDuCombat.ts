import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { blessuresDuCombat, CORPS_HUMAIN, corpsDeLaCreature, garderLesBlessures, type BlessureLaissee, type CorpsTouche } from "@/src/core/plume/anatomie";
import { relireLesFaits, type FaitNarrable } from "@/src/core/plume/fait";
import type { SceneState } from "@/src/core/rules/scene";
import { pieceCourante } from "@/src/core/rules/scenePresence";
import { typeDeCreatureSrd } from "@/src/core/rules/targetRestriction";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { undoneEventIds } from "@/src/core/rules/turnUndo";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { listRecentEventsByKinds } from "@/src/server/repos/sessions";
import { refDeLigne, surLesLignes } from "@/src/server/services/faitsDuCombat";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";

type TypedClient = SupabaseClient<Database>;
type Ligne = Pick<CombatParticipantRow, "id" | "entity_id" | "rule_key" | "label" | "form">;

/**
 * V4-390 — Le corps de chaque combattant, d'après sa fiche : ce qui saigne, et où un coup peut porter. Coût : une
 * lecture des fiches, et rien pour des lignes sans page (leur nom suffit).
 */
export async function corpsDesLignes(supabase: TypedClient, lignes: readonly Ligne[]): Promise<Record<string, CorpsTouche>> {
  const pages = [...new Set(lignes.flatMap((l) => (l.entity_id ? [l.entity_id] : [])))];
  const blocs = pages.length > 0 ? await listBlocksByTypesForEntities(supabase, pages, ["statblock"]) : [];
  return Object.fromEntries(lignes.map((l) => [`participant:${l.id}`, corpsDeLaLigne(l, blocs)] as const));
}

function corpsDeLaLigne(l: Ligne, blocs: readonly { entity_id: string; data: unknown }[]): CorpsTouche {
  // Sous une forme d'emprunt (Forme sauvage), c'est elle qui reçoit le coup.
  const forme = l.form && typeof l.form === "object" && !Array.isArray(l.form) ? (l.form as { rule_key?: unknown; label?: unknown }) : null;
  if (typeof forme?.rule_key === "string") return corpsDeLaCreature({ type: "beast", noms: [forme.rule_key, typeof forme.label === "string" ? forme.label : null] });
  if (!l.entity_id) return corpsDeLaCreature({ type: null, noms: [l.rule_key, l.label] });
  const bloc = blocs.find((b) => b.entity_id === l.entity_id);
  // Une page sans fiche de créature est celle d'une personne.
  if (!bloc) return CORPS_HUMAIN;
  const fiche = zStatblockBlockData.safeParse(bloc.data).data;
  return corpsDeLaCreature({ type: fiche ? typeDeCreatureSrd(fiche.creature_type) : null, noms: [l.rule_key, l.label] });
}

/** Tout un combat relu au journal : assez pour retrouver le coup qui a abattu chacun. */
const EVENEMENTS_DU_COMBAT = 200;

/**
 * V4-390 — Le combat fini, la scène retient les corps qu'il laisse et les blessures graves de qui vit, pour les décrire
 * quand on les revoit. Coût (docs/QUOTAS.md) : à la fin d'un combat seulement, et s'il laisse quelque chose, une lecture
 * bornée du journal, une des fiches, la scène relue puis écrite. Rend ceux que le personnage a abattus d'une arme.
 */
export async function laisserLesCorps(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; pcEntityId: string | null; lignes: readonly CombatParticipantRow[]; pv: ReadonlyMap<string, number>; faits: readonly FaitNarrable[]; sauf: ReadonlySet<string>; mortDit: (l: CombatParticipantRow) => boolean }
): Promise<CoupFatal[]> {
  const gens = p.lignes.filter((l) => l.entity_id !== p.pcEntityId && !p.sauf.has(l.entity_id ?? l.id));
  if (!gens.some((l) => (p.pv.get(l.id) ?? 0) < (l.hp_max ?? 0))) return [];
  const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
  const lus = await listRecentEventsByKinds(supabase, sessionId, ["roll", "player_action", "rule_application"], EVENEMENTS_DU_COMBAT);
  const journal = lus.map((e) => ({ id: e.id, seq: e.seq, kind: e.kind, actor: e.actor, payload: (e.payload as Record<string, unknown> | null) ?? {} })).sort((a, b) => a.seq - b.seq);
  const defaits = undoneEventIds(journal);
  const passes = journal.filter((e) => !defaits.has(e.id)).flatMap((e) => relireLesFaits(e.payload.types));
  const faits = surLesLignes([...passes, ...p.faits], p.lignes, p.pcEntityId);
  const fatals = coupsFatals(faits, gens.filter((l) => (p.pv.get(l.id) ?? 0) <= 0 && !l.is_ally).map((l) => ({ ligneId: l.id, ref: refDeLigne(l, p.pcEntityId).id })));
  const [corps, scene] = await Promise.all([corpsDesLignes(supabase, gens), getSceneState(supabase, p.campaignId)]);
  if (!scene) return fatals;
  const neuves = blessuresDuCombat({
    faits,
    // Un des siens à 0 PV peut encore se relever : il n'est mort que si le moteur le dit.
    gens: gens.map((l) => ({ ref: refDeLigne(l, p.pcEntityId), id: l.entity_id ?? l.id, mort: (p.pv.get(l.id) ?? 0) <= 0 && (!l.is_ally || p.mortDit(l)), corps: corps[`participant:${l.id}`]! })),
    ici: { locationId: scene.locationId, room: pieceCourante(scene), jour: scene.time.day },
  });
  if (neuves.length > 0) await ecrire(supabase, p, scene, garderLesBlessures(scene.blessures ?? [], neuves, scene.time.day));
  return fatals;
}

/** V4-410 : qui le personnage a abattu, et le nom de ce qu'il avait en main. */
export interface CoupFatal { ligneId: string; arme: string }
function coupsFatals(faits: readonly FaitNarrable[], tombes: readonly { ligneId: string; ref: string }[]): CoupFatal[] {
  return tombes.flatMap(({ ligneId, ref }) => {
    const dernier = faits.findLast((f) => f.cible?.id === ref && (f.sorte === "coup" ? f.issue === "reussite" || f.issue === "critique" : f.sorte === "sauvegarde_au_sort" && (f.mesures?.degats ?? 0) > 0));
    return dernier?.sorte === "coup" && dernier.acteur?.estLePersonnage && dernier.moyen?.nom ? [{ ligneId, arme: dernier.moyen.nom }] : [];
  });
}

const ecrire = (supabase: TypedClient, p: { campaignId: string; callerId: string }, scene: SceneState, blessures: BlessureLaissee[]) =>
  putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, blessures: blessures.length > 0 ? blessures : undefined }, updatedBy: p.callerId });

/** Un mort de plus là où l'on arrive (V4-43) : la scène le retient. */
export async function poserUnCorps(supabase: TypedClient, p: { campaignId: string; callerId: string }, corps: (jour: number) => BlessureLaissee | null): Promise<void> {
  const scene = await getSceneState(supabase, p.campaignId);
  const neuf = scene && corps(scene.time.day);
  if (scene && neuf) await ecrire(supabase, p, scene, garderLesBlessures(scene.blessures ?? [], [neuf], scene.time.day));
}
