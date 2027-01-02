import "server-only";
import { terreDuSite } from "@/src/core/nature/terreDuSite";
import { livreDuTresor } from "@/src/core/rules/livresQuiEnseignent";
import { POIDS_D_UN_LIVRE } from "@/src/core/rules/manuel";
import { langueDuLieu } from "@/src/core/worldgen/history/livresAnciens";
import { ENTRAINEMENT_FR, nomDuManuel } from "@/src/i18n/entrainementFr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { enRoute } from "@/src/core/rules/compagnie";
import { apresUnCombat, garderLEcart, niveauIci, noterLaRencontre, noterLaSalle, noterLEntree, rencontresDe, sallesVisitees, ecartsDe, type Ecart, type NiveauCourant } from "@/src/core/rules/donjonsEtat";
import type { LangueEcrite } from "@/src/core/rules/etudesEtat";
import { conditionsShift, readThing } from "@/src/core/rules/fineDc";
import { gestesDeLaPhrase } from "@/src/core/rules/gestesDEnigme";
import { apresLaRecherche, ddDeLaRecherche, essayer, etatInitial, peutChercher, type CompetenceDEnigme, type IndicesObtenus } from "@/src/core/rules/mecanismes";
import { palierDuPiege } from "@/src/core/rules/pieges";
import { piegeSrd } from "@/src/core/rules/piegesSrd";
import { RANGS } from "@/src/core/rules/rangs";
import { changerDePiece, pieceCourante, ramenerIci } from "@/src/core/rules/scenePresence";
import { faitDUnePuissance } from "@/src/core/rules/faitsDuTour";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import { zDcDetail } from "@/src/core/schemas/runtimeState";
import { etatDuResume, type HistorySummary } from "@/src/core/schemas/blocks/historySummary";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { zRoomsBlockData, type Room } from "@/src/core/schemas/blocks/rooms";
import type { TextBlockData } from "@/src/core/schemas/blocks/text";
import type { TrapsBlockData } from "@/src/core/schemas/blocks/traps";
import type { EncounterBudgetRow } from "@/src/core/rules/encounter";
import type { GenreDePuissance } from "@/src/core/worldgen/puissances";
import { basesDuGroupe, creaturesDuGroupe, pense } from "@/src/core/worldgen/history/donjons/danger";
import { estLaPorte, SORTS_DE_PASSAGE } from "@/src/core/worldgen/history/donjons/enigmes";
import { caches, chemin, descentesConnues, entreeAPortee, estUnPas, lireLePas, portesFermees } from "@/src/core/worldgen/history/donjons/marche";
import { avecLaMainDuMj } from "@/src/core/worldgen/history/donjons/mainDuMj";
import type { Lien } from "@/src/core/worldgen/history/donjons/niveau";
import { profondeurDe } from "@/src/core/worldgen/history/donjons/profondeur";
import { alentourDe, passagesDesCompagnies } from "@/src/core/worldgen/history/donjons/retour";
import { faitsDeLaVille, provenanceDe, provenanceDeLaVille } from "@/src/core/butin/provenance";
import { nomDeGemme } from "@/src/core/butin/gemmes";
import { assemblerLeTresor } from "@/src/core/butin/sources";
import { estEnchante } from "@/src/core/butin/tirage";
import { ligneVueParLeJoueur } from "@/src/core/rules/identification";
import { composerLeTresor, type Tresor } from "@/src/core/worldgen/history/donjons/tresors";
import { groupeDeLaPuissance, niveauVivant, puissanceVaincue, type GroupeEnVie, type NiveauVivant } from "@/src/core/worldgen/history/donjons/vie";
import { puissanceAuFond } from "@/src/core/worldgen/history/grandDonjon";
import type { LieuDAventure } from "@/src/core/worldgen/history/lieuxAventure";
import { cumuler, faitsEnAttente, type FaitQuiPese } from "@/src/core/worldgen/history/sim/faits";
import { ETIQUETTE_DU_LIEU, blocDeLaVue, blocDesRestes, blocDuPiege, contenuDuLieu, lieuxDuResume, prendDansLeLieu, prendTout, restesDuGenre, type Occupant } from "@/src/core/worldgen/history/pagesDesLieux";
import { ALERTE_FR, BESOIN_FR, EN_JEU_FR, FOND_FR, nomDuNiveau, piecesDuNiveau, TRESOR_FR } from "@/src/i18n/donjonsFr";
import { clesDeLEnigme, faitEnMots, indicesDuJet, vueDeLEnigme, type VueDEnigme } from "@/src/i18n/enigmesFr";
import { MARCHE_FR } from "@/src/i18n/fr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { insertImportedBlocks, insertImportedRelations } from "@/src/server/repos/worldExport";
import { getWorldById } from "@/src/server/repos/worlds";
import { updateBlockContent } from "@/src/server/services/blocks";
import { getCampaign } from "@/src/server/services/campaigns";
import { retenirSurLaCarte } from "@/src/server/services/carteDuMonde";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { totalDuTest } from "@/src/server/services/checkClues";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { faireSurgirLaRencontre, ouvrirLeCombat } from "@/src/server/services/embuscade";
import type { Naissance } from "@/src/server/services/naissanceDesCreatures";
import { litIci } from "@/src/server/services/etudes";
import { getEncounterBudgetTableForRuleset } from "@/src/server/services/encounters";
import { createImportedEntities } from "@/src/server/services/entities";
import { nameInventoryItems } from "@/src/server/services/facetDiscoveries";
import { applyTrade } from "@/src/server/services/inventoryActions";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { bloc, entrerDansLeLieu, estUnLieu, pageConnue, RIEN } from "@/src/server/services/lieuxAventure";
import { fichesDeLaPartie, lireLesMenaces } from "@/src/server/services/menaces";
import { moveSceneAfterNarration, quiSuitLePersonnage } from "@/src/server/services/narrationScene";
import { preuveDuLieu } from "@/src/server/services/pagesDesRecits";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { frapperAvecLePiege } from "@/src/server/services/pieges";
import { listRuleEntryBlocksByKeys } from "@/src/server/services/rules";
import { getCalendar } from "@/src/server/services/worlds";
import { niveauDe } from "@/src/server/services/niveauDePersonnage";

type TypedClient = SupabaseClient<Database>;
type Carte = NonNullable<Awaited<ReturnType<typeof lireLaCarte>>>;

/**
 * V4-359 (`specs/histoire-du-monde.md` §32.8, ADR 0210) — un lieu profond en
 * jeu. Un niveau est un Lieu, ses salles sont ses Pièces : le premier est la
 * page du lieu d'aventure, chacun des suivants naît la première fois qu'on y
 * descend. Le niveau se retire à la même graine à chaque lecture ; la scène
 * garde seulement ce qu'on y a changé (`scene.donjons`), et « Annuler ce
 * tour » le remet donc entier.
 *
 * Règle absolue 5 : la page d'un niveau n'a que les salles où l'on est entré.
 * Ce qu'un niveau cache (occupants, pièges, passages, réponse d'une énigme) ne
 * sort jamais de ce fichier autrement qu'en phrase, une fois trouvé.
 *
 * Coût (docs/QUOTAS.md) : dans un lieu d'un seul niveau, et partout ailleurs,
 * rien de plus qu'avant. Dans un niveau, seule une phrase qui le touche (un
 * pas, une prise, un jet, un sort, un accord) relit la carte, les menaces et
 * les fiches de créatures ; un pas écrit la scène et, dans une salle neuve, le
 * bloc « Pièces ». La première descente crée une page, ses blocs et son lien.
 */
export interface QuiDescend {
  worldId: string;
  campaignId: string;
  callerId: string;
  pcEntityId: string;
  locale: Locale;
  pcLevel: number;
  perceptionPassive: number;
  saitLire: (l: LangueEcrite) => boolean;
  sessionId?: string;
}

export interface TourDeDonjon {
  faits: string[];
  /** La scène a changé de salle ou de niveau. */
  bouge: boolean;
  /** Un combat s'est ouvert. */
  combat: boolean;
}

export interface Ouvert {
  carte: Carte;
  resume: HistorySummary;
  lieu: LieuDAventure;
  ici: NiveauCourant;
  vivant: NiveauVivant;
  salles: Room[];
  fiches: Awaited<ReturnType<typeof fichesDeLaPartie>>;
  table: readonly EncounterBudgetRow[] | null;
}

/** Ce qu'un lieu d'aventure doit savoir de qui y entre. */
export const quiDescend = (params: { campaignId: string; callerId: string; entityId: string; locale: Locale }, ctx: CharacterActionContext, scene: SceneState): QuiDescend => ({
  worldId: ctx.worldId,
  campaignId: params.campaignId,
  callerId: params.callerId,
  pcEntityId: params.entityId,
  locale: params.locale,
  pcLevel: niveauDe(ctx),
  perceptionPassive: ctx.sheet.passives.perception.value,
  saitLire: litIci(scene, params.entityId, ctx),
});

