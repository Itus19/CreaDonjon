import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { bourseDuCommanditaire } from "@/src/core/economie/recompense";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { demandeursDe } from "@/src/core/intrigues/contact";
import type { IntrigueState } from "@/src/core/intrigues/progress";
import { zWrongsBlockData } from "@/src/core/intrigues/wrongs";
import { vitIci } from "@/src/core/nature/betes";
import { ANIMALS } from "@/src/core/nature/catalogue";
import { especesPossibles } from "@/src/core/nature/recolte";
import { contreeDuSite, dateDeNature, niveauxDeLaContree, periodeDe, pressionDeLaContree } from "@/src/core/nature/reserve";
import { RESERVE_FAMILIES } from "@/src/core/nature/familles";
import { avecSesBetesPerdues } from "@/src/core/nature/terresPerdues";
import { nomDeLaPeau } from "@/src/core/nature/traque";
import type { SceneState } from "@/src/core/rules/scene";
import type { JeuDeRangs } from "@/src/core/rules/rangs";
import { encoreAffichees } from "@/src/core/rules/compagniesRivales";
import type { CompagniePerdue } from "@/src/core/rules/rivales";
import { SANS_FAIT, tableauDe, type Affiche, type FaitsDuTableau, type MaisonAuTableau } from "@/src/core/rules/tableauDeQuetes";
import type { QuestBlockData } from "@/src/core/schemas/blocks/quest";
import { zSettlementBlockData, type SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { nomDeLaMenace } from "@/src/core/threats/contact";
import type { ThreatState } from "@/src/core/threats/threats";
import { formeDeLaMaison, maisonPermise } from "@/src/core/worldgen/guilde";
import { indiceDuNiveau } from "@/src/core/worldgen/history/donjons/danger";
import { profondeurDe } from "@/src/core/worldgen/history/donjons/profondeur";
import { puissanceAuFond } from "@/src/core/worldgen/history/grandDonjon";
import { contenuDuLieu, lieuxDuResume, type Occupant } from "@/src/core/worldgen/history/pagesDesLieux";
import { natureDuPresent, terreDuPresent } from "@/src/core/worldgen/history/present";
import { EFFECTIF_MIN, pertesEnAttente, pille } from "@/src/core/worldgen/history/sim/territoires";
import { passagesDuJour } from "@/src/core/worldgen/passages";
import { sitesWithinKm } from "@/src/core/worldgen/reveal";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { SeededRng } from "@/src/core/dice/rng";
import { DENREE_DU_CONVOI_FR } from "@/src/i18n/tableauFr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listPartOfRelationsForWorld, listPlaceLinksForWorld, listRelationsOfTypesFromSources } from "@/src/server/repos/relations";
import { listRuntimeStatesForCampaign } from "@/src/server/repos/runtimeState";
import { BLOCS_DE_CONDITION, fichesDeCondition } from "@/src/server/services/conditionDesGens";
import { faireConnaitreLeLieu } from "@/src/server/services/lieuxAventure";
import { guildeDuMonde, maisonDeLaVille } from "@/src/server/services/droitsDeGuilde";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { marchesDe, type MarchesGardes } from "@/src/server/services/marche";
import { lireLaBourseDuDonneur } from "@/src/server/services/recompenseDue";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

export interface MaisonIci {
  maison: MaisonAuTableau;
  ville: SettlementBlockData;
  /** V4-355 — comment ce monde nomme les rangs. */
  rangs?: JeuDeRangs;
  /** V4-404 — `assembled` : une part de la prime est un objet assemblé. */
  butin?: "manual" | "assembled";
}

/** La page de la ville où l'on est ; `null` en route. */
export const pageDeLaVille = (scene: SceneState): string | null => (scene.voyage ? null : scene.life && scene.life.locationId === scene.locationId && scene.life.cityId ? scene.life.cityId : scene.locationId);

/**
 * V4-353 — la maison de la guilde de la ville où l'on est ; `null` : il n'y en
 * a pas, ou ce monde n'a pas de guilde. Coût : le bloc de la ville quand la
 * scène ne le porte pas, puis, s'il y a une maison, son nom et les réglages du
 * monde : un réglage baissé en cours de partie ferme les portes sans rien effacer.
 */
export async function laMaisonIci(supabase: TypedClient, scene: SceneState, worldId: string): Promise<MaisonIci | null> {
  const { cityId, ville } = await villeDIci(supabase, scene);
  const guilde = maisonDeLaVille(ville);
  if (!cityId || !ville || !guilde) return null;
  const [[page], monde] = await Promise.all([listEntitiesByIds(supabase, [cityId]), guildeDuMonde(supabase, worldId)]);
  if (!page || (monde.cran !== null && !maisonPermise(monde.cran))) return null;
  return { maison: enMaison(cityId, page.name, ville, guilde.force), ville, rangs: monde.rangs, butin: monde.butin };
}

async function villeDIci(supabase: TypedClient, scene: SceneState): Promise<{ cityId: string | null; ville: SettlementBlockData | null }> {
  const cityId = pageDeLaVille(scene);
  if (!cityId) return { cityId, ville: null };
  if (scene.life && scene.life.locationId === scene.locationId) return { cityId, ville: scene.life.settlement };
  return { cityId, ville: zSettlementBlockData.safeParse((await listBlocksByTypesForEntities(supabase, [cityId], ["settlement"]))[0]?.data).data ?? null };
}
const enMaison = (cityId: string, nom: string, ville: SettlementBlockData, force: number): MaisonAuTableau => ({ cityId, nom, forme: formeDeLaMaison(ville, force), force, population: ville.population, richesse: ville.wealth });

/** Un panneau que personne ne tient : `cache`, celui d'une guilde interdite, qui passe sous le manteau ; `louage`, là où l'on se loue à qui paie. */
export interface PanneauSansMaison extends MaisonIci {
  genre: "cache" | "louage";
}
/** La force d'un panneau que rien ne porte : il ne sait que ce qui se passe tout près. */
const FORCE_D_UN_PANNEAU = 1;

/**
 * V4-355 (§11.2, §11.3) — ce qui tient lieu de tableau là où la guilde n'a pas
 * de maison. `null` : rien de tel, les annonces ordinaires suffisent. Coût : le
 * bloc de la ville quand la scène ne le porte pas, les réglages du monde, le nom.
 */
export async function panneauSansMaison(supabase: TypedClient, scene: SceneState, worldId: string): Promise<PanneauSansMaison | null> {
  const [{ cityId, ville }, monde] = await Promise.all([villeDIci(supabase, scene), guildeDuMonde(supabase, worldId)]);
  if (!cityId || !ville) return null;
  const genre = monde.cran === "mercenary" ? "louage" : monde.cran !== null && maisonPermise(monde.cran) && ville.history_present?.society?.guild_hidden ? "cache" : null;
  const [page] = genre ? await listEntitiesByIds(supabase, [cityId]) : [];
  return genre && page ? { genre, maison: enMaison(cityId, page.name, ville, FORCE_D_UN_PANNEAU), ville, rangs: monde.rangs, butin: monde.butin } : null;
}

export interface QuiLitLeTableau {
  worldId: string;
  campaignId: string;
  callerId: string;
  playerEntityId: string;
  scene: SceneState;
  quetes: readonly { bloc: { id: string }; data: QuestBlockData; titre: string }[];
  affaires: { intrigues: readonly IntrigueState[]; menaces: readonly ThreatState[] };
}

const KM_PAR_JOUR = 30;
/** Au-delà, une salle elle-même n'en entend plus parler. */
const RAYON_KM = 600;
const JOURS_DE_LA_SEMAINE = 7;
/** Une affiche reste clouée deux semaines : ce que l'on tire au sort l'est pour ce temps-là. */
const AFFICHAGE = 14;
/** Un voyage plus long ne se paie pas pour un pli. */
const JOURS_POUR_UN_PLI = 7;
const PERSONNES_MAX = 40;

/**
 * V4-353 (`specs/societes.md` §11.6) — le tableau de cette maison, tiré des
 * faits du monde : ce module les lit, `tableauDe` décide. Une quête déjà
 * prise ou finie n'est plus affichée.
 *
 * Coût (docs/QUOTAS.md) : seulement quand on lit un tableau, dans une ville où
 * la guilde a une maison. La version de la carte (gardée en mémoire), les
 * liens de lieux et de famille, une page et un bloc par personne d'ici
 * (quarante au plus), les torts de la ville, le calendrier et la graine ; la
 * carte entière une fois, quand la page d'un lieu voisin doit naître.
 */
export async function lireLeTableau(supabase: TypedClient, p: QuiLitLeTableau, ici: MaisonIci): Promise<Affiche[]> {
  const { maison, ville } = ici;
  const [marches, gens, calendrier, graine] = await Promise.all([marchesDe(supabase, p.worldId), lesGensDIci(supabase, p, maison.cityId), getCalendar(supabase, p.worldId), readGameSeed(supabase, p.campaignId)]);
  const carte = situer(marches, ville.siteId ?? marches?.siteDeLaPage.get(maison.cityId) ?? null, maison.cityId);
  const jour = p.scene.time.day;
  const tirage = (quoi: string) => new SeededRng(deriveSeed(graine, "tableau", maison.cityId, quoi, Math.floor(jour / AFFICHAGE)));
  const [menaces, lieux, intrigues, liens, disparus, convois] = await Promise.all([
    lesMenaces(supabase, p, carte),
    lesLieux(supabase, p, carte),
    lesIntrigues(supabase, p, maison.cityId),
    lesLiens(supabase, p, gens, carte),
    lesDisparus(supabase, maison.cityId),
    lesConvois(supabase, ville, carte),
  ]);
  // Après le lieu voisin, pas en même temps : les deux peuvent écrire sur la carte.
  const donjons = await lesDonjons(supabase, p, carte);
  const plante = laPlante(p.scene, carte, calendrier, graine, tirage("plante"));
  const soigne = gens.ici.find((g) => g.metier === "pretre");
  const pour = soigne ?? gens.ici.find((g) => g.metier === "artisan");
  const present = ville.history_present;
  const faits: FaitsDuTableau = {
    ...SANS_FAIT,
    jour,
    menaces,
    lieux,
    donjons,
    intrigues,
    liens,
    disparus,
    convois,
    bandes: (present?.bands ?? []).flatMap((b) => {
      const { effectif, chefsTues } = pertesEnAttente(b.id, b.effectif, p.scene.faitsQuiPesent ?? []);
      return pille(b) && chefsTues === 0 && effectif >= EFFECTIF_MIN ? [{ ...b, effectif }] : [];
    }),
    bete: laBete(p.scene, carte, calendrier, graine, tirage("bete")),
    plante: plante && pour ? { ...plante, pour } : null,
    perdues: (p.scene.rivales?.perdues ?? []).flatMap((x) => {
      const portee = porteeDuLieu(x, carte, maison.cityId);
      return portee ? [{ ...portee, nom: x.nom, titre: x.titre, rang: x.rang, membre: x.membre, depuis: x.depuis }] : [];
    }),
    epidemie: plante && soigne && present?.epidemic?.end === null ? { plante, pour: soigne } : null,
    fetes: passagesDuJour(present?.passages, jour, p.scene.life?.annee).flatMap((x) => (x.genre === "foire" || x.genre === "pelerinage" ? [{ genre: x.genre, fin: (Math.floor(jour / JOURS_DE_LA_SEMAINE) + 1) * JOURS_DE_LA_SEMAINE }] : [])),
  };
  const prises = new Set(p.quetes.filter((q) => q.data.state !== "not_started").map((q) => q.titre));
  // V4-354 : ce qu'une autre compagnie a pris, ou fait, n'est plus cloué.
  return encoreAffichees(tableauDe(maison, faits), p.scene.rivales, jour).filter((a) => !prises.has(a.quete.title));
}

// ——— Où sont les choses, vues de la maison ———

interface Carte {
  cityId: string;
  siteId: string;
  marches: MarchesGardes;
  /** Les jours de route et le pays de chaque ville de la carte. */
  portee: (siteId: string) => { jours: number; memePays: boolean } | null;
  /** La page de chaque ville de la carte qui en a une. */
  page: ReadonlyMap<string, string>;
}

function situer(marches: MarchesGardes | null, siteId: string | null, cityId: string): Carte | null {
  const depart = marches?.world.sites.find((s) => s.id === siteId);
  if (!marches || !depart) return null;
  const km = new Map(sitesWithinKm(marches.world, depart.id, RAYON_KM).map((s) => [s.siteId, s.km]));
  const pays = new Map(marches.world.sites.map((s) => [s.id, s.stateId]));
  return {
    cityId,
    siteId: depart.id,
    marches,
    portee: (id) => {
      const d = id === depart.id ? 0 : km.get(id);
      return d === undefined ? null : { jours: Math.ceil(d / KM_PAR_JOUR), memePays: depart.stateId !== null && pays.get(id) === depart.stateId };
    },
    page: new Map([...marches.siteDeLaPage].map(([page, site]) => [site, page])),
  };
}

/** Une compagnie perdue se cherche depuis la maison qui l'avait envoyée, et depuis celles des environs. */
function porteeDuLieu(x: CompagniePerdue, carte: Carte | null, cityId: string) {
  const maison = x.compagnie.slice(0, x.compagnie.lastIndexOf(":"));
  return porteeDeLaPage(carte, cityId, x.ou) ?? porteeDeLaPage(carte, cityId, maison);
}

/** Les jours de route jusqu'à la ville d'une page. */
function porteeDeLaPage(carte: Carte | null, cityId: string, page: string) {
  if (page === cityId) return { jours: 0, memePays: true };
  const site = carte?.marches.siteDeLaPage.get(page);
  return site === undefined ? null : (carte?.portee(site) ?? null);
}

// ——— Les gens ———

interface GensDIci {
  ici: { id: string; nom: string; metier: string | null }[];
  /** Les lieux où vit une personne, du plus proche au plus vaste, d'après ses liens. */
  lieuxDe: (personne: string) => readonly string[];
}

async function lesGensDIci(supabase: TypedClient, p: QuiLitLeTableau, cityId: string): Promise<GensDIci> {
  const [parents, liens] = await Promise.all([listPartOfRelationsForWorld(supabase, p.worldId), listPlaceLinksForWorld(supabase, p.worldId)]);
  const dansLaVille = new Map<string, boolean>();
  const estIci = (lieu: string) => {
    if (!dansLaVille.has(lieu)) dansLaVille.set(lieu, placeChain(lieu, parents).includes(cityId));
    return dansLaVille.get(lieu)!;
  };
  const ids = [...new Set(liens.flatMap((l) => (l.source_entity_id !== p.playerEntityId && estIci(l.target_entity_id) ? [l.source_entity_id] : [])))].sort().slice(0, PERSONNES_MAX);
  const [pages, fiches, etats] = await Promise.all([listEntitiesByIds(supabase, ids), listBlocksByTypesForEntities(supabase, ids, BLOCS_DE_CONDITION), listRuntimeStatesForCampaign(supabase, { campaignId: p.campaignId, entityIds: ids })]);
  const morts = new Set(etats.flatMap((e) => ((zRuntimeState.safeParse(e.state).data?.death_saves.fail ?? 0) >= 3 ? [e.entity_id] : [])));
  const metiers = new Map(fichesDeCondition(ids.map((entityId) => ({ entityId, age: null })), fiches, new Map()).map((f) => [f.entityId, f.archetype ?? null]));
  return {
    // Dans l'ordre des pages, qui ne change pas d'une lecture à l'autre.
    ici: ids.flatMap((id) => {
      const page = pages.find((e) => e.id === id);
      if (!page || page.entity_kind !== "character" || morts.has(id)) return [];
      return [{ id, nom: page.name, metier: metiers.get(id) ?? null }];
    }),
    lieuxDe: (personne) => {
      const lieu = liens.find((l) => l.source_entity_id === personne)?.target_entity_id;
      return lieu === undefined ? [] : placeChain(lieu, parents);
    },
  };
}

const PARENTS = ["parent_of", "sibling_of", "married_to"];

/** La famille au loin des gens d'ici : un pli à porter, le premier que l'on peut mener en une semaine. */
async function lesLiens(supabase: TypedClient, p: QuiLitLeTableau, gens: GensDIci, carte: Carte | null): Promise<FaitsDuTableau["liens"]> {
  if (!carte || gens.ici.length === 0) return [];
  const siens = await listRelationsOfTypesFromSources(supabase, { worldId: p.worldId, relationTypes: PARENTS, sourceIds: gens.ici.map((g) => g.id) });
  const auLoin = siens.flatMap((r) => {
    const ville = r.target_entity_id === p.playerEntityId ? undefined : gens.lieuxDe(r.target_entity_id).map((id) => carte.marches.siteDeLaPage.get(id)).find((id) => id !== undefined);
    const portee = ville === undefined || ville === carte.siteId ? null : carte.portee(ville);
    return portee && portee.jours <= JOURS_POUR_UN_PLI ? [r] : [];
  });
  const premier = auLoin.sort((a, b) => (a.source_entity_id + a.target_entity_id < b.source_entity_id + b.target_entity_id ? -1 : 1))[0];
  if (!premier) return [];
  const [vers] = await listEntitiesByIds(supabase, [premier.target_entity_id]);
  const de = gens.ici.find((g) => g.id === premier.source_entity_id);
  return vers && de ? [{ de: { id: de.id, nom: de.nom }, vers: { id: vers.id, nom: vers.name } }] : [];
}

/** Celles et ceux qu'on a enlevés à cette ville, et qu'on cherche encore. */
async function lesDisparus(supabase: TypedClient, cityId: string): Promise<FaitsDuTableau["disparus"]> {
  const torts = zWrongsBlockData.safeParse((await listBlocksByTypesForEntities(supabase, [cityId], ["wrongs"]))[0]?.data).data;
  const ids = [...new Set((torts?.live ?? []).flatMap((t) => (t.kind === "abduction" && t.status === "live" && t.siteId === cityId ? [t.victimId] : [])))].filter(estUnePage);
  return ids.length === 0 ? [] : (await listEntitiesByIds(supabase, ids)).map((e) => ({ id: e.id, nom: e.name }));
}
const estUnePage = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

// ——— Les affaires ———

/** La quête née d'une affaire, si personne ne l'a prise ; `undefined` : elle est en cours ou finie, l'affaire ne s'affiche plus. */
function titreALaffiche(p: QuiLitLeTableau, questBlockId: string | undefined): { titre?: string } | undefined {
  if (!questBlockId) return {};
  const quete = p.quetes.find((q) => q.bloc.id === questBlockId);
  // Celle que quelqu'un confie en personne ne s'affiche pas aussi.
  return quete?.data.state === "not_started" && quete.data.giver === null ? { titre: quete.titre } : undefined;
}

async function lesMenaces(supabase: TypedClient, p: QuiLitLeTableau, carte: Carte | null): Promise<FaitsDuTableau["menaces"]> {
  const cityId = pageDeLaVille(p.scene) ?? "";
  const actives = p.affaires.menaces.flatMap((m) => {
    const portee = m.status === "active" ? porteeDeLaPage(carte, cityId, m.siteId) : null;
    const quete = titreALaffiche(p, m.questBlockId);
    return portee && quete ? [{ m, portee, quete }] : [];
  });
  if (actives.length === 0) return [];
  const noms = new Map((await listEntitiesByIds(supabase, [...new Set(actives.map((x) => x.m.siteId))])).map((e) => [e.id, e.name]));
  return actives.flatMap(({ m, portee, quete }) => {
    const ville = noms.get(m.siteId);
    if (!ville) return [];
    return [{ ...portee, ...quete, seed: m.seed, nom: nomDeLaMenace(m, ville), ville, etape: m.stage, empire: m.stageEndsWeek * JOURS_DE_LA_SEMAINE, prime: m.responses.some((r) => r.response === "bounty" || r.response === "temple") }];
  });
}

/** Qui sent qu'on trame quelque chose contre soi, une fois l'affaire engagée, et a de quoi payer. */
async function lesIntrigues(supabase: TypedClient, p: QuiLitLeTableau, cityId: string): Promise<FaitsDuTableau["intrigues"]> {
  const siennes = p.affaires.intrigues.flatMap((i) => {
    const quete = i.siteId === cityId && i.stage >= 1 && i.status === "active" ? titreALaffiche(p, i.questBlockId) : undefined;
    // Une affaire qui a déjà sa quête garde sa victime : on la retrouve comme si elle n'en avait pas.
    const victime = quete ? demandeursDe({ ...i, questBlockId: undefined }, "notable", p.playerEntityId).find(estUnePage) : undefined;
    return quete && victime ? [{ seed: i.seed, victime, quete }] : [];
  });
  if (siennes.length === 0) return [];
  const pages = new Map((await listEntitiesByIds(supabase, siennes.map((i) => i.victime))).map((e) => [e.id, e.name]));
  return (
    await Promise.all(
      siennes.map(async (i) => {
        const nom = pages.get(i.victime);
        const bourse = nom ? await lireLaBourseDuDonneur(supabase, { scene: p.scene, donneurId: i.victime }) : null;
        return nom ? [{ ...i.quete, seed: i.seed, victime: { id: i.victime, nom }, bourseCp: bourse?.bourseCp ?? bourseDuCommanditaire({ aisance: "comfortable", archetype: null, institution: null }) }] : [];
      })
    )
  ).flat();
}

// ——— Les routes et les lieux ———

/** Les accords de ravitaillement qui passent par ici : le convoi va jusqu'à la ville servie. */
async function lesConvois(supabase: TypedClient, ville: SettlementBlockData, carte: Carte | null): Promise<FaitsDuTableau["convois"]> {
  if (!carte) return [];
  const routes = (carte.marches.history?.present?.supplies ?? []).flatMap(([denree, , , route]) => {
    // La route va de la ville servie à la ville qui livre.
    const rang = route.indexOf(carte.siteId);
    const portee = rang > 0 ? carte.portee(route[0]!) : null;
    const page = carte.page.get(route[0]!);
    const suivante = carte.marches.world.sites.find((s) => s.id === route[rang - 1])?.name;
    return portee && page ? [{ ...portee, denree, page, bande: (ville.history_present?.bands ?? []).some((b) => pille(b) && suivante !== undefined && b.vers.includes(suivante)) }] : [];
  });
  if (routes.length === 0) return [];
  const noms = new Map((await listEntitiesByIds(supabase, [...new Set(routes.map((r) => r.page))])).map((e) => [e.id, e.name]));
  return routes.flatMap(({ page, ...r }) => (noms.has(page) ? [{ ...r, vers: { id: page, nom: noms.get(page)! }, nomDeLaDenree: DENREE_DU_CONVOI_FR[r.denree] }] : []));
}

/** Ce qu'on affronte dans un lieu, à son occupant (`pagesDesLieux.ts`). */
const FP_DE_L_OCCUPANT: Readonly<Record<Occupant, number>> = { personne: 0, brigands: 2, morts: 2, adeptes: 2, vases: 2, monstres: 4, gardiens: 4 };

/** Le lieu d'aventure le plus proche où personne d'ici n'est allé voir ; sa page naît s'il n'en a pas. */
async function lesLieux(supabase: TypedClient, p: QuiLitLeTableau, carte: Carte | null): Promise<FaitsDuTableau["lieux"]> {
  const resume = carte?.marches.history;
  if (!carte || !resume) return [];
  // V4-360 : un grand donjon a son affiche à lui.
  const proche = lieuxDuResume(resume).filter((l) => !puissanceAuFond(l, resume))
    .flatMap((lieu) => {
      const ancre = carte.portee(lieu.anchorSiteId);
      return ancre ? [{ lieu, memePays: ancre.memePays, jours: Math.max(1, ancre.jours + Math.ceil(lieu.km / KM_PAR_JOUR)) }] : [];
    })
    .sort((a, b) => a.jours - b.jours || (a.lieu.id < b.lieu.id ? -1 : 1))[0];
  if (!proche) return [];
  const map = await lireLaCarte(supabase, p.worldId);
  const page = map ? await faireConnaitreLeLieu(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, carte: map, lieu: proche.lieu }) : null;
  if (!page) return [];
  return [{ id: page, nom: proche.lieu.name, jours: proche.jours, memePays: proche.memePays, fp: FP_DE_L_OCCUPANT[contenuDuLieu(proche.lieu, carte.marches.world, resume).occupant] }];
}

