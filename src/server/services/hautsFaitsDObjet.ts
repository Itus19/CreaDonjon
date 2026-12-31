import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { anneesDePort, aUnNomPropre, CHANCE_D_EVEIL, objetTemoin, vivreUnHautFait, type FaitVecu } from "@/src/core/butin/hautsFaits";
import { lirePropriete } from "@/src/core/butin/proprietes";
import { TABLES_DU_BUTIN } from "@/src/core/butin/tables";
import { ligneVueParLeJoueur } from "@/src/core/rules/identification";
import { nomPropreConnu } from "@/src/core/plume/nomDObjet";
import { anneeDuJourDeJeu, type SceneState } from "@/src/core/rules/scene";
import { typeDeCreatureSrd } from "@/src/core/rules/targetRestriction";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zTimelineBlockData, type TimelineEntry } from "@/src/core/schemas/blocks/timeline";
import { HAUTS_FAITS_FR, nomAssemble } from "@/src/i18n/butinFr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { getCampaignById } from "@/src/server/repos/campaigns";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { getEntityById, listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { itemLabel } from "@/src/server/services/characterActions";
import type { CoupFatal } from "@/src/server/services/corpsDuCombat";
import { discoverEntity } from "@/src/server/services/discoveries";
import { createEntity } from "@/src/server/services/entities";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { lireLesReglagesDuMonde } from "@/src/server/services/reglagesDuMonde";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database, Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-410 (specs/butin-procedural.md §11, ADR 0218) — ce qu'un objet assemblé vit dans une partie : tuer une créature
 * nommée, clore une affaire, une nuit sur une terre marquée, dix ans au même poing, survivre à qui le portait. Les règles
 * vivent dans `core/butin/hautsFaits.ts` ; ici, on lit, on écrit le sac et la page.
 *
 * Coût (docs/QUOTAS.md) : rien sans objet assemblé équipé dans le sac (une lecture pour le savoir). Un haut fait : la
 * partie, le calendrier, les réglages du monde et la scène, une écriture du sac, et sa page (trois écritures à sa
 * naissance, une lecture et une écriture ensuite). Il y en a quelques-uns par partie, pas par tour.
 */
interface OuEtQui {
  campaignId: string;
  userId: string;
  /** Qui porte l'objet. */
  entityId: string;
}

/** Ce qu'il faut savoir du monde pour écrire un fait ; `null` : pas de partie, pas de scène, ou un calendrier sans année. */
async function contexteDe(supabase: TypedClient, p: Pick<OuEtQui, "campaignId">) {
  const [partie, scene] = await Promise.all([getCampaignById(supabase, p.campaignId), getSceneState(supabase, p.campaignId)]);
  if (!partie || !scene) return null;
  const [calendrier, reglages] = await Promise.all([getCalendar(supabase, partie.world_id), lireLesReglagesDuMonde(supabase, partie.world_id)]);
  const annee = anneeDuJourDeJeu(scene.time.day, calendrier);
  return annee === null ? null : { worldId: partie.world_id, rulesetId: partie.ruleset_id, scene, annee, chance: CHANCE_D_EVEIL[reglages?.eveils ?? "rare"], langue: langueDIci(scene) };
}
type Contexte = NonNullable<Awaited<ReturnType<typeof contexteDe>>>;
const langueDIci = (scene: SceneState) => scene.life?.settlement.history_present?.tongue ?? null;

const cleDe = (i: InventoryItem): string | null => ("ref" in i && i.ref.kind === "rule" ? i.ref.key : null);

/**
 * Écrit des faits sur des lignes du sac. `vecu` : le personnage y était, chaque fait se dit et donne une page. Rend ce qui
 * se dit, et le sac d'avant pour « Annuler ce tour ».
 */