const pageDuNiveau = (carte: Carte, lieu: LieuDAventure, rang: number): string | null =>
  rang === 1 ? pageConnue(carte.map, lieu) : (carte.map.placePages?.find((x) => x.placeId === `${lieu.id}#${rang}`)?.entity.id ?? null);

const nomDEtat = (resume: HistorySummary) => (id: string): string | null => {
  const e = resume.states.find((x) => x[0] === id);
  return e ? etatDuResume(e).name : null;
};

/** Le personnage d'abord, au niveau qu'il avait à sa première entrée, puis sa compagnie. */
function niveauxDuGroupe(scene: SceneState, p: Pick<QuiDescend, "pcEntityId" | "pcLevel">, ici: Pick<NiveauCourant, "lieuId" | "rang">): number[] {
  return [scene.donjons?.[ici.lieuId]?.[ici.rang]?.level ?? p.pcLevel, ...enRoute(scene.compagnies?.[p.pcEntityId]).map((m) => Math.max(1, RANGS[m.rang]!.niveau))];
}

const graineDuGroupe = (o: { carte: Carte; lieu: LieuDAventure }, g: Pick<GroupeEnVie, "id">): number => deriveSeed(o.carte.map.world.seed, "donjon:creatures", o.lieu.id, g.id);

/** Le niveau tel qu'il est ce jour-là. Deux passes : la première dit le danger, d'où viennent les créatures ; la seconde sait alors qui pense. */
export async function ouvrirLeNiveau(supabase: TypedClient, p: QuiDescend, scene: SceneState, ici: NiveauCourant, carteLue?: Carte): Promise<Ouvert | null> {
  const [carte, menaces, fiches, campagne] = await Promise.all([carteLue ?? lireLaCarte(supabase, p.worldId), lireLesMenaces(supabase, p.worldId), fichesDeLaPartie(supabase, p.campaignId), getCampaign(supabase, p.campaignId)]);
  const resume = carte?.map.history;
  const tire = lieuxDuResume(resume).find((l) => l.id === ici.lieuId);
  if (!carte || !resume || !tire) return null;
  const page = pageConnue(carte.map, tire);
  const lieu = page ? avecLaMainDuMj(tire, await listBlocksByTypesForEntities(supabase, [page], ["dungeon"])) : tire;
  const table = campagne ? ((await getEncounterBudgetTableForRuleset(supabase, campagne.rulesetId))?.rows ?? null) : null;
  const commun = {
    lieu, rang: ici.rang, world: carte.map.world, resume,
    ecarts: ecartsDe(scene.donjons, ici.lieuId, ici.rang),
    jour: scene.time.day,
    niveaux: niveauxDuGroupe(scene, p, ici),
    alentour: alentourDe(lieu, resume, menaces.filter((m) => m.state.status === "active").map((m) => m.state.kind)),
    passages: page ? passagesDesCompagnies(scene.rivales, page) : [],
    vaincue: puissanceVaincue(lieu, { world: carte.map.world, resume }, (rang) => ecartsDe(scene.donjons, lieu.id, rang)),
  };
  const premier = niveauVivant(commun);
  if (!premier) return null;
  const pensent = (o: Occupant): boolean => pense(o, creaturesDuGroupe({ occupant: o, danger: premier.danger, fiches, table, graine: deriveSeed(carte.map.world.seed, "donjon:pensent", lieu.id, ici.rang) }).map((c) => c.fiche));
  const vivant = niveauVivant({ ...commun, pensent })!;
  return { carte, resume, lieu, ici, vivant, salles: piecesDuNiveau(vivant.niveau, vivant), fiches, table };
}

async function changer(supabase: TypedClient, p: Pick<QuiDescend, "campaignId" | "callerId">, faire: (s: SceneState) => SceneState): Promise<SceneState> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) throw new Error("La partie n'a plus de scène.");
  const suite = faire(scene);
  await putSceneState(supabase, { campaignId: p.campaignId, state: suite, updatedBy: p.callerId });
  return suite;
}

/** La porte d'ici ne tient plus : ni elle ni son mécanisme n'attendent rien. */
const sansPorte = (s: SceneState): SceneState => {
  if (!s.niveau) return s;
  const { puzzle: _mecanisme, door: _porte, ...niveau } = s.niveau;
  void [_mecanisme, _porte];
  return { ...s, niveau };
};
const garder = (s: SceneState, ici: NiveauCourant, ecarts: readonly Ecart[]): SceneState => ({ ...s, donjons: ecarts.reduce((d, e) => garderLEcart(d, ici.lieuId, ici.rang, e) ?? d, s.donjons) });

/** Le rang de la salle où l'on se tient ; `null` : devant l'entrée du lieu. */
export const salleIci = (o: Pick<Ouvert, "salles">, scene: SceneState): number | null => {
  const k = o.salles.findIndex((r) => r.name === pieceCourante(scene));
  return k < 0 ? null : k;
};

const texte = (id: string, lignes: readonly string[]): TextBlockData => ({
  __v: 1,
  dropCap: false,
  segments: lignes.map((v, k) => ({ id: `${id}-${k + 1}`, blockType: "paragraph", visibility: { level: "public", scopeId: null }, align: "left", content: [{ t: "text", v }] })),
});

// ——— Entrer dans le lieu ———

/**
 * Le personnage change de lieu : dans un lieu d'aventure profond, son premier
 * niveau s'ouvre ; dans tout autre, `entrerDansLeLieu` fait ce qu'il a
 * toujours fait.
 */