/** V4-360 — les grands donjons des environs : la ville paie pour qu'on descende, un niveau plus bas que le personnage n'est allé, jusqu'à celle qui les creuse. Rien à lire dans un monde qui n'en a pas. */
async function lesDonjons(supabase: TypedClient, p: QuiLitLeTableau, carte: Carte | null): Promise<FaitsDuTableau["donjons"]> {
  const resume = carte?.marches.history;
  if (!carte || !resume) return [];
  const grands = lieuxDuResume(resume).flatMap((lieu) => {
    const ancre = puissanceAuFond(lieu, resume) && carte.portee(lieu.anchorSiteId);
    if (!ancre) return [];
    const profondeur = profondeurDe(lieu, carte.marches.world, resume);
    const niveau = 1 + Math.max(0, ...Object.keys(p.scene.donjons?.[lieu.id] ?? {}).map(Number));
    return niveau > profondeur ? [] : [{ lieu, niveau, rang: indiceDuNiveau(lieu, niveau, profondeur), memePays: ancre.memePays, jours: Math.max(1, ancre.jours + Math.ceil(lieu.km / KM_PAR_JOUR)) }];
  });
  if (grands.length === 0) return [];
  const map = await lireLaCarte(supabase, p.worldId);
  if (!map) return [];
  const out: FaitsDuTableau["donjons"][number][] = [];
  // L'un après l'autre : faire connaître un lieu écrit sur la carte.
  for (const { lieu, ...g } of grands) {
    const page = await faireConnaitreLeLieu(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, carte: map, lieu });
    if (page) out.push({ ...g, id: page, lieuId: lieu.id, nom: lieu.name });
  }
  return out;
}

