import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { APPEARANCE_LABEL, blockLabel } from "@/src/core/ai/npcPortrait";
import { estSansPage, lienDit, parentsDeSang } from "@/src/core/family/filiation";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { segmentPlainText } from "@/src/core/rules/concealedMarks";
import { TEMOIGNAGES_LABEL } from "@/src/core/worldgen/testimony";
import type { SceneState } from "@/src/core/rules/scene";
import { zCharacterBlockData, type CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import { infoboxValueText, zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zSettlementBlockData, type SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { especeDe, especesDeLEnfant, type EspecesDUnePersonne } from "@/src/core/worldgen/especes";
import { deriveSeed } from "@/src/core/worldgen/seed";
import {
  TRAITS_LABEL,
  airDeFamille,
  completerLEncadre,
  couleursDites,
  encadreDesTraits,
  lireLesTraits,
  neDitQueLeGenre,
  repartitionsDeLaVille,
  tirerLesTraits,
  traitsATransmettre,
  traitsEcrits,
  type PersonneATirer,
  type Trait,
  type TraitsPhysiques,
} from "@/src/core/worldgen/traits";
import { listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listFamilyRelationsForWorld, listPartOfRelationsForWorld, listRelationsOfTypesFromSources } from "@/src/server/repos/relations";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";

type TypedClient = SupabaseClient<Database>;
type Heritage = Pick<PersonneATirer, "peuples" | "parents" | "aieux" | "enfants" | "especes">;

/**
 * V4-33 — D'où une personne tient ses traits : les gens de sa ville (V4-32)
 * et sa famille de naissance, dans tous les sens (V5-83). Le moteur tire, le wiki
 * l'emporte ; ni le paragraphe « Apparence » écrit par l'IA, ni aucun autre
 * récit ne revient ici comme une donnée (ADR 0148).
 *
 * V4-34 — et de quelles espèces : celle de sa fiche ou que sa page nomme, sinon
 * celle d'un de ses parents ; l'autre reste une ascendance, sans effet de règle.
 */

export const estLEncadre = (b: BlockRow) => b.block_type === "infobox" && blockLabel(b) === TRAITS_LABEL;

const entreesDe = (b: BlockRow | undefined) => zInfoboxBlockData.safeParse(b?.data).data?.entries ?? [];

/**
 * V5-82 — Écrit des traits sur une page : un encadré neuf, ou ce qui manque à
 * celui qu'elle a déjà, sans rien y changer d'autre (`completerLEncadre`). Né au
 * MJ et jamais retouché, il se voit désormais ; sinon il garde sa visibilité.
 */
export async function ecrireLEncadre(supabase: TypedClient, p: { entityId: string; ancien: BlockRow | undefined; tires: TraitsPhysiques; callerId: string }): Promise<boolean> {
  const { ancien } = p;
  if (!ancien) return (await createBlockWithData(supabase, { entityId: p.entityId, blockType: "infobox", label: TRAITS_LABEL, visibilityLevel: "public", visibilityScopeId: null, createdBy: p.callerId, data: encadreDesTraits(p.tires) })).ok;
  const aMontrer = ancien.visibility_level === "gm" && ancien.version === 1;
  const complet = completerLEncadre(entreesDe(ancien), p.tires);
  if (!complet && !aMontrer) return true;
  const visibilite = aMontrer ? ({ visibilityLevel: "public", visibilityScopeId: null } as const) : { visibilityLevel: ancien.visibility_level, visibilityScopeId: ancien.visibility_scope_id };
  return (await updateBlockContent(supabase, { id: ancien.id, expectedVersion: ancien.version, display: ancien.display, data: complet ?? ancien.data, ...visibilite, changedBy: p.callerId })).ok;
}

/** Tout ce que la page dit d'une personne, réservé au MJ compris : le tirage s'en sert pour TAIRE un trait déjà dit, jamais pour le recopier. Sans l'encadré des traits, qui se lit à part. */
export function toutCeQuiEstEcrit(name: string, blocks: readonly BlockRow[]): string {
  const textes = blocks.flatMap((b) => {
    if (b.block_type === "text") return zTextBlockData.safeParse(b.data).data?.segments.map(segmentPlainText) ?? [];
    if (b.block_type === "infobox" && !estLEncadre(b)) return zInfoboxBlockData.safeParse(b.data).data?.entries.map((e) => infoboxValueText(e.value)) ?? [];
    return [];
  });
  return [name, ...textes].join("\n");
}

const lirePage = (blocks: readonly BlockRow[]): TraitsPhysiques => lireLesTraits(entreesDe(blocks.find(estLEncadre))).traits;
const sansLIa = (blocks: readonly BlockRow[]) => blocks.filter((b) => !(b.block_type === "text" && blockLabel(b) === APPEARANCE_LABEL));

/** Les espèces qu'une page dit : celles de sa fiche, par leur clé de règles ; à défaut celle que son nom ou ses textes nomment. */
function especesDeLaPage(nom: string, blocks: readonly BlockRow[]): EspecesDUnePersonne {
  const fiche = zCharacterBlockData.safeParse(blocks.find((b) => b.block_type === "character")?.data).data;
  const cles = (refs: readonly (BlockReference | null)[]) => refs.flatMap((r) => (r?.kind === "rule" ? [r.key] : []));
  return { species: cles([fiche?.species ?? null])[0] ?? especeDe(toutCeQuiEstEcrit(nom, sansLIa(blocks)))?.cle ?? null, ancestries: cles(fiche?.ancestries ?? []) };
}

/** Jusqu'où descendre pour trouver un visage déjà écrit : les enfants, puis leurs enfants. */
const GENERATIONS_EN_DESSOUS = 2;

/**
 * V4-33, V5-83 — Ce que chaque personne hérite : les peuples de chez elle (à
 * défaut, de chez ses parents, puis du lieu de la scène) et ce que ses parents
 * de naissance transmettent (`parentsDeSang` : ceux du wiki, et ceux qu'une
 * fratrie suppose). On remonte toute l'ascendance écrite : un parent qu'on n'a
 * jamais rencontré a déjà les traits qu'il aura ce jour-là. Et qui a des
 * enfants ou des petits-enfants déjà décrits se tire pour les expliquer : eux ne
 * changent jamais.
 *
 * Coût : rien sans personne à tirer ; sinon les attaches et les relations de
 * famille ; deux lectures de plus s'il y a une famille (leurs noms, leurs
 * blocs), deux si quelqu'un vient d'ailleurs.
 */
export async function heritagesDesGens(supabase: TypedClient, params: { worldId: string; scene: SceneState | null; ids: readonly string[] }): Promise<Map<string, Heritage>> {
  if (params.ids.length === 0) return new Map();
  const parentsDe = parentsDeSang(await listFamilyRelationsForWorld(supabase, params.worldId));
  const enfantsDe = new Map<string, string[]>();
  for (const [enfant, parents] of parentsDe) for (const p of parents) enfantsDe.set(p, [...(enfantsDe.get(p) ?? []), enfant]);
  const lignee = new Set(params.ids);
  // Un `Set` se parcourt avec ce qu'on lui ajoute en route : toute l'ascendance, chaque personne une fois.
  for (const id of lignee) for (const p of parentsDe.get(id) ?? []) lignee.add(p);
  // Puis leurs enfants et petits-enfants, et l'autre parent de ceux-là : ce qu'ils ont déjà d'écrit.
  let rang: string[] = [...lignee];
  for (let g = 0; g < GENERATIONS_EN_DESSOUS; g++) {
    const enfants = [...new Set(rang.flatMap((id) => enfantsDe.get(id) ?? []))];
    for (const id of enfants) for (const qui of [id, ...(parentsDe.get(id) ?? [])]) lignee.add(qui);
    rang = enfants;
  }
  const gens = [...lignee].filter((id) => !estSansPage(id));

  const { chezEux, ici } = await peuplesDesGens(supabase, { worldId: params.worldId, scene: params.scene, ids: gens });
  const enFamille = params.ids.some((id) => parentsDe.has(id) || enfantsDe.has(id));
  const [blocks, pages] = enFamille ? await Promise.all([listBlocksByTypesForEntities(supabase, gens, ["text", "infobox", "character"]), listEntitiesByIds(supabase, gens)]) : [[], []];
  const noms = new Map(pages.map((p) => [p.id, p.name]));
  const pageDe = new Map(gens.map((id) => [id, blocks.filter((b) => b.entity_id === id)]));
  const texteDe = (id: string) => toutCeQuiEstEcrit(noms.get(id) ?? "", sansLIa(pageDe.get(id) ?? []));

  const unique = <T,>(calcul: (id: string) => T) => {
    const faits = new Map<string, T>();
    return (id: string): T => {
      if (!faits.has(id)) faits.set(id, calcul(id));
      return faits.get(id)!;
    };
  };
  /** Ce que sa page écrit de son visage ; `null` : rien encore. */
  const ecrits = unique((id): TraitsPhysiques | null => {
    const lus = traitsEcrits(texteDe(id), lirePage(pageDe.get(id) ?? []));
    return Object.keys(lus).length > 0 ? lus : null;
  });
  // Un parent sans page est de l'espèce et du pays de la fratrie qui le suppose.
  const especesDe = (id: string): EspecesDUnePersonne => {
    if (!estSansPage(id)) return especesDeLaPage(noms.get(id) ?? "", pageDe.get(id) ?? []);
    return { species: (enfantsDe.get(id) ?? []).map((e) => especesDeLaPage(noms.get(e) ?? "", pageDe.get(e) ?? []).species).find((s) => s !== null) ?? null, ancestries: [] };
  };
  const chezLui = (id: string) => chezEux.get(id) ?? (estSansPage(id) ? (enfantsDe.get(id) ?? []).map((e) => chezEux.get(e)).find((p) => p !== undefined) : undefined);

  type Preuve = { traits: TraitsPhysiques; autreParent?: TraitsPhysiques };
  /** Les visages déjà écrits sous cette personne. Un enfant que sa page ne décrit pas encore compte par ceux de ses propres enfants. */
  const preuvesDe = (id: string, generations = GENERATIONS_EN_DESSOUS, autres: (id: string, enfant: string) => TraitsPhysiques | undefined = () => undefined): Preuve[] =>
    (enfantsDe.get(id) ?? []).flatMap((e): Preuve[] => {
      const dessous = ecrits(e) || generations <= 1 ? [] : preuvesDe(e, generations - 1);
      const traits = ecrits(e) ?? (dessous.length > 0 ? traitsATransmettre({ id: e, texte: texteDe(e), peuples: chezLui(e) ?? ici, enfants: dessous }, {}) : null);
      const autreParent = traits && autres(id, e);
      return traits ? [{ traits, ...(autreParent ? { autreParent } : {}) }] : [];
    });

  const connus = new Map<string, Heritage>();
  const heritageDe = (id: string, enCours: ReadonlySet<string>): Heritage => {
    const deja = connus.get(id);
    if (deja) return deja;
    const chemin = new Set([...enCours, id]);
    const transmis = (p: string) => traitsATransmettre({ id: p, texte: texteDe(p), ...heritageDe(p, chemin) }, lirePage(pageDe.get(p) ?? []));
    // La base refuse un cycle de `parent_of` ; on s'en garde quand même, une boucle ici figerait le tour.
    const parents = (parentsDe.get(id) ?? []).filter((p) => !chemin.has(p));
    const leurs = parents.map((p) => ({ id: p, heritage: heritageDe(p, chemin) }));
    const especes = especesDeLEnfant(id, especesDe(id), leurs.map((p) => p.heritage.especes?.species ?? null));
    // L'autre parent d'un enfant : sa page, sinon son tirage s'il passe avant dans l'ordre. L'un des deux s'explique sans l'autre, jamais les deux.
    const enfants = preuvesDe(id, GENERATIONS_EN_DESSOUS, (moi, enfant) => {
      const autre = (parentsDe.get(enfant) ?? []).find((p) => p !== moi);
      if (autre === undefined || chemin.has(autre)) return undefined;
      return ecrits(autre) ?? (autre < moi ? transmis(autre) : undefined);
    });
    const heritage: Heritage = {
      ...(especes.species ? { especes } : {}),
      peuples: chezLui(id) ?? parents.map(chezLui).find((p) => p !== undefined) ?? ici,
      ...(leurs.length > 0 ? { parents: leurs.map((p) => transmis(p.id)), aieux: leurs.map((p) => p.heritage.parents ?? []) } : {}),
      ...(enfants.length > 0 ? { enfants } : {}),
    };
    connus.set(id, heritage);
    return heritage;
  };
  return new Map(params.ids.map((id) => [id, heritageDe(id, new Set())]));
}

/**
 * La ville où chaque personne a sa place (`located_in`, sinon `works_at`), pas
 * celle où on la rencontre : `ici`, une autre, ou `null` quand sa place n'est
 * dans aucune ville. Absente : elle n'a de place nulle part.
 *
 * Coût : une lecture des relations ; deux de plus (lieux emboîtés, blocs
 * « Ville ») seulement si quelqu'un vient d'ailleurs.
 */
export async function villesDesGens(
  supabase: TypedClient,
  params: { worldId: string; scene: SceneState | null; ids: string[] }
): Promise<Map<string, "ici" | { cle: string; ville: SettlementBlockData } | null>> {
  const attaches = await listRelationsOfTypesFromSources(supabase, { worldId: params.worldId, relationTypes: ["located_in", "works_at"], sourceIds: params.ids });
  const lieuDe = new Map(
    params.ids.flatMap((id) => {
      const siennes = attaches.filter((r) => r.source_entity_id === id);
      const lieu = (siennes.find((r) => r.relation_type === "located_in") ?? siennes[0])?.target_entity_id;
      return lieu ? [[id, lieu] as const] : [];
    })
  );
  const cityId = params.scene?.life?.cityId;
  const dIci = (lieu: string) => lieu === params.scene?.locationId || lieu === cityId;
  const ailleurs = [...new Set(lieuDe.values())].filter((l) => !dIci(l));
  const parLieu = new Map<string, { cle: string; ville: SettlementBlockData }>();
  if (ailleurs.length > 0) {
    const edges = await listPartOfRelationsForWorld(supabase, params.worldId);
    const chaines = new Map(ailleurs.map((l) => [l, placeChain(l, edges)]));
    const villes = await listBlocksByTypesForEntities(supabase, [...new Set([...chaines.values()].flat())], ["settlement"]);
    for (const [lieu, chaine] of chaines) {
      const cle = chaine.find((id) => villes.some((b) => b.entity_id === id));
      const ville = zSettlementBlockData.safeParse(villes.find((b) => b.entity_id === cle)?.data);
      if (cle && ville.success) parLieu.set(lieu, { cle, ville: ville.data });
    }
  }
  return new Map([...lieuDe].map(([id, lieu]) => [id, dIci(lieu) ? "ici" : (parLieu.get(lieu) ?? null)]));
}

/**
 * V4-32 — Dans quels peuples tirer chaque personne : ceux de sa ville.
 * `ici` : ceux de la ville de la scène, pour qui n'a de place nulle part.
 */
async function peuplesDesGens(
  supabase: TypedClient,
  params: { worldId: string; scene: SceneState | null; ids: string[] }
): Promise<{ chezEux: Map<string, PersonneATirer["peuples"]>; ici: PersonneATirer["peuples"] }> {
  const life = params.scene?.life;
  const graine = deriveSeed(0, params.worldId);
  const ici = life ? repartitionsDeLaVille(life.settlement, { graine, cle: life.cityId ?? params.worldId }) : [];
  const villes = await villesDesGens(supabase, params);
  return {
    ici,
    chezEux: new Map([...villes].flatMap(([id, v]) => (v === null ? [] : [[id, v === "ici" ? ici : repartitionsDeLaVille(v.ville, { graine, cle: v.cle })] as const]))),
  };
}

/**
 * V4-33 — Donne à ces personnes, si un parent est connu, les traits qu'elles
 * tiennent de leur famille (`traits`, et la marque d'une autre espèce), dans l'encadré « Traits physiques » :
 * l'enfant né pendant une absence, l'héritier ou l'héritière qui entre en jeu.
 * Sa fiche reçoit son espèce de règles si elle n'en a pas, et son ascendance
 * s'il y en a une autre dans sa famille (V4-34).
 * Ce que leur page dit déjà n'est ni redit ni contredit ; une page qui a déjà
 * son encadré ou son « Apparence » n'est pas touchée.
 *
 * Coût : une lecture des blocs, celles de `heritagesDesGens`, une écriture par
 * personne, deux si son espèce s'écrit aussi.
 */
export async function poserLesTraitsDeFamille(
  supabase: TypedClient,
  params: { worldId: string; scene: SceneState | null; ids: readonly string[]; traits: readonly Trait[]; callerId: string }
): Promise<void> {
  if (params.ids.length === 0) return;
  const [blocks, pages, heritages] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [...params.ids], ["text", "infobox", "character"]),
    listEntitiesByIds(supabase, [...params.ids]),
    heritagesDesGens(supabase, params),
  ]);
  for (const { id, name } of pages) {
    const siens = blocks.filter((b) => b.entity_id === id);
    const heritage = heritages.get(id);
    if (!heritage?.parents) continue;
    if (heritage.especes) await ecrireLesEspeces(supabase, { fiche: siens.find((b) => b.block_type === "character"), especes: heritage.especes, callerId: params.callerId });
    // Un encadré qui ne dit encore que le genre attend ses traits.
    if (siens.some((b) => estLEncadre(b) && !neDitQueLeGenre(entreesDe(b))) || sansLIa(siens).length < siens.length) continue;
    const tires = tirerLesTraits({ id, texte: toutCeQuiEstEcrit(name, siens), ...heritage });
    const voulus = Object.fromEntries([...params.traits, "ancestry" as const].filter((t) => tires[t]).map((t) => [t, tires[t]])) as TraitsPhysiques;
    if (Object.keys(voulus).length === 0) continue;
    const pose = await ecrireLEncadre(supabase, { entityId: id, ancien: siens.find(estLEncadre), tires: voulus, callerId: params.callerId });
    if (!pose) console.error("Traits de famille non écrits", id);
  }
}