export async function arriverDansUnLieu(supabase: TypedClient, p: QuiDescend & { locationId: string }): Promise<Awaited<ReturnType<typeof entrerDansLeLieu>>> {
  const blocs = await listBlocksByTypesForEntities(supabase, [p.locationId], ["infobox", "rooms", "dungeon"]);
  if (!estUnLieu(blocs) || !(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return RIEN;
  const carte = await lireLaCarte(supabase, p.worldId);
  const resume = carte?.map.history;
  const tire = carte && lieuxDuResume(resume).find((l) => pageConnue(carte.map, l) === p.locationId);
  const lieu = tire && avecLaMainDuMj(tire, blocs);
  if (!carte || !resume || !lieu || profondeurDe(lieu, carte.map.world, resume) === 1) return entrerDansLeLieu(supabase, p);

  const faits: string[] = [];
  const pieces = blocs.filter((b) => b.block_type === "rooms");
  if (pieces.length === 0) {
    // Les objets d'histoire attendent au fond ; ce que le lieu garde d'ordinaire est à son entrée, comme avant.
    const contenu = { ...contenuDuLieu(lieu, carte.map.world, resume), artefacts: [] };
    const piege = blocDuPiege(contenu, p.pcLevel);
    const commun = { entityId: p.locationId, userId: p.callerId };
    await insertImportedBlocks(supabase, [
      bloc({ ...commun, type: "text", label: "Ce qu'on y voit", data: blocDeLaVue(lieu, contenu), ordre: 1, visibilite: "public" }),
      bloc({ ...commun, type: "inventory", label: "Ce qui y est caché", data: blocDesRestes(contenu, new Map()), ordre: 7, visibilite: "gm" }),
      ...(piege ? [bloc({ ...commun, type: "traps", label: "Pièges", data: piege, ordre: 8, visibilite: "gm" })] : []),
    ]);
    faits.push(...(await preuveDuLieu(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, carte, lieu })));
  }
  const ici: NiveauCourant = { locationId: p.locationId, lieuId: lieu.id, rang: 1 };
  const entree = await arriverAuNiveau(supabase, p, ici, carte, null);
  return { faits: [...faits, ...entree.faits], creatures: entree.combat ? ["donjon"] : [], noms: [], combat: entree.combat };
}

/** Les pièces déjà écrites sur la page : celles du niveau, ou d'autres, que le MJ a mises à sa main. */
function piecesEcrites(blocs: readonly { data: unknown }[]): Room[] {
  return blocs.flatMap((b) => {
    const lu = zRoomsBlockData.safeParse(b.data);
    if (!lu.success) console.warn("Bloc « Pièces » illisible dans un niveau, ignoré");
    return lu.success ? lu.data.rooms : [];
  });
}

/** La scène est sur la page du niveau : le jour s'y note, puis on entre dans la salle `vers` (l'entrée, sauf en remontant). */
async function arriverAuNiveau(supabase: TypedClient, p: QuiDescend, ici: NiveauCourant, carte: Carte, vers: string | null): Promise<TourDeDonjon> {
  const blocs = await listBlocksByTypesForEntities(supabase, [ici.locationId], ["rooms"]);
  const avant = await getSceneState(supabase, p.campaignId);
  if (!avant) return { faits: [], bouge: false, combat: false };
  const neuf = await ouvrirLeNiveau(supabase, p, avant, ici, carte);
  if (!neuf) return { faits: [], bouge: false, combat: false };
  const ecrites = piecesEcrites(blocs);
  const duNiveau = new Set(neuf.salles.map((s) => s.id));
  const duMj = ecrites.some((r) => !duNiveau.has(r.id));
  const courant: NiveauCourant = duMj ? { ...ici, written: true } : ici;
  // Une partie commencée avant que le lieu devienne profond : tout son premier niveau est connu, et ce qui le tenait n'y est plus.
  const dAvant = !duMj && ecrites.length > 0 && !avant.donjons?.[ici.lieuId]?.[ici.rang];
  const scene = await changer(supabase, p, (s) => {
    let suite: SceneState = { ...s, niveau: courant, donjons: noterLEntree(s.donjons, ici.lieuId, ici.rang, s.time.day, p.pcLevel) };
    if (dAvant) {
      suite = { ...suite, donjons: ecrites.reduce((d, r) => noterLaSalle(d, ici.lieuId, ici.rang, r.id), suite.donjons) };
      suite = garder(suite, ici, neuf.vivant.groupes.map((g): Ecart => ({ kind: "occupant", room: g.salle, how: "left", day: s.time.day })));
    }
    return suite;
  });
  if (duMj) return { faits: [], bouge: true, combat: false };
  const o = (await ouvrirLeNiveau(supabase, p, scene, courant, carte))!;
  const k = vers === null ? 0 : Math.max(0, o.vivant.niveau.salles.findIndex((s) => s.id === vers));
  const r = await entrerDansLaSalle(supabase, p, o, k);
  return { faits: [EN_JEU_FR.arrivee(ici.rang, o.salles[k]!.name), ...(o.vivant.alerte && k === 0 ? [ALERTE_FR[o.vivant.alerte]] : []), ...r.faits], bouge: true, combat: r.combat };
}

// ——— Les pages ———

/** La page d'un niveau plus bas, née la première fois : reliée à celle du dessus, avec ses pièges, et sans aucune salle tant qu'on n'y est pas entré. */
async function pageDuNiveauSuivant(supabase: TypedClient, p: QuiDescend, o: Ouvert, rang: number): Promise<string | null> {
  const connue = pageDuNiveau(o.carte, o.lieu, rang);
  if (connue) return connue;
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return null;
  const scene = await getSceneState(supabase, p.campaignId);
  const bas = scene && (await ouvrirLeNiveau(supabase, p, scene, { locationId: "", lieuId: o.lieu.id, rang }, o.carte));
  if (!bas) return null;
  const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.callerId, items: [{ entityKind: "location", name: `${o.lieu.name}, ${nomDuNiveau(rang).toLowerCase()}`, aliases: [] }], freshWorld: false });
  if (!cree) return null;
  const pieges = piegesDuNiveau(bas, p.pcLevel);
  const commun = { entityId: cree.id, userId: p.callerId };
  await insertImportedBlocks(supabase, [
    bloc({ ...commun, type: "infobox", label: ETIQUETTE_DU_LIEU, data: { __v: 1, entries: [{ label: ETIQUETTE_DU_LIEU, value: nomDuNiveau(rang) }] }, ordre: 0, visibilite: "gm" }),
    ...(pieges.traps.length > 0 ? [bloc({ ...commun, type: "traps", label: "Pièges", data: pieges, ordre: 8, visibilite: "gm" })] : []),
  ]);
  await insertImportedRelations(supabase, [{ worldId: p.worldId, sourceEntityId: cree.id, targetEntityId: o.ici.locationId, relationType: "part_of", visibilityLevel: "public", createdBy: p.callerId }]);
  const placeId = `${o.lieu.id}#${rang}`;
  const retenue = await retenirSurLaCarte(supabase, {
    carte: o.carte,
    userId: p.callerId,
    deja: (map) => map.placePages?.some((x) => x.placeId === placeId) ?? false,
    changer: (map) => ({ ...map, placePages: [...(map.placePages ?? []), { placeId, entity: { kind: "entity" as const, id: cree.id } }] }),
  });
  if (!retenue) console.error("La carte n'a pas retenu la page d'un niveau", p.worldId, placeId);
  return cree.id;
}

/** Les pièges du niveau, chacun dans sa salle, au palier du personnage. */
function piegesDuNiveau(o: Ouvert, niveau: number): TrapsBlockData {
  return {
    __v: 1,
    traps: o.vivant.niveau.salles.flatMap((s, k) => {
      const fiche = s.piege ? piegeSrd(s.piege) : null;
      const palier = fiche && palierDuPiege(fiche, niveau);
      return palier ? [{ id: `n${o.ici.rang}-p${k}`, cle: s.piege!, palier: palier.niveaux[0], piece: o.salles[k]!.name, objet: null, etat: "arme" as const, declenchements: 0 }] : [];
    }),
  };
}

/** Le bloc « Pièces » de la page dit les salles où l'on est entré, dans l'ordre du niveau ; ce que le MJ en a réécrit reste. */
async function ecrireLesSalles(supabase: TypedClient, p: QuiDescend, o: Ouvert, visitees: ReadonlySet<string>): Promise<void> {
  const [ancien] = await listBlocksByTypesForEntities(supabase, [o.ici.locationId], ["rooms"]);
  const lu = ancien ? zRoomsBlockData.safeParse(ancien.data) : null;
  const deja = new Map((lu?.success ? lu.data.rooms : []).map((r) => [r.id, r]));
  const rooms = o.salles.filter((r) => visitees.has(r.id)).map((r) => deja.get(r.id) ?? r);
  if (rooms.length === deja.size && rooms.every((r) => deja.has(r.id))) return;
  if (!ancien) {
    await insertImportedBlocks(supabase, [bloc({ entityId: o.ici.locationId, userId: p.callerId, type: "rooms", label: "Pièces", data: { __v: 1, main_exposure: o.ici.rang === 1 ? "outdoor" : "indoor", rooms }, ordre: 2, visibilite: "public" })]);
    return;
  }
  const ecrit = await updateBlockContent(supabase, {
    id: ancien.id, expectedVersion: ancien.version, display: ancien.display, data: { ...(lu?.success ? lu.data : { __v: 1 as const }), rooms },
    visibilityLevel: ancien.visibility_level, visibilityScopeId: ancien.visibility_scope_id, changedBy: p.callerId,
  });
  if (!ecrit.ok) console.error("Salles d'un niveau non écrites sur sa page", o.ici.locationId, ecrit);
}

/** Ce qu'on sait de la porte : la gravure lisible, les indices gagnés, puis le fait lui-même une fois qu'elle est ouverte. Une page du wiki, pas un cahier à part. */
async function ecrireLaPorte(supabase: TypedClient, p: QuiDescend, o: Ouvert, lignes: readonly string[]): Promise<void> {
  if (lignes.length === 0) return;
  const blocs = await listBlocksByTypesForEntities(supabase, [o.ici.locationId], ["text"]);
  const ancien = blocs.find((b) => JSON.stringify(b.data).includes(`"porte-n${o.ici.rang}-1"`));
  const data = texte(`porte-n${o.ici.rang}`, lignes);
  if (!ancien) {
    await insertImportedBlocks(supabase, [bloc({ entityId: o.ici.locationId, userId: p.callerId, type: "text", label: EN_JEU_FR.page, data, ordre: 4, visibilite: "public" })]);
    return;
  }
  const ecrit = await updateBlockContent(supabase, { id: ancien.id, expectedVersion: ancien.version, display: ancien.display, data, visibilityLevel: ancien.visibility_level, visibilityScopeId: ancien.visibility_scope_id, changedBy: p.callerId });
  if (!ecrit.ok) console.error("Énigme non écrite sur la page de son niveau", o.ici.locationId, ecrit);
}

// ——— Une salle ———

const siens = (i: InventoryItem): string => ("label" in i ? i.label : "");

/** Ce que voit de l'énigme qui se tient devant ; `null` : il n'y en a pas ici. */
export function vueDIci(p: Pick<QuiDescend, "saitLire">, o: Ouvert, scene: SceneState, items: readonly InventoryItem[]): VueDEnigme | null {
  const { enigme } = o.vivant;
  if (!enigme) return null;
  const ecarts = ecartsDe(scene.donjons, o.ici.lieuId, o.ici.rang);
  const etat = ecarts.find((e) => e.kind === "mechanism" && e.room === enigme.salle);
  const sac = new Set(items.map(siens));
  const nom = nomDEtat(o.resume);
  return vueDeLEnigme({
    enigme,
    etat: etat?.kind === "mechanism" ? etat.state : null,
    trouves: indicesTrouves(ecarts, enigme.salle)?.found ?? [],
    saitLire: p.saitLire,
    nomDEtat: nom,
    rencontres: new Set(Object.keys(rencontresDe(scene.donjons, o.ici.lieuId, o.ici.rang))),
    cles: new Set(clesDeLEnigme(enigme, nom).filter((c) => sac.has(c.nom)).map((c) => c.cle)),
  });
}
const indicesTrouves = (ecarts: readonly Ecart[], salle: string): IndicesObtenus | undefined => ecarts.find((e): e is IndicesObtenus => e.kind === "clue" && e.room === salle);

