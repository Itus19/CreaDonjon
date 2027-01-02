import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { ABILITIES, SKILLS, type Ability, type Skill } from "@/src/core/rules/abilities";
import { competenceDeLArme, FOND_DE_LA_CARACTERISTIQUE, HEURES_D_UN_JET, pratiquer } from "@/src/core/rules/competences";
import { pratiqueSousDons } from "@/src/core/rules/dons";
import { sEntrainer } from "@/src/core/rules/entrainement";
import { accorder, FAMILLE_DES_LANGUES, langueDeLaCle, niveauDe, noterLesHeures, provenance, sourceDuJet, type Octroi, type PratiqueGardee, type PratiqueSousDons, type SourceDHeures } from "@/src/core/rules/pratique";
import { UNARMED_ACTION_ID } from "@/src/core/rules/unarmedStrike";
import { getEntityById } from "@/src/server/repos/entities";
import { armeDuPersonnage, getOrInitializeRuntimeState, resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { applyRuntimeStateChange } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { anneesAccordees, facteurDuTemps } from "@/src/server/services/vieillir";
import { readReglagesDesAnnees } from "@/src/server/services/tableSettings";
import { accorderAUnPnj } from "@/src/server/services/viesDesPnj";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-20 (`specs/regles-sans-classes.md` §3, ADR 0223) — le journal de
 * pratique, côté serveur. Les heures vivent dans l'état de jeu de l'entité
 * (`entity_runtime_state.state.practice`), à côté de l'expérience : « Annuler
 * ce tour » et la sauvegarde les portent déjà. Le niveau n'y est jamais.
 *
 * Deux entrées : le moteur (`apprendre`, après un jet ou une activité) et le
 * MJ (`accorderDesHeures`).
 *
 * Coût (docs/QUOTAS.md) : rien avec un ruleset à classes. Sinon, par jet : une
 * lecture de l'état, puis une lecture et une écriture tant que la journée
 * n'est pas pleine (huit heures), et le calendrier du monde hors du solo.
 */

/** La journée où l'heure compte : celle de la scène en solo, celle du calendrier du monde à la table, sinon le jour réel. */
export async function jourDePratique(supabase: TypedClient, qui: Pick<CharacterActionContext, "worldId" | "jourDeJeu">): Promise<string> {
  if (qui.jourDeJeu !== undefined) return `scene:${qui.jourDeJeu}`;
  const date = (await getCalendar(supabase, qui.worldId)).currentDate;
  if (date && date.month !== null && date.day !== null) return `monde:${date.year}-${date.month}-${date.day}`;
  return `reel:${new Date().toISOString().slice(0, 10)}`;
}

/** Ce que les dons et l'âge de cette personne changent à l'apprentissage de cette compétence ; `null` : une compétence que ses règles n'ont pas. */
export async function apprentissageDe(supabase: TypedClient, qui: CharacterActionContext, pratique: PratiqueGardee | undefined, key: string): Promise<PratiqueSousDons | null> {
  const c = qui.competences?.catalogue.find((x) => x.key === key);
  if (!qui.competences) return null;
  // V5-48 : une langue n'a pas de fiche ; les dons des langues et l'enfance y comptent.
  if (!c && langueDeLaCle(key) === null) return null;
  const sousDons = pratiqueSousDons(qui.competences.dons, c ?? { key, family: FAMILLE_DES_LANGUES });
  // V5-28 : l'enfance et la vieillesse n'apprennent pas le corps au même pas.
  const facteur = (sousDons.facteur ?? 1) * (await facteurDuTemps(supabase, qui, pratique, c ?? "langue"));
  return { ...sousDons, ...(facteur !== 1 ? { facteur } : {}) };
}

/** Créditer des heures passées ; sans effet avec un ruleset à classes. */
export async function apprendre(supabase: TypedClient, qui: CharacterActionContext, geste: { key: string | null; heures: number; sources: readonly SourceDHeures[] }): Promise<boolean> {
  if (!qui.competences || !geste.key) return false;
  const [etat, jour] = await Promise.all([getOrInitializeRuntimeState(supabase, qui, { persist: true }), jourDePratique(supabase, qui)]);
  const dons = await apprentissageDe(supabase, qui, etat.state.practice, geste.key);
  const gagnee = pratiquer(qui.competences.catalogue, etat.state.practice, { ...geste, jour, ...(dons ? { dons } : {}) });
  if (!gagnee) return false;
  const practice = noterLesHeures(etat.state.practice, gagnee, { key: geste.key, from: provenance(geste.sources), day: jour });
  // Le jet est déjà au journal : aucun événement de plus.
  await applyRuntimeStateChange(supabase, { entityId: qui.entityId, campaignId: qui.campaignId, patch: { practice }, note: "", actor: "system" });
  return true;
}

/** Des journées entières déjà passées, l'une après l'autre (des leçons de langue). */
export async function apprendreDesJours(supabase: TypedClient, qui: CharacterActionContext, p: { key: string; source: SourceDHeures; jours: number; depuis: number }): Promise<void> {
  if (!qui.competences) return;
  const { state } = await getOrInitializeRuntimeState(supabase, qui, { persist: true });
  const dons = (await apprentissageDe(supabase, qui, state.practice, p.key)) ?? {};
  const e = sEntrainer({ catalogue: qui.competences.catalogue, pratique: state.practice, dons, ...p });
  if (e.heures > 0) await applyRuntimeStateChange(supabase, { entityId: qui.entityId, campaignId: qui.campaignId, patch: { practice: noterLesHeures(state.practice, e.pratique, { key: p.key, from: provenance([p.source]), day: `scene:${p.depuis}` }) }, note: "", actor: "system" });
}

/** Un jet résolu apprend une heure à la compétence qui l'a porté, deux s'il s'est joué de justesse. */
export async function apprendreDuJet(supabase: TypedClient, qui: CharacterActionContext, jet: { key: string | null | undefined; total: number; dc: number | null }): Promise<void> {
  if (!qui.competences || !jet.key) return;
  try {
    await apprendre(supabase, qui, { key: jet.key, heures: HEURES_D_UN_JET, sources: [sourceDuJet(jet.total, jet.dc)] });
  } catch (err) {
    // Le dé est tombé : une heure perdue ne reprend pas le jet, mais ne se tait pas.
    console.error("Heures de pratique non créditées", qui.entityId, jet.key, err);
  }
}

/** La compétence d'une attaque : celle de l'arme tenue, ou celle des mains nues. */
export function competenceDuGeste(ctx: CharacterActionContext, itemId: string): string | null {
  if (!ctx.competences) return null;
  const tenue = armeDuPersonnage(ctx, itemId);
  return "error" in tenue ? (itemId === UNARMED_ACTION_ID ? ctx.competences.lecteur.arme(null).key : null) : competenceDeLArme(tenue.weapon.properties);
}

const zJetDuTour = z.object({
  intent: z.object({ kind: z.string(), action_id: z.string().nullish() }),
  check: z.object({ total: z.number(), dc: z.number().nullable() }).nullish(),
  attack: z.object({ total: z.number() }).nullish(),
  ac: z.number().nullish(),
});

/** Le jet d'un tour solo, tel que le journal le garde, et la compétence qui l'a porté ; `null` : aucun jet de la fiche. */
export function jetDuTour(ctx: CharacterActionContext, detail: Record<string, unknown>): { key: string | null; total: number; dc: number | null } | null {
  const lu = zJetDuTour.safeParse(detail);
  if (!ctx.competences || !lu.success) return null;
  const { intent, check, attack, ac } = lu.data;
  const { lecteur } = ctx.competences;
  const cle = intent.action_id ?? "";
  if (attack) return intent.kind === "weapon_attack" ? { key: competenceDuGeste(ctx, cle), total: attack.total, dc: ac ?? null } : null;
  if (!check) return null;
  const jet = { total: check.total, dc: check.dc };
  if (intent.kind === "initiative") return { ...jet, key: lecteur.fond("reflexes").key };
  if (intent.kind === "skill_check") return { ...jet, key: SKILLS.some((s) => s === cle) ? lecteur.test(cle as Skill).key : null };
  return ABILITIES.some((a) => a === cle) ? { ...jet, key: lecteur.fond(FOND_DE_LA_CARACTERISTIQUE[cle as Ability]).key } : null;
}

export async function apprendreDuTour(supabase: TypedClient, ctx: CharacterActionContext, detail: Record<string, unknown>): Promise<void> {
  const jet = jetDuTour(ctx, detail);
  if (jet) await apprendreDuJet(supabase, ctx, jet);
}

export type RefusDOctroi = "forbidden" | "not_found" | "avec_classes" | "competence_inconnue" | "age_inconnu";

/** Le MJ accorde (ou retire) des heures, ou pose un niveau, pour chaque compétence nommée. */
export async function accorderDesHeures(
  supabase: TypedClient,
  p: { entityId: string; campaignId: string | null; callerId: string; locale: Locale; octrois: readonly Octroi[]; /** V5-28 : des années qui passent ensuite, et leurs jets de vieillesse. */ annees?: number },
): Promise<{ ok: true; competences: { key: string; hours: number; level: number }[]; annees?: string } | { ok: false; reason: RefusDOctroi }> {
  const entity = await getEntityById(supabase, p.entityId);
  if (!entity) return { ok: false, reason: "not_found" };
  if (!(await isWorldAdmin(supabase, { worldId: entity.world_id, userId: p.callerId }))) return { ok: false, reason: "forbidden" };
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) {
    // V5-47 : un PNJ n'a pas de fiche de personnage ; ses heures sont dans la sienne.
    const pnj = await accorderAUnPnj(supabase, { worldId: entity.world_id, entityId: p.entityId, callerId: p.callerId, ...(p.campaignId ? await readReglagesDesAnnees(supabase, p.campaignId) : { graine: 0 }), octrois: p.octrois, ...(p.annees ? { annees: p.annees } : {}) });
    return pnj ?? { ok: false, reason: "not_found" };
  }
  if (!ctx.competences) return { ok: false, reason: "avec_classes" };
  const { catalogue } = ctx.competences;
  if (p.octrois.some((o) => langueDeLaCle(o.key) === null && !catalogue.some((c) => c.key === o.key))) return { ok: false, reason: "competence_inconnue" };

  const { state } = await getOrInitializeRuntimeState(supabase, ctx, { persist: true });
  const jour = await jourDePratique(supabase, ctx);
  const accordee = p.octrois.reduce((avant, o) => noterLesHeures(avant, accorder(avant, o), { key: o.key, from: "gm", day: jour }), state.practice ?? { hours: {} });
  const annees = p.annees ? await anneesAccordees(supabase, ctx, { ...state, practice: accordee }, p.annees, !ctx.sansVieillesse) : null;
  if (p.annees && !annees) return { ok: false, reason: "age_inconnu" };
  const patch = annees?.patch ?? { practice: accordee };
  const noms = p.octrois.map((o) => `${catalogue.find((c) => c.key === o.key)?.name ?? `langue ${langueDeLaCle(o.key)}`} ${"level" in o ? `niveau ${o.level}` : `${o.hours > 0 ? "+" : ""}${o.hours} h`}`);
  await applyRuntimeStateChange(supabase, {
    entityId: p.entityId,
    campaignId: p.campaignId,
    patch,
    note: [...(noms.length > 0 ? [`Pratique accordée par le MJ : ${noms.join(", ")}`] : []), ...(p.annees ? [`Années passées : ${p.annees}. ${annees?.dit ?? ""}`.trim()] : [])].join(" · "),
    sessionId: p.campaignId ? await getOrOpenSessionForCampaign(supabase, p.campaignId) : null,
    actor: "gm",
    actorUserId: p.callerId,
  });
  const { hours } = patch.practice;
  return { ok: true, competences: [...new Set(p.octrois.map((o) => o.key))].map((key) => ({ key, hours: hours[key] ?? 0, level: niveauDe(hours[key] ?? 0) })), ...(annees ? { annees: annees.dit } : {}) };
}