// ——— La nature ———

function contreeDIci(scene: SceneState, carte: Carte, calendrier: CalendarConfig, graine: number) {
  const { world, history } = carte.marches;
  const site = world.sites.find((s) => s.id === carte.siteId)!;
  const contree = avecSesBetesPerdues(contreeDuSite(site, { graineDePartie: graine, histoire: natureDuPresent(history, site.id), terre: terreDuPresent(history, site.id) }), world);
  return { contree, date: dateDeNature(scene.time.day, calendrier, contree.climat.latitude) };
}

/** Les PX d'une fiche au facteur de puissance de sa tranche (SRD) : il ne sert qu'à lire un rang. */
const FP_DES_PX = [[100, 0.5], [450, 2], [1_800, 5]] as const;

/** Une bête d'ici, quand les prédateurs ne manquent pas : la peau, qui se vend ou non, prouve qu'on l'a eue. */
function laBete(scene: SceneState, carte: Carte | null, calendrier: CalendarConfig, graine: number, rng: SeededRng): FaitsDuTableau["bete"] {
  if (!carte) return null;
  const { contree, date } = contreeDIci(scene, carte, calendrier, graine);
  const niveau = niveauxDeLaContree(contree, date, pressionDeLaContree(scene.prelevements ?? [], contree.id, date)).predators;
  if (niveau === "rien" || niveau === "rare") return null;
  const parmi = ANIMALS.filter((a) => a.role === "predator" && a.hide !== undefined && a.xp !== undefined && (a.srd ?? a.modelSrd) !== undefined && vitIci(a, contree));
  if (parmi.length === 0) return null;
  const bete = parmi[rng.nextInt(parmi.length)]!;
  return { cle: bete.key, nom: bete.name, peau: nomDeLaPeau(bete), fp: FP_DES_PX.find(([px]) => bete.xp! <= px)?.[1] ?? 9 };
}

const SOIGNE_OU_TEINT = new Set(["medicinal", "dye"]);

/** Une plante du pays, peu commune, dont on a besoin pour soigner ou pour teindre. */
function laPlante(scene: SceneState, carte: Carte | null, calendrier: CalendarConfig, graine: number, rng: SeededRng): { cle: string; nom: string; rare: boolean } | null {
  if (!carte) return null;
  const { contree, date } = contreeDIci(scene, carte, calendrier, graine);
  const periode = periodeDe(contree.climat, date.phase);
  const parmi = RESERVE_FAMILIES.flatMap((f) => especesPossibles(contree, periode, f)).filter((e) => e.kind === "plant" && e.rarity !== "common" && e.uses.some((u) => SOIGNE_OU_TEINT.has(u)));
  if (parmi.length === 0) return null;
  const plante = parmi[rng.nextInt(parmi.length)]!;
  return { cle: plante.key, nom: plante.name, rare: plante.rarity === "rare" };
}