const lignesDeLaPorte = (v: VueDEnigme): string[] => [
  ...(v.enonce.lue ? [`On a gravé : « ${v.enonce.dit} »`] : []),
  ...(v.dementi?.lue ? [`Et, d'une autre main : « ${v.dementi.dit} »`] : []),
  ...v.indices,
];

/** Le groupe qui tient cette salle, s'il est encore en vie. */
const groupeDe = (o: Ouvert, k: number): GroupeEnVie | null => o.vivant.groupes.find((g) => g.salle === o.vivant.niveau.salles[k]!.id) ?? null;
const enTreve = (o: Ouvert, scene: SceneState, g: GroupeEnVie): boolean => rencontresDe(scene.donjons, o.ici.lieuId, o.ici.rang)[g.id]?.truce === true;
export const visiteesDe = (o: Ouvert, scene: SceneState): ReadonlySet<string> => sallesVisitees(scene.donjons, o.ici.lieuId, o.ici.rang);

/** On entre dans une salle : la scène y est, la page la dit, ce qu'on y voit se dit, et ce qui la tient réagit. */
async function entrerDansLaSalle(supabase: TypedClient, p: QuiDescend, o: Ouvert, k: number): Promise<{ faits: string[]; combat: boolean }> {
  const { niveau } = o.vivant;
  const salle = niveau.salles[k]!;
  const piece = o.salles[k]!;
  const faits: string[] = [];
  const auFond = niveau.fond && salle.id === (niveau.salles.find((s) => s.batisseur === "sanctum") ?? niveau.salles.find((s) => s.role === "reward"))?.id;
  // Une porte se tient fermée contre qui vient de l'entrée, pas contre qui est déjà derrière.
  const deDos = salle.role === "reward" ? portesFermees(niveau, k) : [];
  let neuve = false;
  const scene = await changer(supabase, p, (s) => {
    neuve = !visiteesDe(o, s).has(salle.id);
    const avant = pieceCourante(s);
    const suite: SceneState = {
      ...s,
      donjons: noterLaSalle(s.donjons, o.ici.lieuId, o.ici.rang, salle.id),
      room: { locationId: o.ici.locationId, name: piece.name, description: piece.description, anchored: true },
      niveau: { locationId: o.ici.locationId, lieuId: o.ici.lieuId, rang: o.ici.rang, ...(o.vivant.enigme?.salle === salle.id ? { puzzle: true as const } : {}), ...(deDos.length === 0 && portesFermees(niveau, k).length > 0 ? { door: true as const } : {}) },
    };
    const bouge = changerDePiece(suite, { avant, apres: piece.name, suivent: [...quiSuitLePersonnage(s, p.pcEntityId, [])] });
    return garder(bouge, o.ici, deDos.map((l) => ouvrir(o, l, "opened", s.time.day)));
  });
  await ecrireLesSalles(supabase, p, o, visiteesDe(o, scene));
  if (neuve) faits.push(piece.description);
  if (deDos.length > 0) faits.push(EN_JEU_FR.porteDuDedans);
  if (neuve && auFond) {
    if (o.vivant.fond) faits.push(EN_JEU_FR.fond(FOND_FR[o.vivant.fond]));
    if (o.vivant.artefacts.length > 0) await cacherLesArtefacts(supabase, p, o);
  }
  const vue = o.vivant.enigme?.salle === salle.id ? vueDIci(p, o, scene, []) : null;
  if (neuve && vue) {
    faits.push(...lignesDeLaPorte(vue));
    await ecrireLaPorte(supabase, p, o, lignesDeLaPorte(vue));
  }
  const g = groupeDe(o, k);
  const r = g ? await rencontrer(supabase, p, o, g, false) : null;
  if (r) faits.push(...r.faits);
  // Un trésor en vue ne se prend pas sous les yeux de qui le garde : on ne le dit qu'une fois la salle calme.
  if (!r?.combat) faits.push(...tresorsVus(o, scene, salle.id).map((t) => EN_JEU_FR.tresor(TRESOR_FR[t.source])));
  return { faits, combat: r?.combat ?? false };
}

/** Les objets d'histoire du lieu dorment dans la dernière salle : la ligne cachée naît quand on y entre, et se trouve en fouillant, comme dans tout lieu d'aventure. */
async function cacherLesArtefacts(supabase: TypedClient, p: QuiDescend, o: Ouvert): Promise<void> {
  const pages = new Map((o.carte.map.artefactPages ?? []).map((a) => [a.artefactId, a.entity.id]));
  const contenu = { ...contenuDuLieu(o.lieu, o.carte.map.world, o.resume), restes: [], livre: null, artefacts: o.vivant.artefacts };
  await insertImportedBlocks(supabase, [bloc({ entityId: o.ici.locationId, userId: p.callerId, type: "inventory", label: "Ce qui y est caché", data: blocDesRestes(contenu, pages), ordre: 7, visibilite: "gm" })]);
}

const ouvrir = (o: Ouvert, l: Lien, how: "opened" | "forced", day: number): Ecart => ({ kind: "door", link: [o.vivant.niveau.salles[l.salles[0]]!.id, o.vivant.niveau.salles[l.salles[1]]!.id], how, day });

/** Les trésors de cette salle que le personnage peut prendre : ceux qui se voient, et les caches qu'il a trouvées. */
function tresorsVus(o: Ouvert, scene: SceneState, salle: string): Tresor[] {
  const trouvee = ecartsDe(scene.donjons, o.ici.lieuId, o.ici.rang).some((e) => e.kind === "cache" && e.room === salle);
  return o.vivant.tresors.filter((t) => t.salle === salle && (!t.cache || trouvee));
}

// ——— Qui vit là ———

/** V5-46 — où naît ce groupe : la terre du lieu, sa profondeur, et le temps qu'il le tient. Au réglage `monde`, le danger est celui du lieu. */
function naissanceDuGroupe(o: Ouvert, g: GroupeEnVie, puissance: GenreDePuissance | null): Naissance {
  return {
    terre: { ...terreDuSite(o.carte.map, o.lieu.anchorSiteId), profond: true, depuis: Math.max(0, o.carte.map.world.presentYear - o.lieu.year) },
    parmi: basesDuGroupe({ occupant: g.occupant, danger: o.vivant.danger, fiches: o.fiches, puissance })
      // Un groupe qui parle garde à sa tête quelqu'un qui pense.
      .filter((f) => g.besoin === null || pense(g.occupant, [f]))
      .map((f) => ({ key: f.key, xp: f.xp, nom: f.name })),
    ...(puissance && puissance !== "archmage" ? { agee: true } : {}),
    ...(puissance && o.carte.map.world.letalite === "monde" ? { sansBorne: true } : {}),
  };
}

/** Le personnage et un groupe sont face à face. Un groupe déjà vu garde ses créatures ; qui pense et n'est pas en embuscade parle d'abord. */
async function rencontrer(supabase: TypedClient, p: QuiDescend, o: Ouvert, g: GroupeEnVie, frappe: boolean): Promise<{ faits: string[]; combat: boolean }> {
  const avant = await getSceneState(supabase, p.campaignId);
  const connue = rencontresDe(avant?.donjons, o.ici.lieuId, o.ici.rang)[g.id];
  const attaque = frappe || g.besoin === null || g.etat === "ambush";
  const dire = (noms: readonly string[]): string[] => (g.besoin ? [EN_JEU_FR.parlent(noms.join(", "), BESOIN_FR[g.besoin])] : []);
  if (connue && connue.creatures.length > 0) {
    const noms = (await listEntitiesByIds(supabase, connue.creatures)).map((e) => e.name);
    if (connue.truce && !frappe) return { faits: [EN_JEU_FR.treve(noms.join(", "))], combat: false };
    await changer(supabase, p, (s) => ramenerIci({ ...s, present: [...s.present, ...connue.creatures.filter((id) => !s.present.some((x) => x.entityId === id)).map((entityId) => ({ entityId, zone: "near" as const, room: null }))] }, connue.creatures));
    if (!attaque) return { faits: dire(noms), combat: false };
    const combat = await ouvrirLeCombat(supabase, { ...p, creatures: connue.creatures, noms, but: "vaincre", surpris: false });
    return { faits: combat.faits, combat: combat.combat };
  }
  // V4-360 : au fond d'un grand donjon, celle qui le creuse mène, sous son nom.
  const elle = g.id === groupeDeLaPuissance(o.lieu, o.ici.rang, profondeurDe(o.lieu, o.carte.map.world, o.resume)) ? puissanceAuFond(o.lieu, o.resume) : null;
  const composees = creaturesDuGroupe({ ...(elle ? { puissance: elle.genre } : {}), occupant: g.occupant, danger: o.vivant.danger, fiches: o.fiches, table: o.table, graine: graineDuGroupe(o, g) })
    .flatMap(({ fiche, combien }) => Array.from({ length: combien }, (_, i) => ({ key: fiche.key, nom: fiche.name, xp: fiche.xp, label: combien > 1 ? `${fiche.name} ${i + 1}` : fiche.name })))
    .map((c, k) => (elle && k === 0 ? { ...c, label: elle.nom } : c));
  if (composees.length === 0) return { faits: [], combat: false };
  const surgie = await faireSurgirLaRencontre(supabase, { ...p, genre: g.occupant === "brigands" ? "brigands" : "menace", composees, terrain: "hill", danger: "normal", seed: graineDuGroupe(o, g), attaque, naissance: naissanceDuGroupe(o, g, elle?.genre ?? null) });
  if (surgie.creatures.length === 0) return { faits: [], combat: false };
  await changer(supabase, p, (s) => ({ ...s, donjons: noterLaRencontre(s.donjons, o.ici.lieuId, o.ici.rang, g.id, { room: g.salle, creatures: surgie.creatures.slice(0, 12) }) }));
  return { faits: [...surgie.faits, ...(attaque ? [] : dire(surgie.noms))], combat: surgie.combat };
}