/** V4-34 — L'espèce et l'ascendance sur la fiche : seulement ce qui manque, jamais à la place de ce qui y est écrit. */
async function ecrireLesEspeces(supabase: TypedClient, params: { fiche: BlockRow | undefined; especes: EspecesDUnePersonne; callerId: string }): Promise<void> {
  const lue = zCharacterBlockData.safeParse(params.fiche?.data);
  if (!params.fiche || !lue.success) return;
  const regle = (key: string): BlockReference => ({ kind: "rule", key });
  const data: CharacterBlockData = {
    ...lue.data,
    species: lue.data.species ?? (params.especes.species ? regle(params.especes.species) : null),
    ...(lue.data.ancestries === undefined && params.especes.ancestries.length > 0 ? { ancestries: params.especes.ancestries.map(regle) } : {}),
  };
  if (data.species === lue.data.species && data.ancestries === lue.data.ancestries) return;
  const { fiche } = params;
  const ecrit = await updateBlockContent(supabase, { id: fiche.id, expectedVersion: fiche.version, display: fiche.display, data, visibilityLevel: fiche.visibility_level, visibilityScopeId: fiche.visibility_scope_id, changedBy: params.callerId });
  if (!ecrit.ok) console.error("Espèce de l'enfant non écrite", fiche.entity_id, ecrit.reason);
}