async function ecrireLesFaits(
  supabase: TypedClient,
  p: OuEtQui & { ctx: Contexte; vecus: readonly { itemId: string; fait: Omit<FaitVecu, "year"> }[]; /** Le sac, déjà changé par l'appelant. */ depart?: InventoryBlockData; page: boolean; /** Des objets dont la page n'est pas née, et doit l'être. */ sansPage?: readonly string[] },
): Promise<{ faits: string[]; avant: InventoryBlockData | null }> {
  const sac = await loadInventory(supabase, p.entityId);
  if (!sac) return { faits: [], avant: null };
  let items = (p.depart ?? sac.data).items;
  const vises = new Set([...p.vecus.map((v) => v.itemId), ...(p.sansPage ?? [])]);
  const cles = [...new Set(items.filter((i) => vises.has(i.id)).flatMap((i) => cleDe(i) ?? []))];
  const noms = Object.fromEntries(cles.length > 0 && p.ctx.rulesetId ? await resolveRuleNames(supabase, p.ctx.rulesetId, "fr", cles) : []);
  const faits: string[] = [];
  const touches = new Set<string>(p.sansPage);
  for (const { itemId, fait } of p.vecus) {
    const item = items.find((i) => i.id === itemId);
    const suite = item && vivreUnHautFait(item, { ...fait, year: p.ctx.annee }, { langue: p.ctx.langue, chance: p.ctx.chance, vecu: true });
    if (!item || !suite) continue;
    const fiche = suite.eveil && TABLES_DU_BUTIN.proprietes.get(suite.eveil.key);
    faits.push(HAUTS_FAITS_FR.dit({
      objet: `« ${itemLabel(ligneVueParLeJoueur(item, new Map()), noms)} »`,
      titre: HAUTS_FAITS_FR.titre(fait.kind, fait.ref),
      nomme: suite.nomme,
      eveil: fiche ? { nom: fiche.name, texte: lirePropriete(fiche, suite.eveil!.set).texte } : null,
    }));
    touches.add(itemId);
    items = items.map((i) => (i.id === itemId ? ({ ...i, made: suite.made } as InventoryItem) : i));
  }
  if (touches.size === 0 && !p.depart) return { faits: [], avant: null };
  if (p.page) {
    for (const id of touches) {
      const item = items.find((i) => i.id === id)!;
      const page = await tenirLaPage(supabase, { ...p, worldId: p.ctx.worldId, item, base: noms[cleDe(item) ?? ""] ?? cleDe(item) ?? "" });
      if (page && item.made && page !== item.made.page) items = items.map((i) => (i.id === id ? ({ ...i, made: { ...i.made!, page } } as InventoryItem) : i));
    }
  }
  const ecrit = await writeInventory(supabase, sac, { ...(p.depart ?? sac.data), items }, p.userId);
  if ("error" in ecrit) {
    console.error("[V4-410] Haut fait non écrit", p.entityId, ecrit.error);
    return { faits: [], avant: null };
  }
  return { faits, avant: sac.data };
}

/**
 * La page de l'objet : elle naît à son premier haut fait, puis suit ce qu'on apprend de lui. Elle ne dit que ce que le
 * personnage sait (règle 5). Rend son identifiant ; `null` : elle n'a pas pu naître.
 */
export async function tenirLaPage(supabase: TypedClient, p: { worldId: string; campaignId: string; userId: string; item: InventoryItem; base: string }): Promise<string | null> {
  try {
    const vue = ligneVueParLeJoueur(p.item, new Map());
    const nom = nomPropreConnu(vue.made!) ?? nomAssemble(p.base, vue);
    const entries: TimelineEntry[] = (vue.made!.deeds ?? []).map((d, i) => ({
      id: `fait-${i}`,
      date: { year: d.year, month: null, day: null, precision: "year", end: null, label: null },
      kind: "custom",
      title: HAUTS_FAITS_FR.titre(d.kind, d.ref),
      summary: "",
      visibility: { level: "public", scopeId: null },
    }));
    const connue = vue.made!.page && (await getEntityById(supabase, vue.made!.page)) ? vue.made!.page : null;
    if (connue) {
      const bloc = (await listBlocksByTypesForEntities(supabase, [connue], ["timeline"]))[0];
      const lu = zTimelineBlockData.safeParse(bloc?.data);
      // V4-411 : la page d'un artefact est née sans frise ; elle la gagne à son premier haut fait.
      if (!bloc) {
        const nee = await createBlockWithData(supabase, { entityId: connue, visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, blockType: "timeline", label: HAUTS_FAITS_FR.bloc, data: { __v: 1, entries, groupBy: "none" } });
        if (!nee.ok) console.error("[V4-411] Frise d'un artefact non née", connue);
        return connue;
      }
      if (!lu.success) return connue;
      const ecrit = await updateBlockContent(supabase, { id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data: { ...lu.data, entries }, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: p.userId });
      if (!ecrit.ok) console.error("[V4-410] Frise d'un objet non écrite", connue, ecrit.reason);
      return connue;
    }
    const { id } = await createEntity(supabase, { worldId: p.worldId, createdBy: p.userId, name: nom, entityKind: "item", aliases: [] });
    const commun = { entityId: id, visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId } as const;
    const segment = { id: "objet", blockType: "paragraph" as const, visibility: null, align: "left" as const, content: [{ t: "text" as const, v: HAUTS_FAITS_FR.page(nomAssemble(p.base, vue)) }] };
    const texte = await createBlockWithData(supabase, { ...commun, blockType: "text", label: HAUTS_FAITS_FR.description, data: { __v: 1, dropCap: false, segments: [segment] } });
    const frise = await createBlockWithData(supabase, { ...commun, blockType: "timeline", label: HAUTS_FAITS_FR.bloc, data: { __v: 1, entries, groupBy: "none" } });
    if (!texte.ok || !frise.ok) console.error("[V4-410] Page d'objet née incomplète", id);
    await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.userId, entityId: id, level: "known" });
    return id;
  } catch (e) {
    // La page est un reflet : l'objet, lui, garde ses faits.
    console.error("[V4-410] Page d'objet non écrite", p.item.id, e);
    return null;
  }
}