/** Un fracas, ou une descente gardée : le groupe le plus proche qui n'a pas fait la paix arrive, et frappe. */
async function faireVenir(supabase: TypedClient, p: QuiDescend, o: Ouvert, scene: SceneState, raison: string): Promise<{ faits: string[]; combat: boolean }> {
  const g = o.vivant.groupes.find((x) => !enTreve(o, scene, x));
  if (!g) return { faits: [], combat: false };
  const r = await rencontrer(supabase, p, o, g, true);
  return r.combat ? { faits: [raison, ...r.faits], combat: true } : { faits: [], combat: false };
}

const ACCORD = /\b(?:j'accepte|marche conclu|c'est d'accord|d'accord|affaire conclue|je leur donne|je lui donne|je vous donne|tenez|je promets|je le jure|je vous le promets|je les laisse tranquilles?|je vous laisse tranquilles?)\b/;
const estUnAccord = (t: string): boolean => ACCORD.test(normalizeForMatching(t).replace(/’/g, "'"));
const estUneRation = (i: InventoryItem, nom: string): boolean => i.qty > 0 && /\brations?\b/.test(normalizeForMatching(nom));

/** « J'accepte », devant un groupe qui a dit son prix : des vivres se donnent tout de suite, la mort d'un voisin se constate, le reste est une parole. Qui a fait la paix montre comment passer la porte. */
async function faireLaPaix(supabase: TypedClient, p: QuiDescend & { ctx: CharacterActionContext }, o: Ouvert, scene: SceneState, k: number): Promise<TourDeDonjon | null> {
  const g = groupeDe(o, k);
  const connue = g && rencontresDe(scene.donjons, o.ici.lieuId, o.ici.rang)[g.id];
  if (!g?.besoin || !connue || connue.truce) return null;
  const faits: string[] = [];
  const reste = (f: string): TourDeDonjon => ({ faits: [f], bouge: false, combat: false });
  if (g.besoin === "food") {
    const faim = connue.creatures.length;
    const items = p.ctx.inventoryData?.items ?? [];
    const noms = new Map((await nommer(supabase, p, items)).map((n) => [n.id, n.name]));
    const rations = items.find((i) => estUneRation(i, noms.get(i.id) ?? ""));
    if (!rations || rations.qty < faim) return reste(EN_JEU_FR.pasDeVivres);
    const donne = await applyTrade(supabase, { entityId: p.pcEntityId, trade: { give: [{ kind: "item", itemId: rations.id, qty: faim }], receive: [] }, actorUserId: p.callerId, system: await readCurrencySystemForEntity(supabase, { entityId: p.pcEntityId, campaignId: p.campaignId }) });
    if ("error" in donne || ("status" in donne && donne.status === "short")) return reste(EN_JEU_FR.pasDeVivres);
    faits.push(EN_JEU_FR.donneAManger(faim));
  }
  if (g.besoin === "neighbour_dead" && o.vivant.groupes.length > 1) return reste(EN_JEU_FR.pasEncoreMort);
  const noms = (await listEntitiesByIds(supabase, connue.creatures)).map((e) => e.name).join(", ");
  const { enigme } = o.vivant;
  await changer(supabase, p, (s) => {
    const paix: SceneState = { ...(enigme ? sansPorte(s) : s), donjons: noterLaRencontre(s.donjons, o.ici.lieuId, o.ici.rang, g.id, { ...connue, truce: true }) };
    return enigme ? garder(paix, o.ici, [{ kind: "door", link: [...enigme.porte], how: "opened", day: s.time.day }]) : paix;
  });
  return { faits: [...faits, EN_JEU_FR.accord(noms), ...(enigme ? [EN_JEU_FR.porteOuverte.someone] : [])], bouge: false, combat: false };
}

// ——— Un tour dans un niveau ———

const nommer = async (supabase: TypedClient, p: QuiDescend, items: readonly InventoryItem[]): Promise<{ id: string; name: string }[]> => {
  const world = await getWorldById(supabase, p.worldId);
  return world ? nameInventoryItems(supabase, { world: { id: world.id, slug: world.slug }, locale: p.locale, items: items.map((i) => ({ id: i.id, qty: i.qty, ...("ref" in i ? { ref: i.ref } : { label: i.label }), ...(i.artefact ? { artefact: i.artefact } : {}) })) }) : [];
};

interface JetDuTour {
  kind: "skill_check" | "ability_check";
  actionId: string;
  reussi: boolean | null;
  /** Ce que la lumière, la hâte ou un outil ont ajouté au DD. */
  gene: number;
}
/** Le jet que le tour vient de jouer ; `null` : il n'y en a pas eu. */
function jetDuTour(detail: unknown): JetDuTour | null {
  const d = detail as { intent?: { kind?: string; action_id?: string }; check?: { verdict?: string | null; dc_detail?: unknown } } | null;
  const kind = d?.intent?.kind;
  if ((kind !== "skill_check" && kind !== "ability_check") || !d?.intent?.action_id || !d.check) return null;
  const dc = zDcDetail.safeParse(d.check.dc_detail);
  return { kind, actionId: d.intent.action_id, reussi: d.check.verdict ? d.check.verdict === "success" : null, gene: dc.success ? conditionsShift(dc.data) : 0 };
}
const sortDuTour = (detail: unknown): string | null => {
  const d = detail as { fizzled?: unknown; countered?: unknown; spell?: { key?: string } } | null;
  return !d || d.fizzled || d.countered ? null : (d.spell?.key ?? null);
};

const CHERCHENT = ["perception", "investigation", "history"];
type Tour = QuiDescend & { text: string; detail: unknown; ctx: CharacterActionContext };

/** La phrase touche-t-elle le niveau ? Aucune lecture : un tour où l'on parle, où l'on se soigne, ne coûte rien de plus. */
export function toucheLeNiveau(ici: NiveauCourant, scene: SceneState, p: { text: string; detail: unknown }): boolean {
  const jet = jetDuTour(p.detail);
  const sort = sortDuTour(p.detail);
  return (
    estUnPas(p.text, MARCHE_FR) ||
    (!ici.written && (ici.puzzle === true || prendDansLeLieu(p.text) || (jet !== null && (CHERCHENT.includes(jet.actionId) || ici.door === true)) || SORTS_DE_PASSAGE.some((s) => s.cle === sort) ||
      (estUnAccord(p.text) && Object.keys(rencontresDe(scene.donjons, ici.lieuId, ici.rang)).length > 0)))
  );
}

/**
 * Le tour d'un personnage dans un niveau, une fois la phrase jouée et l'heure
 * passée : un pas, une porte, une fouille, un mécanisme, une prise, un accord.
 * `null` : la phrase n'y a rien touché, le tour est un tour ordinaire.
 */
export async function tourDansLeDonjon(supabase: TypedClient, p: Tour): Promise<TourDeDonjon | null> {
  const scene = await getSceneState(supabase, p.campaignId);
  const ici = scene && niveauIci(scene);
  if (!scene || !ici || scene.activeCombatId || scene.voyage || !toucheLeNiveau(ici, scene, p)) return null;
  const o = await ouvrirLeNiveau(supabase, p, scene, ici);
  if (!o) return null;
  if (ici.written) return tourChezLeMj(supabase, p, o, scene);
  const k = salleIci(o, scene);
  if (k !== null) {
    const geste = (await gesteSurLaPorte(supabase, p, o, scene, k)) ?? (await fouiller(supabase, p, o, scene, k)) ?? (await toucherLeMecanisme(supabase, p, o, scene, k)) ?? (await prendre(supabase, p, o, scene, k)) ?? (estUnAccord(p.text) ? await faireLaPaix(supabase, p, o, scene, k) : null);
    if (geste) return geste;
  }
  return estUnPas(p.text, MARCHE_FR) ? marcher(supabase, p, o, scene, k) : null;
}