/** Ce qu'une page montre à qui la lit : l'encadré, et les couleurs que ses paragraphes publics nomment. Jamais ce que seul le MJ sait. */
function traitsEnVue(blocks: readonly BlockRow[]): TraitsPhysiques {
  const lisibles = sansLIa(blocks).filter((b) => b.visibility_level !== "gm");
  const texte = lisibles
    .filter((b) => b.block_type === "text")
    .flatMap((b) => zTextBlockData.safeParse(b.data).data?.segments ?? [])
    .filter((s) => s.visibility.level === "public" || s.visibility.level === "players")
    .map(segmentPlainText)
    .join("\n");
  const [cheveux, yeux] = [couleursDites("hair_color", texte)[0], couleursDites("eyes", texte)[0]];
  return { ...(cheveux ? { hair_color: cheveux } : {}), ...(yeux ? { eyes: yeux } : {}), ...lirePage(lisibles) };
}

/** À combien de proches on compare un visage, au plus : au-delà, le portrait devient une liste. */
const AIRS_MAX = 2;
/** Une page qui n'a pas encore de vrai nom (« Enfant de Bran », « Aubergiste, d'âge mûr ») se dit par le lien. */
const SANS_NOM = /^(enfant|parent|membre|conjoint)\b|,/i;
const PAR_LE_LIEN = { parent: "son parent", enfant: "son enfant", fratrie: "quelqu'un de sa fratrie" } as const;
const enClair = (l: { visibility_level: string }) => l.visibility_level === "public" || l.visibility_level === "players";

