import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { concealedMarks, markFacet } from "@/src/core/rules/concealedMarks";
import { oublier, sansLesOublis, souvenirVise } from "@/src/core/rules/npcKnowledge";
import { pensees } from "@/src/core/psyche/pensees";
import type { LectureDeLaCible } from "@/src/core/rules/reveler";
import type { SceneState } from "@/src/core/rules/scene";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { zWorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { getCombatParticipantById } from "@/src/server/repos/combats";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { listNpcKnowledge } from "@/src/server/repos/npcKnowledge";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { getWorldById } from "@/src/server/repos/worlds";
import { nameInventoryItems, revealFacets } from "@/src/server/services/facetDiscoveries";
import { penseesFr } from "@/src/i18n/penseesFr";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-40 (`specs/regles-sans-classes.md` §7.6) — en solo, les sorts qui lisent
 * ou touchent une créature : voir à travers ce qui cache, lire les pensées,
 * effacer un souvenir. Le lancer dit qui est touché (`detail.esprit`) ; la
 * boucle de tour, qui connaît l'événement du tour, lit et écrit ici : ce qui
 * est découvert y est lié, « Annuler ce tour » le retire donc.
 *
 * Un souvenir effacé ne se supprime pas en base : la scène retient ce que le
 * PNJ a oublié (`scene.oublis`), et tout ce qui lit son savoir l'écarte.
 *
 * Coût (docs/QUOTAS.md) : rien sans un tel sort ; sinon une à quatre lectures par cible, une écriture de facettes.
 */
export type EffetSurLEsprit = LectureDeLaCible | "forget";
export interface EspritTouche {
  id: string;
  label: string;
  effet: EffetSurLEsprit;
}

/** Ce qu'un sort résolu fait à l'esprit ou à la vue de ses cibles ; les réussites de sauvegarde n'y sont pas (branche ratée seulement). */
export const espritsTouches = (resolus: readonly ResolvedEffect[], nomDe: (id: string) => string): EspritTouche[] =>
  resolus.flatMap((e): EspritTouche[] => {
    if (e.action === "forget") return [{ id: e.who, label: nomDe(e.who), effet: "forget" }];
    if (e.action === "reveal" && (e.what === "concealed" || e.what === "mind")) return [{ id: e.who, label: nomDe(e.who), effet: e.what }];
    return [];
  });

/** La page de la cible : l'entité, ou celle de sa ligne de combat. `null` : une créature sans page. */
async function pageDe(supabase: TypedClient, id: string): Promise<string | null> {
  if (id.startsWith("participant:")) return (await getCombatParticipantById(supabase, id.slice("participant:".length)))?.entity_id ?? null;
  return id.replace(/^entity:/, "") || null;
}

interface Tour {
  scene: SceneState;
  campaignId: string;
  worldId: string;
  locale: Locale;
  pcId: string;
  callerId: string;
  eventId: string | null;
  text: string;
}

async function voirATravers(supabase: TypedClient, p: Tour, entityId: string, nom: string): Promise<string> {
  const blocs = await listBlocksByTypesForEntities(supabase, [entityId], ["inventory", "text"]);
  const objets = blocs.flatMap((b) => (b.block_type === "inventory" ? (zInventoryBlockData.safeParse(b.data).data?.items ?? []) : [])).filter((i) => i.concealed === true);
  const signes = blocs.flatMap((b) => {
    const lu = b.block_type === "text" ? zTextBlockData.safeParse(b.data) : null;
    return lu?.success ? concealedMarks(lu.data.segments) : [];
  });
  if (objets.length === 0 && signes.length === 0) return `Le personnage voit à travers ce que porte ${nom} : rien n'y est dissimulé.`;
  await revealFacets(supabase, { campaignId: p.campaignId, entityId, facets: [...objets.map((i) => `item:${i.id}`), ...signes.map((s) => markFacet(s.id))], userId: p.callerId, sourceEventId: p.eventId });
  const world = objets.length > 0 ? await getWorldById(supabase, p.worldId) : null;
  const noms = await nameInventoryItems(supabase, { world: { id: p.worldId, slug: world?.slug ?? "" }, locale: p.locale, items: objets.map((i) => ({ id: i.id, qty: i.qty, ...("ref" in i ? { ref: i.ref } : { label: i.label }) })) });
  return `Le personnage voit à travers ce que porte ${nom}, qui dissimulait : ${[...noms.map((n) => n.name), ...signes.map((s) => s.text)].join(", ")}.`;
}

async function lireLesPensees(supabase: TypedClient, p: Tour, entityId: string, nom: string): Promise<string> {
  const [blocs, attitudes, connues] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [entityId], ["personality", "worldview"]),
    listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: [entityId], targetEntityId: p.pcId }),
    listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [entityId], userId: p.callerId }),
  ]);
  const personality = blocs.flatMap((b) => (b.block_type === "personality" ? (zPersonalityBlockData.safeParse(b.data).data ?? []) : []))[0] ?? null;
  const worldview = blocs.flatMap((b) => (b.block_type === "worldview" ? (zWorldviewBlockData.safeParse(b.data).data ?? []) : []))[0] ?? null;
  const lu = pensees({ axes: attitudes[0]?.axes, personality, worldview, connues: connues.get(entityId) ?? new Set() });
  if (lu.secret) await revealFacets(supabase, { campaignId: p.campaignId, entityId, facets: [lu.secret], userId: p.callerId, sourceEventId: p.eventId });
  return penseesFr(nom, lu, personality, worldview);
}

async function effacer(supabase: TypedClient, p: Tour, entityId: string, nom: string): Promise<{ fait: string; scene: SceneState }> {
  const su = await listNpcKnowledge(supabase, { campaignId: p.campaignId, subjectId: p.pcId, knowerIds: [entityId] });
  const vise = souvenirVise(sansLesOublis(su, p.scene.oublis), p.text);
  if (!vise) return { fait: `${nom} ne garde du personnage aucun souvenir à effacer.`, scene: p.scene };
  // Ce que ce PNJ savait ne se dit pas au joueur (règle 5) : il l'apprend en voyant qu'il ne le sait plus.
  return { fait: `Un souvenir du personnage quitte la mémoire de ${nom}, sans que rien ne le lui signale. Ne dis pas lequel.`, scene: { ...p.scene, oublis: oublier(p.scene.oublis, vise) } };
}

/** Joue ce que les sorts du tour ont fait aux esprits touchés ; rend la scène et ce que le récit doit savoir. */
export async function espritDuTour(supabase: TypedClient, p: Tour & { touches: readonly EspritTouche[] }): Promise<{ scene: SceneState; faits: string[] }> {
  let scene = p.scene;
  const faits: string[] = [];
  for (const t of p.touches) {
    const entityId = await pageDe(supabase, t.id);
    if (entityId === p.pcId) continue;
    if (!entityId) {
      faits.push(`${t.label} : cette créature n'a pas de page ; le sort n'y lit rien et n'y change rien.`);
      continue;
    }
    if (t.effet === "concealed") faits.push(await voirATravers(supabase, p, entityId, t.label));
    else if (t.effet === "mind") faits.push(await lireLesPensees(supabase, p, entityId, t.label));
    else {
      const r = await effacer(supabase, { ...p, scene }, entityId, t.label);
      scene = r.scene;
      faits.push(r.fait);
    }
  }
  return { scene, faits };
}