/** Les pièces sont du MJ : on y va comme dans tout lieu ; seul l'escalier passe par ici. */
async function tourChezLeMj(supabase: TypedClient, p: Tour, o: Ouvert, scene: SceneState): Promise<TourDeDonjon | null> {
  const pas = lireLePas({ texte: p.text, niveau: o.vivant.niveau, ici: 0, visitees: new Set(), noms: o.salles.map((s) => s.name), lex: MARCHE_FR });
  if (pas?.kind === "descendre" && !o.vivant.niveau.fond) return changerDeNiveau(supabase, p, o, scene, o.ici.rang + 1, null);
  if (pas?.kind === "remonter" && o.ici.rang > 1) return changerDeNiveau(supabase, p, o, scene, o.ici.rang - 1, null);
  return null;
}

/** Marcher : la phrase, puis les salles une à une ; on s'arrête où l'on n'est jamais entré, et devant qui n'a pas fait la paix. */
async function marcher(supabase: TypedClient, p: Tour, o: Ouvert, scene: SceneState, k: number | null): Promise<TourDeDonjon | null> {
  const { niveau } = o.vivant;
  const visitees = visiteesDe(o, scene);
  const surPlace = (f: string): TourDeDonjon => ({ faits: [f], bouge: false, combat: false });
  const pas = lireLePas({ texte: p.text, niveau, ici: k ?? 0, visitees, noms: o.salles.map((s) => s.name), lex: MARCHE_FR });
  // Devant l'entrée, il n'y a qu'un chemin : dedans. « Je sors » n'y mène pas plus loin.
  if (k === null) {
    if (!pas || pas.kind === "dehors" || pas.kind === "remonter") return null;
    const r = await entrerDansLaSalle(supabase, p, o, 0);
    return { faits: [EN_JEU_FR.passe(o.salles[0]!.name, null), ...r.faits], bouge: true, combat: r.combat };
  }
  if (!pas) return null;
  if (pas.kind === "ambigu") return surPlace(EN_JEU_FR.ambigu(pas.salles.map((s) => o.salles[s]!.name)));
  if (pas.kind === "rien_de_neuf") return surPlace(EN_JEU_FR.rienDeNeuf);
  if (pas.kind === "salle") return allerA(supabase, p, o, scene, k, pas.salle);
  if (pas.kind === "descendre") {
    const descente = descentesConnues(niveau, k, visitees)[0];
    if (!descente) return surPlace(EN_JEU_FR.pasDeDescente);
    const trajet = await allerA(supabase, p, o, scene, k, descente.salle);
    if (!trajet.arrive || trajet.combat) return trajet;
    if (descente.acces === "guarded") {
      const garde = await faireVenir(supabase, p, o, scene, EN_JEU_FR.descenteGardee);
      if (garde.combat) return { faits: [...trajet.faits, ...garde.faits], bouge: trajet.bouge, combat: true };
    }
    const bas = await changerDeNiveau(supabase, p, o, scene, o.ici.rang + 1, null);
    return bas ? { ...bas, faits: [...trajet.faits, ...bas.faits] } : trajet;
  }
  // Remonter, ou sortir : par l'entrée du niveau.
  if (!entreeAPortee(niveau, k, visitees)) return surPlace(EN_JEU_FR.pasDeRetour);
  const trajet = await allerA(supabase, p, o, scene, k, 0);
  if (!trajet.arrive || trajet.combat) return trajet;
  if (o.ici.rang > 1) {
    const haut = await changerDeNiveau(supabase, p, o, scene, o.ici.rang - 1, "escalier");
    return haut ? { ...haut, faits: [...trajet.faits, ...haut.faits] } : trajet;
  }
  await changer(supabase, p, (s) => changerDePiece({ ...sansPorte(s), room: null }, { avant: pieceCourante(s), apres: null, suivent: [...quiSuitLePersonnage(s, p.pcEntityId, [])] }));
  return { faits: [...trajet.faits, EN_JEU_FR.dehors], bouge: true, combat: false };
}

async function allerA(supabase: TypedClient, p: QuiDescend, o: Ouvert, scene: SceneState, k: number, but: number): Promise<TourDeDonjon & { arrive: boolean }> {
  if (but === k) return { faits: [], bouge: false, combat: false, arrive: true };
  const pas = chemin(o.vivant.niveau, k, but, visiteesDe(o, scene));
  if (pas.length === 0) return { faits: [], bouge: false, combat: false, arrive: false };
  // Qui a fui attend au passage le plus étroit, et qui n'a pas fait la paix n'a pas quitté sa salle.
  const arret = pas.find((s) => {
    const g = groupeDe(o, s);
    return g !== null && !enTreve(o, scene, g);
  });
  const ou = arret ?? but;
  const r = await entrerDansLaSalle(supabase, p, o, ou);
  return { faits: [EN_JEU_FR.passe(o.salles[ou]!.name, null), ...r.faits], bouge: true, combat: r.combat, arrive: ou === but };
}

/** Changer de niveau : la page d'en dessous naît au besoin, la scène y va avec qui suit le personnage. */
async function changerDeNiveau(supabase: TypedClient, p: QuiDescend, o: Ouvert, scene: SceneState, rang: number, par: "escalier" | null): Promise<TourDeDonjon | null> {
  const descend = rang > o.ici.rang;
  const page = descend ? await pageDuNiveauSuivant(supabase, p, o, rang) : pageDuNiveau(o.carte, o.lieu, rang);
  if (!page) return null;
  const bouge = await moveSceneAfterNarration(supabase, { campaignId: p.campaignId, worldId: p.worldId, callerId: p.callerId, playerEntityId: p.pcEntityId, locationId: page, followers: [], ...(p.sessionId ? { sessionId: p.sessionId } : {}) });
  if (!bouge) return null;
  const ici: NiveauCourant = { locationId: page, lieuId: o.lieu.id, rang };
  // On remonte par l'escalier qu'on a pris : la descente de ce niveau que l'on connaît déjà.
  let vers: string | null = null;
  if (par === "escalier") {
    const haut = await ouvrirLeNiveau(supabase, p, scene, ici, o.carte);
    const connues = sallesVisitees(scene.donjons, ici.lieuId, rang);
    vers = haut?.vivant.niveau.descentes.filter((d) => d.acces !== "hidden").map((d) => haut.vivant.niveau.salles[d.salle]!.id).find((id) => connues.has(id)) ?? null;
  }
  const r = await arriverAuNiveau(supabase, p, ici, await laCarteDApres(supabase, p, o), vers);
  return { ...r, faits: [descend ? EN_JEU_FR.descend(rang) : EN_JEU_FR.remonte(rang), ...r.faits.slice(1)], bouge: true };
}
/** Une page vient peut-être de naître : la carte se relit, pour que la descente suivante ne parte pas d'une version périmée. */
const laCarteDApres = async (supabase: TypedClient, p: QuiDescend, o: Ouvert): Promise<Carte> => (await lireLaCarte(supabase, p.worldId)) ?? o.carte;

/** Forcer, crocheter, ou un sort qui passe : contre la porte fermée d'ici. */
async function gesteSurLaPorte(supabase: TypedClient, p: Tour, o: Ouvert, scene: SceneState, k: number): Promise<TourDeDonjon | null> {
  const porte = portesFermees(o.vivant.niveau, k)[0];
  if (!porte) return null;
  const jet = jetDuTour(p.detail);
  const lue = jet && readThing(p.text, jet);
  const chose = lue && estLaPorte(lue) ? lue : null;
  const sort = SORTS_DE_PASSAGE.find((s) => s.cle === sortDuTour(p.detail));
  const jour = scene.time.day;
  if (chose && jet?.reussi !== null) {
    if (jet!.reussi) {
      const force = chose.kind === "forcible";
      const apres = await changer(supabase, p, (s) => garder(sansPorte(s), o.ici, [ouvrir(o, porte, force ? "forced" : "opened", s.time.day)]));
      const bruit = force ? await faireVenir(supabase, p, o, apres, EN_JEU_FR.bruit) : null;
      return { faits: [force ? EN_JEU_FR.porteOuverte.force : EN_JEU_FR.porteOuverte.pick, ...(bruit?.faits ?? [])], bouge: false, combat: bruit?.combat ?? false };
    }
    // Un crochetage raté vaut une mauvaise réponse : le piège du mécanisme, s'il en reste un.
    return chose.kind === "lock" && o.vivant.enigme?.piege ? { faits: await declencher(supabase, p, o, o.vivant.enigme.piege, jour), bouge: false, combat: false } : null;
  }
  if (!sort) return null;
  if (sort.effet === "crosses") {
    const r = await entrerDansLaSalle(supabase, p, o, porte.salles[0] === k ? porte.salles[1] : porte.salles[0]);
    return { faits: [EN_JEU_FR.traverse, ...r.faits], bouge: true, combat: r.combat };
  }
  const apres = await changer(supabase, p, (s) => garder(sansPorte(s), o.ici, [ouvrir(o, porte, "opened", s.time.day)]));
  const bruit = sort.bruit ? await faireVenir(supabase, p, o, apres, EN_JEU_FR.bruit) : null;
  return { faits: [sort.bruit ? EN_JEU_FR.porteOuverte.noisySpell : EN_JEU_FR.porteOuverte.spell, ...(bruit?.faits ?? [])], bouge: false, combat: bruit?.combat ?? false };
}