/** Un fait que retient l'objet témoin (`objetTemoin`). */
async function vivre(supabase: TypedClient, p: OuEtQui, fait: Omit<FaitVecu, "year">): Promise<{ faits: string[]; avant: InventoryBlockData | null }> {
  const sac = await loadInventory(supabase, p.entityId);
  const temoin = sac && objetTemoin(sac.data.items);
  const ctx = temoin ? await contexteDe(supabase, p) : null;
  return ctx && temoin ? ecrireLesFaits(supabase, { ...p, ctx, vecus: [{ itemId: temoin.id, fait }], page: true }) : { faits: [], avant: null };
}

/** Le sac d'avant, sur un événement du tour : « Annuler ce tour » le rend. */
async function releverLeSac(supabase: TypedClient, p: OuEtQui, avant: InventoryBlockData, faits: readonly string[]): Promise<void> {
  const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
  await insertSessionEvent(supabase, {
    sessionId, seq: await nextEventSeq(supabase, sessionId), kind: "rule_application", actor: "system", actorUserId: null,
    payload: { __v: 1, source: "haut_fait", changes_text: [...faits], hints_text: [], ignored_text: [], others_inventory_before: [{ entity_id: p.entityId, inventory: avant }] } as unknown as Json,
  });
}

/**
 * Une affaire close par le personnage (une intrigue déjouée, une menace détruite). L'événement de la quête a déjà relevé le
 * sac d'avant.
 */
export async function hautFaitDUneAffaire(supabase: TypedClient, p: OuEtQui & { titre: string }): Promise<string[]> {
  try {
    return (await vivre(supabase, p, { kind: "foiled", ref: p.titre })).faits;
  } catch (e) {
    console.error("[V4-410] Affaire close non retenue par l'objet", p.entityId, e);
    return [];
  }
}

/**
 * Au repos : depuis quand on porte chaque objet, et dix ans au même poing ; une longue nuit sur une terre marquée. `sac` :
 * le sac déjà lu par le tour, pour ne rien lire quand on ne porte rien d'assemblé.
 */
export async function hautsFaitsDuRepos(supabase: TypedClient, p: OuEtQui & { sac: InventoryBlockData | null | undefined; long: boolean }): Promise<string[]> {
  if (!p.sac?.items.some((i) => i.made && (i.equipped || i.made.since !== undefined))) return [];
  try {
    const ctx = await contexteDe(supabase, p);
    const sac = ctx && (await loadInventory(supabase, p.entityId));
    if (!ctx || !sac) return [];
    const { lignes, change, dix } = anneesDePort(sac.data.items, ctx.annee);
    const vecus: { itemId: string; fait: Omit<FaitVecu, "year"> }[] = dix.map((d) => ({ itemId: d.id, fait: { kind: "carried", ref: String(d.ans) } }));
    const terre = p.long && ctx.scene.life?.locationId === ctx.scene.locationId ? ctx.scene.life.settlement.history_present?.hallow : undefined;
    const temoin = terre ? objetTemoin(sac.data.items) : null;
    if (terre && temoin) {
      const lieu = await getEntityById(supabase, ctx.scene.locationId);
      vecus.push({ itemId: temoin.id, fait: { kind: terre.sacred ? "hallowed" : "blighted", ...(lieu ? { ref: lieu.name } : {}) } });
    }
    // Un objet pris à quelqu'un qui en est mort arrive avec son histoire : sa page naît quand on se repose avec lui.
    const sansPage = sac.data.items.filter((i) => i.made && i.equipped && !i.made.page && (ligneVueParLeJoueur(i, new Map()).made?.deeds?.length ?? 0) > 0).map((i) => i.id);
    if (!change && vecus.length === 0 && sansPage.length === 0) return [];
    const { faits, avant } = await ecrireLesFaits(supabase, { ...p, ctx, vecus, sansPage, page: true, ...(change ? { depart: { ...sac.data, items: lignes } } : {}) });
    if (avant && faits.length > 0) await releverLeSac(supabase, p, avant, faits);
    return faits;
  } catch (e) {
    console.error("[V4-410] Repos sans suite pour les objets", p.entityId, e);
    return [];
  }
}