/** Les témoignages que la personne qui joue peut lire sur une page : ce qu'on lui a dit, mot pour mot. */
const temoignagesEnVue = (blocks: readonly BlockRow[]): string[] =>
  blocks
    .filter((b) => b.block_type === "text" && blockLabel(b) === TEMOIGNAGES_LABEL && enClair(b))
    .flatMap((b) => zTextBlockData.safeParse(b.data).data?.segments ?? [])
    .filter((s) => enClair({ visibility_level: s.visibility.level }))
    .map(segmentPlainText);

/**
 * V4-33, V5-83 — Les airs de famille que le personnage peut remarquer (« les
 * yeux de Mabelle ») : avec un parent, un enfant, une sœur ou un frère qu'il
 * connaît (`connus`, lu seulement s'il y a un proche), et des traits écrits des
 * deux côtés.
 *
 * Le lien, lui, doit être SU : que le wiki le montre, que le nom d'une des deux
 * pages le dise (« Enfant de Bran »), ou qu'un témoignage noté l'ait appris.
 * Sinon rien : une filiation secrète ne se lit pas dans ce que dit le jeu
 * (règle 5), pas même sous la forme d'une fratrie que l'on déduirait. Une
 * adoption ne donne aucun air, et ne se dit pas davantage.
 */