/** Le piège du mécanisme part, une seule fois. */
async function declencher(supabase: TypedClient, p: Tour, o: Ouvert, cle: string, jour: number): Promise<string[]> {
  const salle = o.vivant.enigme!.salle;
  await changer(supabase, p, (s) => garder(s, o.ici, [{ kind: "trap", room: salle, how: "sprung", day: jour }]));
  const piege = piegeSrd(cle);
  const palier = piege && palierDuPiege(piege, p.pcLevel);
  if (!piege || !palier) return [EN_JEU_FR.enigme.reset];
  const faits = await frapperAvecLePiege(supabase, { campaignId: p.campaignId, callerId: p.callerId, instance: { id: `n${o.ici.rang}-enigme`, cle, palier: palier.niveaux[0], piece: null, objet: null, etat: "arme", declenchements: 0 }, piege, victime: { kind: "pj", ctx: p.ctx } });
  return [EN_JEU_FR.enigme.trap, ...faits];
}

/** Un jet de Perception ou d'Investigation trouve tout ce que cette salle cache ; Investigation et Histoire font parler le mécanisme. */
async function fouiller(supabase: TypedClient, p: Tour, o: Ouvert, scene: SceneState, k: number): Promise<TourDeDonjon | null> {
  const jet = jetDuTour(p.detail);
  if (!jet || jet.kind !== "skill_check" || !CHERCHENT.includes(jet.actionId)) return null;
  const total = totalDuTest(p.detail, jet.actionId);
  if (total === null) return null;
  const { niveau, enigme } = o.vivant;
  const salle = niveau.salles[k]!.id;
  const reussi = total >= ddDeLaRecherche(o.ici.rang) + jet.gene;
  const jour = scene.time.day;
  const faits: string[] = [];
  const ecarts: Ecart[] = [];
  if (reussi && jet.actionId !== "history") {
    const cache = caches(niveau, k);
    for (const l of cache.passages) {
      ecarts.push({ kind: "passage", link: [niveau.salles[l.salles[0]]!.id, niveau.salles[l.salles[1]]!.id], day: jour });
      faits.push(EN_JEU_FR.trouve.passage);
    }
    if (cache.descente) {
      ecarts.push({ kind: "stair", room: salle, day: jour });
      faits.push(EN_JEU_FR.trouve.stair);
    }
    const tresor = o.vivant.tresors.filter((t) => t.salle === salle && t.cache);
    if (tresor.length > 0 && tresorsVus(o, scene, salle).every((t) => !t.cache)) {
      ecarts.push({ kind: "cache", room: salle, day: jour });
      faits.push(...tresor.map((t) => EN_JEU_FR.trouve.cache(TRESOR_FR[t.source])));
    }
  }
  if (enigme?.salle === salle && jet.actionId !== "perception") {
    const competence = jet.actionId as CompetenceDEnigme;
    const avant = indicesTrouves(ecartsDe(scene.donjons, o.ici.lieuId, o.ici.rang), salle);
    const peut = peutChercher(avant, competence, jour);
    if (peut === "yes") {
      const apres = apresLaRecherche(avant, { salle, competence, reussi, jour });
      ecarts.push(apres);
      faits.push(reussi ? EN_JEU_FR.indice(indicesDuJet(enigme, apres.found, nomDEtat(o.resume)).at(-1)!) : EN_JEU_FR.sansIndice);
    } else faits.push(peut === "enough" ? EN_JEU_FR.plusDIndice : EN_JEU_FR.pasAujourdhui);
  }
  if (ecarts.length === 0 && faits.length === 0) return null;
  const apres = await changer(supabase, p, (s) => garder(s, o.ici, ecarts));
  if (ecarts.some((e) => e.kind === "clue")) await ecrireLaPorte(supabase, p, o, lignesDeLaPorte(vueDIci(p, o, apres, [])!));
  return { faits, bouge: false, combat: false };
}

/** « Je tire le levier de la crue, puis celui du séisme » : un essai par tour. */
async function toucherLeMecanisme(supabase: TypedClient, p: Tour, o: Ouvert, scene: SceneState, k: number): Promise<TourDeDonjon | null> {
  const { enigme, niveau } = o.vivant;
  if (!enigme || enigme.salle !== niveau.salles[k]!.id || jetDuTour(p.detail)) return null;
  const items = p.ctx.inventoryData?.items ?? [];
  const vue = vueDIci(p, o, scene, items)!;
  const etat = gestesDeLaPhrase({ texte: p.text, etat: vue.etat ?? etatInitial(enigme.solution), choix: enigme.choix, rangees: vue.choix, sac: enigme.mecanisme === "offering" ? (await nommer(supabase, p, items)).map((n) => n.name) : [] });
  if (!etat) return null;
  const jour = scene.time.day;
  const issue = essayer({ etat, solution: enigme.solution, salle: enigme.salle, porte: enigme.porte, piege: enigme.piege, jour });
  if (issue.issue === "pending") {
    await changer(supabase, p, (s) => garder(s, o.ici, [{ kind: "mechanism", room: enigme.salle, state: etat, day: jour }]));
    return { faits: [EN_JEU_FR.enigme.pending], bouge: false, combat: false };
  }
  await changer(supabase, p, (s) => garder(issue.issue === "solved" ? sansPorte(s) : s, o.ici, issue.ecarts));
  if (issue.issue === "trap") return { faits: await declencher(supabase, p, o, issue.piege, jour), bouge: false, combat: false };
  if (issue.issue === "reset") return { faits: [EN_JEU_FR.enigme.reset], bouge: false, combat: false };
  await ecrireLaPorte(supabase, p, o, [...lignesDeLaPorte(vue), EN_JEU_FR.ouverte(faitEnMots(enigme.fait))]);
  return { faits: [EN_JEU_FR.enigme.solved, faitEnMots(enigme.fait)], bouge: false, combat: false };
}

const DU_TRESOR = /\b(?:tresors?|pieces?|argent|or|paie|butin|coffres?|cache|mobilier|equipement|amas|rancons?)\b/;