/** Un objet équipé qui change de main parce que quelqu'un est mort : il lui survit. Rend le sac d'avant, s'il a changé. */
async function survivre(supabase: TypedClient, p: OuEtQui & { ctx: Contexte; nom: string }): Promise<InventoryBlockData | null> {
  const sac = await loadInventory(supabase, p.entityId);
  const portes = (sac?.data.items ?? []).filter((i) => i.made && i.equipped);
  if (portes.length === 0) return null;
  // Sa page naîtra s'il passe dans la main du personnage : d'ici là, il n'est à personne.
  return (await ecrireLesFaits(supabase, { ...p, vecus: portes.map((i) => ({ itemId: i.id, fait: { kind: "outlived", ref: p.nom } })), page: false })).avant;
}

/** Le personnage est mort, quelqu'un d'autre reprend : ce qu'il portait lui survit. */
export async function hautsFaitsDuDefunt(supabase: TypedClient, p: OuEtQui & { nom: string }): Promise<void> {
  try {
    const ctx = await contexteDe(supabase, p);
    if (ctx) await survivre(supabase, { ...p, ctx });
  } catch (e) {
    console.error("[V4-410] Objets du défunt sans suite", p.entityId, e);
  }
}

/** Sans facteur de puissance, une page est une personne ; un villageois sans arme n'est pas un exploit. */
const estUnExploit = (fp: string | undefined): boolean => fp === undefined || fp !== "0";

/**
 * Le combat fini : l'arme qui a abattu une créature nommée, ou unique (elle a des actions légendaires, ou mène une bande),
 * s'en souvient ; ce que portait cette créature lui survit. Rend les faits, et les sacs d'avant pour « Annuler ce tour ».
 */
export async function hautsFaitsDuCombat(
  supabase: TypedClient,
  p: OuEtQui & { lignes: readonly CombatParticipantRow[]; morts: ReadonlySet<string>; fatals: readonly CoupFatal[]; chefId?: string },
): Promise<{ faits: string[]; avant: { entity_id: string; inventory: InventoryBlockData }[] }> {
  const rien = { faits: [], avant: [] };
  const tombes = p.lignes.filter((l) => l.entity_id !== null && l.entity_id !== p.entityId && !l.is_ally && p.morts.has(l.id));
  if (tombes.length === 0) return rien;
  const ids = tombes.map((l) => l.entity_id!);
  const [pages, blocs, sac] = await Promise.all([listEntitiesByIds(supabase, ids), listBlocksByTypesForEntities(supabase, ids, ["statblock"]), loadInventory(supabase, p.entityId)]);
  const nommes = tombes.flatMap((l) => {
    const page = pages.find((e) => e.id === l.entity_id);
    const fiche = zStatblockBlockData.safeParse(blocs.find((b) => b.entity_id === l.entity_id)?.data).data;
    const unique = l.entity_id === p.chefId || (fiche?.legendary_actions.length ?? 0) > 0;
    // Le nom qu'on lui connaît, celui de la ligne de combat : jamais un nom que la page garde secret.
    if (!page || !(unique || (aUnNomPropre(l.label) && estUnExploit(fiche?.challenge_rating)))) return [];
    return [{ ligne: l, creature: fiche ? typeDeCreatureSrd(fiche.creature_type) : null }];
  });
  if (nommes.length === 0) return rien;
  const ctx = await contexteDe(supabase, p);
  if (!ctx) return rien;

  const avant: { entity_id: string; inventory: InventoryBlockData }[] = [];
  const armes = (sac?.data.items ?? []).filter((i) => i.made);
  let faits: string[] = [];
  if (sac && armes.length > 0) {
    const noms = Object.fromEntries(ctx.rulesetId ? await resolveRuleNames(supabase, ctx.rulesetId, "fr", [...new Set(armes.flatMap((i) => cleDe(i) ?? []))]) : []);
    const vecus = nommes.flatMap(({ ligne, creature }) => {
      const dit = p.fatals.find((f) => f.ligneId === ligne.id)?.arme;
      const arme = dit === undefined ? undefined : (armes.filter((i) => itemLabel(i, noms) === dit || itemLabel(ligneVueParLeJoueur(i, new Map()), noms) === dit).sort((a, b) => Number(b.equipped === true) - Number(a.equipped === true))[0]);
      return arme ? [{ itemId: arme.id, fait: { kind: "slew" as const, ref: ligne.label, creature } }] : [];
    });
    if (vecus.length > 0) {
      const ecrit = await ecrireLesFaits(supabase, { ...p, ctx, vecus, page: true });
      faits = ecrit.faits;
      if (ecrit.avant) avant.push({ entity_id: p.entityId, inventory: ecrit.avant });
    }
  }
  for (const { ligne } of nommes) {
    const garde = await survivre(supabase, { campaignId: p.campaignId, userId: p.userId, entityId: ligne.entity_id!, ctx, nom: ligne.label });
    if (garde) avant.push({ entity_id: ligne.entity_id!, inventory: garde });
  }
  return { faits, avant };
}