export async function airsDeFamille(supabase: TypedClient, params: { worldId: string; entityId: string; blocks?: readonly BlockRow[]; connus: () => Promise<ReadonlySet<string>> }): Promise<string[]> {
  const moi = params.entityId;
  const relations = await listFamilyRelationsForWorld(supabase, params.worldId);
  const adoptes = new Set(relations.filter((l) => l.relation_type === "adopted_by").map((l) => l.source_entity_id));
  type Proche = { id: string; lien: "parent" | "enfant" | "fratrie"; su: boolean };
  const proches = new Map<string, Proche>();
  const noter = (id: string, lien: Proche["lien"], su: boolean) => id !== moi && proches.set(id, { id, lien, su: su || proches.get(id)?.su === true });
  const filiations = relations.filter((l) => l.relation_type === "parent_of");
  for (const l of filiations) {
    if (l.target_entity_id === moi) noter(l.source_entity_id, "parent", enClair(l));
    if (l.source_entity_id === moi) noter(l.target_entity_id, "enfant", enClair(l));
  }
  for (const l of relations.filter((x) => x.relation_type === "sibling_of" || x.relation_type === "half_sibling_of")) {
    if ((l.source_entity_id !== moi && l.target_entity_id !== moi) || adoptes.has(l.source_entity_id) || adoptes.has(l.target_entity_id)) continue;
    noter(l.source_entity_id === moi ? l.target_entity_id : l.source_entity_id, "fratrie", enClair(l));
  }
  // Les autres enfants d'un même parent, si les deux filiations se lisent sur le wiki.
  const miens = new Set(filiations.filter((l) => l.target_entity_id === moi && enClair(l)).map((l) => l.source_entity_id));
  for (const l of filiations) if (miens.has(l.source_entity_id) && enClair(l)) noter(l.target_entity_id, "fratrie", true);
  if (proches.size === 0) return [];

  const connus = await params.connus();
  const vus = [...proches.values()].filter((p) => connus.has(p.id));
  if (vus.length === 0) return [];
  const gens = [moi, ...vus.map((p) => p.id)];
  const [blocks, pages] = await Promise.all([listBlocksByTypesForEntities(supabase, params.blocks ? gens.slice(1) : gens, ["text", "infobox"]), listEntitiesByIds(supabase, gens)]);
  const pageDe = (id: string) => (id === moi && params.blocks ? params.blocks : blocks.filter((b) => b.entity_id === id));
  const nomDe = (id: string) => pages.find((p) => p.id === id)?.name ?? "";
  const siens = traitsEnVue(pageDe(moi));
  const su = (p: Proche) => {
    if (p.su) return true;
    const dits = [...temoignagesEnVue(pageDe(moi)), ...temoignagesEnVue(pageDe(p.id))];
    return p.lien === "enfant" ? lienDit("parent", nomDe(moi), nomDe(p.id), dits) : lienDit(p.lien, nomDe(p.id), nomDe(moi), dits);
  };
  // Un parent d'abord : c'est à lui qu'on pense.
  const rang = { parent: 0, fratrie: 1, enfant: 2 };
  return vus
    .filter(su)
    .sort((a, b) => rang[a.lien] - rang[b.lien] || a.id.localeCompare(b.id))
    .flatMap((p) => airDeFamille(siens, traitsEnVue(pageDe(p.id)), SANS_NOM.test(nomDe(p.id)) ? PAR_LE_LIEN[p.lien] : nomDe(p.id)) ?? [])
    .slice(0, AIRS_MAX);
}