/** « Je prends le trésor », « je prends les clés ». Qui tient encore la salle ne laisse pas faire. */
async function prendre(supabase: TypedClient, p: Tour, o: Ouvert, scene: SceneState, k: number): Promise<TourDeDonjon | null> {
  if (!prendDansLeLieu(p.text)) return null;
  const salle = o.vivant.niveau.salles[k]!.id;
  const phrase = normalizeForMatching(p.text);
  const tout = prendTout(p.text);
  const vus = tout || DU_TRESOR.test(phrase) ? tresorsVus(o, scene, salle) : [];
  const { enigme } = o.vivant;
  const sac = new Set((p.ctx.inventoryData?.items ?? []).map(siens));
  const pendues = enigme?.cles === salle ? clesDeLEnigme(enigme, nomDEtat(o.resume)).filter((c) => !sac.has(c.nom)) : [];
  const cles = tout || /\bcles?\b/.test(phrase) ? pendues : [];
  if (vus.length === 0 && cles.length === 0) return null;
  const g = groupeDe(o, k);
  if (g && !enTreve(o, scene, g)) return { ...(await rencontrer(supabase, p, o, g, true)), bouge: false };

  const composes = vus.length > 0 ? await composer(supabase, p, o, vus) : [];
  // V5-29 : sans classes, un trésor garde parfois un livre qui enseigne, dans la langue du lieu.
  const competences = p.ctx.competences?.catalogue;
  const livres = competences
    ? vus.flatMap((t) => {
        const l = livreDuTresor(competences, langueDuLieu(o.lieu, o.carte.map.world, o.resume), deriveSeed(o.carte.map.world.seed, "livre-du-tresor", o.lieu.id, t.id));
        return l ? [{ label: nomDuManuel(l.nom, l.manual), manual: l.manual }] : [];
      })
    : [];
  const recu = await applyTrade(supabase, {
    entityId: p.pcEntityId,
    trade: {
      give: [],
      receive: [
        ...livres.map((l) => ({ kind: "item" as const, item: { ...l, weight: POIDS_D_UN_LIVRE }, qty: 1 })),
        ...cles.map((c) => ({ kind: "item" as const, item: { label: c.nom }, qty: 1 })),
        ...composes.flatMap((t) => [
          ...t.objets.map((i) => ({ kind: "item" as const, item: { ref: i.ref, ...(i.made ? { made: i.made } : {}), ...(i.identified === false ? { identified: false } : {}) }, qty: 1 })),
          ...t.gemmes.map((gem) => ({ kind: "item" as const, item: { label: nomDeGemme(gem), gem }, qty: 1 })),
          ...(["gp", "sp", "cp"] as const).flatMap((coin) => (t.pieces[coin] > 0 ? [{ kind: "coins" as const, coin, amount: t.pieces[coin] }] : [])),
        ]),
      ],
    },
    actorUserId: p.callerId,
    system: await readCurrencySystemForEntity(supabase, { entityId: p.pcEntityId, campaignId: p.campaignId }),
    provenance: { locationId: o.ici.locationId, jour: scene.time.day },
  });
  if ("error" in recu || ("status" in recu && recu.status === "short")) {
    console.error("Trésor d'un niveau non rangé dans le sac", p.pcEntityId, recu);
    return null;
  }
  // La salle est vide quand plus rien n'y attend, clés comprises : un trésor encore caché ne se dit pas ici, il reste à trouver.
  const reste = o.vivant.tresors.some((t) => t.salle === salle && !vus.includes(t)) || (vus.length > 0 ? cles.length < pendues.length : o.vivant.tresors.some((t) => t.salle === salle));
  if (!reste) await changer(supabase, p, (s) => garder(s, o.ici, [{ kind: "emptied", room: salle, day: s.time.day }]));
  const noms = new Map((await nommer(supabase, p, composes.flatMap((t) => t.objets).map((i) => ligneVueParLeJoueur(i, new Map())))).map((n) => [n.id, n.name]));
  return {
    faits: [
      ...(cles.length > 0 ? [EN_JEU_FR.prendLesCles(cles.map((c) => c.nom))] : []),
      ...(livres.length > 0 ? [ENTRAINEMENT_FR.livresTrouves(livres.map((l) => l.label))] : []),
      ...composes.map((t) => EN_JEU_FR.prend(TRESOR_FR[t.source], [...t.objets.map((i) => noms.get(i.id) ?? i.ref.key), ...t.gemmes.map((x) => nomDeGemme(x)), ...(t.pieces.gp > 0 ? [`${t.pieces.gp} po`] : []), ...(t.pieces.sp > 0 ? [`${t.pieces.sp} pa`] : []), ...(t.pieces.cp > 0 ? [`${t.pieces.cp} pc`] : [])])),
    ],
    bouge: false,
    combat: false,
  };
}

type LigneDeTresor = InventoryItem & { ref: { kind: "rule"; key: string } };

/** Ce qu'il y a dans ces trésors : des objets que ce genre de lieu garde, au prix de leur fiche dans le ruleset, et des pièces. */
async function composer(supabase: TypedClient, p: QuiDescend, o: Ouvert, tresors: readonly Tresor[]) {
  const { world, places } = o.carte.map;
  const ligne = (t: Tresor, k: number, key: string) => ({ id: `${t.id}-${k}`, qty: 1, ref: { kind: "rule" as const, key } });
  // V4-404 : au réglage `assembled`, ce que ceux de la ville voisine portaient et gardaient, à l'époque où ils l'ont laissé.
  if (world.butin === "assembled") {
    const ville = world.sites.find((s) => s.id === o.lieu.anchorSiteId)?.settlement;
    const page = places.find((x) => x.siteId === o.lieu.anchorSiteId)?.entity.id;
    const provenance = ville ? provenanceDe(faitsDeLaVille(ville), o.lieu.year) : provenanceDeLaVille(null);
    return tresors.map((t) => {
      const { objets, gemmes, pieces } = assemblerLeTresor(t, { provenance, graine: deriveSeed(world.seed, "tresor-du-lieu", o.lieu.id), ...(page ? { origine: `town:${page}@${o.lieu.year}` } : {}) });
      return { source: t.source, pieces, gemmes, objets: objets.map((x, k): LigneDeTresor => ({ ...ligne(t, k, x.base.key), made: x.made, ...(estEnchante(x.made) ? { identified: false } : {}) })) };
    });
  }
  const cles = restesDuGenre(o.lieu.genre);
  const blocs = await listRuleEntryBlocksByKeys(supabase, p.worldId, [...cles], "en");
  const EN_CUIVRE: Readonly<Record<string, number>> = { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 };
  const fiches = cles.flatMap((key) => {
    const prix = (blocs[key] ?? []).flatMap((b) => {
      const cost = (b.data as { cost?: { value?: unknown; unit?: unknown } } | null)?.cost;
      const cuivre = typeof cost?.value === "number" && typeof cost.unit === "string" ? cost.value * (EN_CUIVRE[cost.unit] ?? 0) : 0;
      return cuivre > 0 ? [Math.round(cuivre)] : [];
    })[0];
    return prix ? [{ key, prixCp: prix }] : [];
  });
  return tresors.map((t) => {
    const { objets, pieces } = composerLeTresor(t, fiches, world.seed);
    return { source: t.source, pieces, gemmes: [], objets: objets.map((key, k): LigneDeTresor => ligne(t, k, key)) };
  });
}

// ——— Après un combat ———

/**
 * Le combat est clos : ce qui est mort ne vit plus au niveau, et ce qui a fui
 * s'en souvient. Écrit la scène, sans rien lire d'autre ; V4-360 : quand tombe
 * ce qui se tenait au fond, la carte et le calendrier se lisent aussi, pour
 * que l'histoire sache qui n'est plus. Rend ce que le récit doit savoir.
 */
export async function apresLeCombatDuDonjon(supabase: TypedClient, p: { campaignId: string; callerId: string; gagne: boolean; morts: ReadonlySet<string>; presents: ReadonlySet<string> }): Promise<string[]> {
  const scene = await getSceneState(supabase, p.campaignId);
  const ici = scene && niveauIci(scene);
  if (!scene || !ici) return [];
  const donjons = apresUnCombat(scene.donjons, ici.lieuId, ici.rang, { ...p, jour: scene.time.day });
  if (donjons === scene.donjons) return [];
  const chef = `n${ici.rang}-g0`;
  const tombe = rencontresDe(scene.donjons, ici.lieuId, ici.rang)[chef] !== undefined && rencontresDe(donjons, ici.lieuId, ici.rang)[chef] === undefined;
  const fin = tombe && ici.rang > 1 ? await finDeLaPuissance(supabase, p.campaignId, scene, ici) : null;
  await putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, donjons, ...(fin?.faits ? { faitsQuiPesent: fin.faits } : {}) }, updatedBy: p.callerId });
  return fin?.phrases ?? [];
}

/** V4-360 — ce qui vient de tomber était-il ce qui creusait ce lieu ? Si oui, le fait pèsera sur l'année (V4-220) : la puissance y finit, et la ville n'en vit plus. */
async function finDeLaPuissance(supabase: TypedClient, campaignId: string, scene: SceneState, ici: NiveauCourant): Promise<{ faits?: FaitQuiPese[]; phrases: string[] } | null> {
  const worldId = (await getCampaign(supabase, campaignId))?.worldId;
  const carte = worldId ? await lireLaCarte(supabase, worldId) : null;
  const resume = carte?.map.history;
  const tire = lieuxDuResume(resume).find((l) => l.id === ici.lieuId);
  const elle = tire && puissanceAuFond(tire, resume);
  if (!worldId || !carte || !resume || !tire || !elle) return null;
  const page = pageConnue(carte.map, tire);
  const lieu = page ? avecLaMainDuMj(tire, await listBlocksByTypesForEntities(supabase, [page], ["dungeon"])) : tire;
  if (groupeDeLaPuissance(lieu, ici.rang, profondeurDe(lieu, carte.map.world, resume)) === null) return null;
  const phrases = [EN_JEU_FR.puissanceVaincue(elle.nom)];
  const quand = saisonDeLaSimulation(scene.time.day, await getCalendar(supabase, worldId));
  if (!quand) return { phrases };
  const fait = faitDUnePuissance({ quand, source: lieu.factId, ville: lieu.anchorSiteId, nom: elle.nom, lieu: lieu.name });
  // Une année de marge, comme les autres faits du tour (`faitsQuiPesent.ts`).
  return { phrases, faits: cumuler(faitsEnAttente(scene.faitsQuiPesent ?? [], quand.annee - 2), fait) };
}
