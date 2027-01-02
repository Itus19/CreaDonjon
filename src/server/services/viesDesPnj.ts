import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { yearLength } from "@/src/core/calendar/sortKey";
import { estSansPage, parentsDeSang } from "@/src/core/family/filiation";
import type { DonPorte } from "@/src/core/rules/dons";
import { zCharacterBlockData } from "@/src/core/schemas/blocks/character";
import { listFamilyRelationsForWorld } from "@/src/server/repos/relations";
import { ficheDUnPnj, naitrePnj, passerLesAnnees, traitsDesDons } from "@/src/core/rules/pnjSansClasse";
import { accorder, niveauDe, type Octroi } from "@/src/core/rules/pratique";
import { recettesDuPraticien } from "@/src/core/rules/recettesDuPraticien";
import type { SceneState } from "@/src/core/rules/scene";
import { vecuDeLaPersonne } from "@/src/core/rules/sceneLife";
import { zStatblockBlockData, type StatblockBlockData, type VieDUnPnj } from "@/src/core/schemas/blocks/statblock";
import type { CranDeCanalisation } from "@/src/core/worldgen/canalisation";
import { sortsEnseignes, type SortDuMonde } from "@/src/core/worldgen/sortsDeLaVille";
import { especesDuMonde, zEspeceDePeuple } from "@/src/core/worldgen/longevite";
import { donEnTraitFr, LIBELLES_DE_FICHE_FR } from "@/src/i18n/pnjSansClasseFr";
import { direLesAnnees } from "@/src/i18n/vieillirFr";
import { getCulturesForWorld, listBlocksByTypeForEntities, listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { updateBlockContent } from "@/src/server/services/blocks";
import { jeuDeNaissance, type JeuDuRuleset } from "@/src/server/services/competencesDuRuleset";
import { departDuMonde } from "@/src/server/services/profilDuRuleset";
import { retenir, type EnMemoire } from "@/src/server/services/memoireDesRegles";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-47 (`specs/regles-sans-classes.md` §5.2, ADR 0226) — la vie des PNJ d'un
 * monde aux règles sans classes, côté serveur. Leurs heures vivent dans leur
 * fiche (`statblock.life`) : ses nombres sont recalculés ici, à chaque
 * écriture, et tout ce qui lit une fiche de PNJ (combat, jets, parole) reste
 * comme il est. Rien ne change dans un monde à classes.
 *
 * Coût (docs/QUOTAS.md) : le jeu du monde, gardé cinq minutes ; à la naissance
 * d'une page, les peuples du monde (quelques ko) si on connaît le sien ;
 * ensuite une écriture par PNJ présent quand une année de sa vie est passée.
 */

/** Le jeu du monde, et qui y canalise (V5-37), fixé avec sa partie. */
type JeuDuMonde = JeuDuRuleset & { canalisation: CranDeCanalisation; /** V5-28 : faux, les vies d'avant la partie n'ont rien usé non plus. */ vieillesse: boolean };
const parMonde = new Map<string, EnMemoire<JeuDuMonde | null>>();
/** Pour les tests : tout oublier. */
export const oublierLesJeuxDuMonde = (): void => (parMonde.clear(), annees.clear());

/** Les compétences, dons et origines du monde ; `null` avec des règles à classes. À n'appeler que pour qui tient ce monde (RLS). */
export const jeuDuMonde = (supabase: TypedClient, worldId: string): Promise<JeuDuMonde | null> =>
  retenir(parMonde, supabase, worldId, async () => {
    const rulesetId = await getWorldDefaultRulesetId(supabase, worldId);
    const jeu = rulesetId ? await jeuDeNaissance(supabase, rulesetId) : null;
    if (!jeu) return null;
    const depart = await departDuMonde(supabase, worldId);
    return { ...jeu, canalisation: depart?.birth.channeling ?? "learned", vieillesse: depart?.aging ?? true };
  });

const annees = new Map<string, EnMemoire<number>>();
/** Une année de ce monde, en jours ; gardée cinq minutes, elle se demande à chaque tour. */
const anneeDuMonde = (supabase: TypedClient, worldId: string): Promise<number> => retenir(annees, supabase, worldId, async () => yearLength(await getCalendar(supabase, worldId)) || 365);

/** Ce qu'on sait de sa vie quand sa page naît ; ce qui manque se tire. */
export interface VecuDUnPnj {
  metier?: string | null;
  age?: number;
  adulte?: number;
  vie?: number;
  /** Son peuple dans ce monde : il dit son espèce. */
  peuple?: string | null;
  /** V5-38 : les sorts que tient sa ville ; un mage en sait quelques-uns. */
  sorts?: readonly SortDuMonde[];
}
/** Ce que le lieu de la scène sait d'une personne calculée. */
export const vecuDeLaScene = (scene: SceneState, seed: number): { vecu?: VecuDUnPnj } => {
  const vecu = vecuDeLaPersonne(scene, seed);
  const { sorts } = sortsEnseignes(scene.life?.settlement);
  return vecu ? { vecu: { ...vecu, ...(sorts.length > 0 ? { sorts } : {}) } } : {};
};

async function especeDuPeuple(supabase: TypedClient, worldId: string, peuple: string | null | undefined): Promise<z.infer<typeof zEspeceDePeuple> | undefined> {
  if (!peuple) return undefined;
  const lu = z.array(z.object({ id: z.string(), species: zEspeceDePeuple.optional() })).safeParse(await getCulturesForWorld(supabase, worldId));
  return lu.success ? especesDuMonde({ cultures: lu.data }).get(peuple) : undefined;
}

/**
 * Les dons de ses parents de naissance, d'après leur page : ce que le sang
 * transmet (V5-25). Une page qui naît avant le lien qui la dit parente n'en
 * reçoit rien. Coût : rien si aucun don de ces règles ne se transmet ; sinon
 * les liens de famille du monde, et les fiches de deux parents au plus.
 */
async function parentsAvecLeursDons(supabase: TypedClient, p: { worldId: string; entityId?: string | undefined }, jeu: JeuDuMonde): Promise<{ species: null; gifts?: readonly DonPorte[] }[]> {
  if (!p.entityId || !jeu.dons.some((d) => d.lineage)) return [];
  const ids = parentsDeSang(await listFamilyRelationsForWorld(supabase, p.worldId)).get(p.entityId) ?? [];
  const pages = ids.filter((id) => !estSansPage(id));
  if (pages.length === 0) return [];
  const blocs = await listBlocksByTypesForEntities(supabase, pages, ["statblock", "character"]);
  // L'ordre des parents compte : il entre dans la graine du tirage.
  return ids.map((id) => {
    const siens = blocs.filter((b) => b.entity_id === id);
    const gifts = zStatblockBlockData.safeParse(siens.find((b) => b.block_type === "statblock")?.data).data?.life?.gifts ?? zCharacterBlockData.safeParse(siens.find((b) => b.block_type === "character")?.data).data?.gifts;
    return { species: null, ...(gifts ? { gifts } : {}) };
  });
}

/** La même fiche, avec une vie : ses heures, ses dons, et les nombres qui en viennent. Inchangée dans un monde à classes. */
export async function avecSaVie(supabase: TypedClient, p: { worldId: string; entityId?: string | undefined; seed: number; archetype?: string | undefined; vecu?: VecuDUnPnj | undefined }, fiche: StatblockBlockData): Promise<StatblockBlockData> {
  const jeu = await jeuDuMonde(supabase, p.worldId);
  if (!jeu) return fiche;
  const { metier, age, adulte, vie, peuple } = p.vecu ?? {};
  const espece = await especeDuPeuple(supabase, p.worldId, peuple);
  const parents = await parentsAvecLeursDons(supabase, p, jeu);
  const life = naitrePnj({ graine: p.seed, parents, archetype: p.archetype, metier, fiche, age, adulte: adulte ?? espece?.adult, vie: vie ?? espece?.lifespan, espece: espece?.key, donsDeLEspece: jeu.donsDesEspeces[espece?.key ?? ""], canalisation: jeu.canalisation, vieillesse: jeu.vieillesse }, jeu);
  if (!life) return fiche;
  life.practice = { ...life.practice, hours: { ...life.practice.hours, ...recettesDuPraticien(p.seed, life.practice.hours, jeu.competences, p.vecu?.sorts ?? []) } };
  return ficheDUnPnj({ ...fiche, traits: [...fiche.traits, ...traitsDesDons(jeu, life.gifts, donEnTraitFr)] }, life, jeu, LIBELLES_DE_FICHE_FR);
}

/**
 * La fiche après une vie qui a changé. Un nombre que le MJ a écrit à la main
 * ne vient plus des heures : ces nombres-là restent les siens, et seules les
 * heures avancent.
 */
function ficheApres(fiche: StatblockBlockData, life: VieDUnPnj, jeu: JeuDuRuleset): StatblockBlockData {
  const attendue = fiche.life ? ficheDUnPnj(fiche, fiche.life, jeu, LIBELLES_DE_FICHE_FR) : fiche;
  const nombres = (f: StatblockBlockData) => JSON.stringify([f.ac.value, f.hp.value, Object.entries(f.abilities).sort(), Object.entries(f.saving_throws ?? {}).sort(), Object.entries(f.skills ?? {}).sort(), f.actions.map((a) => a.text)]);
  return nombres(attendue) === nombres(fiche) ? ficheDUnPnj(fiche, life, jeu, LIBELLES_DE_FICHE_FR) : { ...fiche, life };
}

const ecrire = (supabase: TypedClient, b: BlockRow, data: StatblockBlockData, callerId: string) =>
  updateBlockContent(supabase, { id: b.id, expectedVersion: b.version, display: b.display, data, visibilityLevel: b.visibility_level, visibilityScopeId: b.visibility_scope_id, changedBy: callerId, sansRevision: true });

/** Des PNJ dont le temps a passé : chacun vit ses années pleines. Rend l'âge d'où il est parti, et celui où la vieillesse l'emporterait. */
export async function vivreLeursAnnees(
  supabase: TypedClient,
  p: { worldId: string; callerId: string; graine: number; vieillesse?: boolean; jour: number; /** Le jour d'où compter pour qui n'a encore jamais été vu. */ depuis?: number; fiches: readonly BlockRow[]; petrifies?: ReadonlySet<string> }
): Promise<Map<string, { age: number; mort: number | null }>> {
  const vecus = new Map<string, { age: number; mort: number | null }>();
  // Le jour ordinaire s'arrête ici : personne n'a une année de plus.
  const joursParAn = await anneeDuMonde(supabase, p.worldId);
  const dues = p.fiches.flatMap((b) => {
    const fiche = zStatblockBlockData.safeParse(b.data).data;
    if (!fiche?.life) return [];
    const { practice, age } = fiche.life;
    const aged = practice.aged ?? (p.depuis === undefined ? undefined : { age, day: p.depuis });
    const life = aged ? { ...fiche.life, practice: { ...practice, aged } } : fiche.life;
    return !aged || p.jour < aged.day || p.jour - aged.day >= joursParAn ? [{ b, fiche, life }] : [];
  });
  if (dues.length === 0) return vecus;
  const jeu = await jeuDuMonde(supabase, p.worldId);
  if (!jeu) return vecus;
  for (const { b, fiche, life } of dues) {
    const r = passerLesAnnees(life, { id: b.entity_id, graine: p.graine, jour: p.jour, joursParAn, suspendu: p.petrifies?.has(b.entity_id) ?? false, ...(p.vieillesse === undefined ? {} : { vieillesse: p.vieillesse }) }, jeu);
    if (!r) continue;
    const ecrit = await ecrire(supabase, b, ficheApres(fiche, r.vie, jeu), p.callerId);
    if (!ecrit.ok) console.error("Les années d'un PNJ n'ont pas pu s'écrire", b.entity_id, ecrit.reason);
    else vecus.set(b.entity_id, { age: life.practice.aged?.age ?? life.age, mort: r.mort });
  }
  return vecus;
}

/** Un PNJ dont la fiche date d'avant ces règles reçoit sa vie ; `fiche` : celle qu'il a. */
export async function donnerSaVie(supabase: TypedClient, p: { worldId: string; callerId: string; seed: number; archetype?: string | undefined; vecu?: VecuDUnPnj | undefined }, b: BlockRow): Promise<boolean> {
  const fiche = zStatblockBlockData.safeParse(b.data).data;
  // Une fiche écrite à la main n'a pas de fiche de départ : elle reste ce que le MJ en a fait.
  if (!fiche?.based_on || fiche.life) return false;
  const apres = await avecSaVie(supabase, { ...p, entityId: b.entity_id }, fiche);
  return apres.life ? (await ecrire(supabase, b, apres, p.callerId)).ok : false;
}

const ficheDe = async (supabase: TypedClient, entityId: string): Promise<{ b: BlockRow; fiche: StatblockBlockData; life: VieDUnPnj } | null> => {
  const [b] = await listBlocksByTypeForEntities(supabase, [entityId], "statblock");
  const fiche = zStatblockBlockData.safeParse(b?.data).data;
  return b && fiche?.life ? { b, fiche, life: fiche.life } : null;
};

/** Les heures d'un PNJ par compétence, d'après sa fiche. */
export const heuresDuPnj = async (supabase: TypedClient, entityId: string): Promise<Readonly<Record<string, number>>> => (await ficheDe(supabase, entityId))?.life.practice.hours ?? {};

/** Le MJ accorde des heures à un PNJ, ou lui fait vivre des années : sa fiche suit. `null` : ce n'est pas un PNJ de ces règles. */
export async function accorderAUnPnj(
  supabase: TypedClient,
  p: { worldId: string; entityId: string; callerId: string; graine: number; /** Faux : l'âge n'use personne dans cette partie. */ vieillesse?: boolean; octrois: readonly Octroi[]; annees?: number; /** V5-41 : des années subies d'un coup, sans les avoir vécues : elles usent, elles n'apprennent rien. */ subies?: true },
): Promise<{ ok: true; competences: { key: string; hours: number; level: number }[]; annees?: string; /** L'âge où la vieillesse l'emporte. */ mort?: number } | { ok: false; reason: "competence_inconnue" | "forbidden" } | null> {
  const [lu, jeu] = await Promise.all([ficheDe(supabase, p.entityId), jeuDuMonde(supabase, p.worldId)]);
  if (!lu || !jeu) return null;
  if (p.octrois.some((o) => !jeu.competences.some((c) => c.key === o.key))) return { ok: false, reason: "competence_inconnue" };
  const accordee = { ...lu.life, practice: p.octrois.reduce(accorder, lu.life.practice) };
  // À la table, aucune horloge n'avance : le jour compté reste le sien.
  const { age, day } = accordee.practice.aged ?? { age: accordee.age, day: 0 };
  const r = p.annees ? passerLesAnnees({ ...accordee, ...(p.subies ? { work: {} } : {}), practice: { ...accordee.practice, aged: { ...accordee.practice.aged, age, day } } }, { id: p.entityId, graine: p.graine, jour: day + p.annees, joursParAn: 1, ...(p.vieillesse === undefined ? {} : { vieillesse: p.vieillesse }) }, jeu) : null;
  const life = r ? { ...r.vie, work: accordee.work, practice: { ...r.vie.practice, aged: { ...r.vie.practice.aged!, day } } } : accordee;
  const ecrit = await ecrire(supabase, lu.b, ficheApres(lu.fiche, life, jeu), p.callerId);
  if (!ecrit.ok) return { ok: false, reason: "forbidden" };
  const { hours } = life.practice;
  return { ok: true, competences: [...new Set(p.octrois.map((o) => o.key))].map((key) => ({ key, hours: hours[key] ?? 0, level: niveauDe(hours[key] ?? 0) })), ...(r ? { annees: direLesAnnees(r) ?? "", ...(r.mort !== null ? { mort: r.mort } : {}) } : {}) };
}
