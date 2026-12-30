import "server-only";
import { dire } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { empreinteDuJour } from "@/src/core/nature/empreinte";
import { avecSesBetesPerdues } from "@/src/core/nature/terresPerdues";
import { ditLaNature, gesteDeRecolte, viseeDeRecolte, type Visee } from "@/src/core/nature/lexique";
import type { PiedPris, PrelevementGarde } from "@/src/core/nature/memoire";
import { nomsDeLEspece } from "@/src/core/nature/nomDuMonde";
import { ajouterLePied, especesReconnues, voirLesTrouvailles } from "@/src/core/nature/reconnaitre";
import { contreeDuCiel, reliefDuTroncon, siteDuTroncon } from "@/src/core/nature/pays";
import { phraseDeRecolte, recolter, terrainDeLaContree, type TrouvailleVue } from "@/src/core/nature/recolte";
import { contreeDuSite, dateDeNature, noterUnPrelevement, pressionDeLaContree, prisesDuJour, type Contree } from "@/src/core/nature/reserve";
import { fraisJusquA } from "@/src/core/nature/traque";
import { pieceCourante, villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { chercherUnPied, noterUnPied } from "@/src/core/nature/alterations";
import { apportDeCueillette } from "@/src/core/voyage/cueillette";
import { TERRAIN_RULES, type TravelTerrain } from "@/src/core/voyage/terrain";
import { exposureHere } from "@/src/core/weather/perceived";
import type { WeatherContext } from "@/src/core/weather/sceneWeather";
import type { Biome } from "@/src/core/worldgen/biomes";
import { natureDuPresent, terreDuPresent } from "@/src/core/worldgen/history/present";
import type { WorldSite } from "@/src/core/worldgen/world";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { marchesDe, type MarchesGardes } from "@/src/server/services/marche";
import { alterationsConnues, blocsDEspece, ecrireLesPages, especesConnues, type BlocsDEspece } from "@/src/server/services/pagesDeLaNature";
import { mangerLesTrouvailles, rangerLesTrouvailles } from "@/src/server/services/plantes";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-76 (specs/faune-et-flore.md §4.4, §5) — cueillir, chasser au collet,
 * pêcher, ramasser du bois en solo. Le moteur (`src/core/nature/recolte.ts`)
 * décide de l'espèce et de la quantité ; ici, on lit le pays, on lance les dés
 * (règle 8), on remplit le sac et on écrit les pages.
 *
 * Coût (docs/QUOTAS.md) : rien tant que la phrase ne cherche rien dans la
 * nature. Une heure de recherche : la version de la carte du monde (gardée en
 * mémoire), les réglages, et hors d'un voyage les lieux parents. Une réussite :
 * le sac (une lecture, une écriture), les pages d'espèces du monde et les
 * trouvailles du lieu (deux lectures), une à trois écritures ; la première
 * fois qu'une espèce est reconnue, sa page naît (fiche, bloc, découverte).
 * V4-77 : les secrets du sac, une lecture.
 */

export interface RecolteDuTour {
  /** `null` : la phrase cherchait là où il n'y a rien à cueillir ; le temps n'est pas compté. */
  heure: {
    visee: Visee;
    /** V4-98 : la contrée fouillée, dont les signes se voient. */
    contree: string;
    total: number;
    eauL: number;
    trouvailles: TrouvailleVue[];
    /** Les pages d'espèces déjà lues, pour écrire celles du jour sans les relire. */
    especes: BlocsDEspece;
    prelevements: PrelevementGarde[] | null;
    /** V4-99 : les pieds altérés pris, avec celui de l'heure ; `null` : rien de neuf à retenir. */
    pieds: PiedPris[] | null;
  } | null;
  fait: string;
}

/** V4-315 : l'heure de cueillette, sa ligne chiffrée et ce que la plume en raconte. Une plante inconnue n'y est que comptée (règle 5). */
export function cueilletteDite(p: Parameters<typeof phraseDeRecolte>[0]): string {
  const connues = p.trouvailles.filter((t) => t.known && !t.sign).map((t) => t.nom.charAt(0).toLowerCase() + t.nom.slice(1));
  if (connues.length === 0 && p.eauL > 0 && p.visee !== "eau") connues.push("de l'eau");
  const nom = connues.length > 3 ? `${connues.slice(0, 3).join(", ")} et d'autres` : connues.join(", ");
  const reussite = p.trouvailles.length > 0 || p.eauL > 0;
  const quantite = p.trouvailles.filter((t) => !t.known || t.sign).length;
  return dire({ sorte: "cueillette", moyen: { cle: p.visee, nom }, issue: reussite ? "reussite" : "echec", ...(quantite > 0 ? { mesures: { quantite } } : {}), texte: phraseDeRecolte(p) });
}

/** Où l'on est, pour la nature : la contrée, son terrain, et les réglages de la partie. */
export interface PaysDuTour {
  contree: Contree;
  terrain: TravelTerrain;
  reglages: ReturnType<typeof parseTableSettings>;
  graineDuMonde: number;
  /** V4-99 : la carte du monde gardée en mémoire ; `null` sans carte, donc sans magie. */
  marches: MarchesGardes | null;
}

/** La ville de la carte dont dépend l'endroit : la plus proche en route, sinon celle de la scène ou d'un lieu parent. */
export function contreeDeLaScene(scene: SceneState, marches: Pick<MarchesGardes, "siteDeLaPage"> | null, liens: Parameters<typeof placeChain>[1]): string | null {
  const troncon = scene.voyage?.troncons[scene.voyage.index];
  if (scene.voyage && troncon) return siteDuTroncon(troncon, scene.voyage.kmFaits);
  const parente = placeChain(scene.locationId, liens).map((id) => marches?.siteDeLaPage.get(id)).find((id) => id !== undefined);
  return villeDeLaScene(scene) ?? parente ?? scene.alentour?.siteId ?? null;
}

/**
 * V4-76, V4-78 — la contrée du tour, ou `"pas_ici"` : dedans, en pleine ville,
 * en mer. Coût : la version de la carte (gardée en mémoire), les réglages, et
 * hors d'un voyage les lieux parents.
 */
export async function paysDuTour(supabase: TypedClient, p: { scene: SceneState; texte: string; worldId: string; campaignId: string; contexte: WeatherContext; motsDuLieu: string }): Promise<PaysDuTour | "pas_ici"> {
  const troncon = p.scene.voyage?.troncons[p.scene.voyage.index];
  if (troncon?.kind === "sea") return "pas_ici";
  const dehors = p.scene.voyage !== undefined || exposureHere({ roomBlocks: p.contexte.roomBlocks, roomName: pieceCourante(p.scene), buildingHint: p.contexte.buildingHint }) !== "indoor";
  // La phrase qui sort du lieu suffit : « je vais dans les bois cueillir des baies », depuis la ville.
  const sortParLaPhrase = ditLaNature(p.texte);
  if (!dehors && !sortParLaPhrase) return "pas_ici";

  const [marches, reglagesBruts, liens] = await Promise.all([
    marchesDe(supabase, p.worldId),
    getCampaignTableSettingsRaw(supabase, p.campaignId),
    troncon ? Promise.resolve([]) : listPartOfRelationsForWorld(supabase, p.worldId),
  ]);
  if (!troncon && !sortParLaPhrase) {
    // En ville : la page d'une ville, une de ses rues, un de ses bâtiments, ou un lieu qui en dépend sans être un lieu de nature.
    const vie = p.scene.life && p.scene.life.locationId === p.scene.locationId;
    const pageDeVille = marches?.siteDeLaPage.has(p.scene.locationId) === true;
    if (pageDeVille || vie || p.scene.street || (p.contexte.biome !== null && !ditLaNature(p.motsDuLieu))) return "pas_ici";
  }

  const reglages = parseTableSettings(reglagesBruts);
  const siteId = contreeDeLaScene(p.scene, marches, liens);
  const site: WorldSite | undefined = marches?.world.sites.find((s) => s.id === siteId);
  const terrainDeRoute = troncon?.terrain ?? null;
  const relief = terrainDeRoute ? reliefDuTroncon(terrainDeRoute, site) : undefined;
  const contree = site
    ? contreeDuSite(site, { graineDePartie: reglages.world_seed, histoire: natureDuPresent(marches?.history, site.id), terre: terreDuPresent(marches?.history, site.id), ...(relief ? { relief } : {}) })
    : contreeDuCiel(siteId ?? p.scene.locationId, p.contexte, relief ?? []);
  return { contree: avecSesBetesPerdues(contree, marches?.world), terrain: terrainDeRoute ?? terrainDeLaContree(contree), reglages, graineDuMonde: marches?.world.seed ?? 0, marches };
}

export async function tenterUneRecolte(
  supabase: TypedClient,
  p: {
    scene: SceneState;
    texte: string;
    worldId: string;
    campaignId: string;
    /** La météo du lieu, déjà lue pour les dangers du milieu. */
    contexte: WeatherContext;
    /** Le nom du lieu et de la pièce, lus avec elle. */
    motsDuLieu: string;
    jetDeSurvie: () => number;
    modSagesse: number;
    /** V4-77 : le test de Nature de l'heure (avec le matériel d'herboriste s'il est au sac), et le pays d'origine. */
    nature: { jet: () => { total: number; materiel: boolean }; origine: Biome | null };
    /** V4-99 : le test d'Intelligence (Arcanes) devant un pied altéré ; lancé seulement s'il y en a un. */
    arcanes: () => number;
  }
): Promise<RecolteDuTour | null> {
  const visee = viseeDeRecolte(p.texte);
  if (!visee || p.scene.activeCombatId) return null;
  if (p.scene.voyage?.troncons[p.scene.voyage.index]?.kind === "sea") return null;
  const pays = await paysDuTour(supabase, p);
  if (pays === "pas_ici") return gesteDeRecolte(p.texte) ? { heure: null, fait: dire({ sorte: "rien_a_cueillir_ici" }) } : null;
  const { contree, terrain, reglages } = pays;

  // Les dés sont lancés dans tous les cas : un lieu vide se joue comme un autre.
  const total = p.jetDeSurvie();
  const apport = apportDeCueillette(serverRng.nextInt(6) + 1, serverRng.nextInt(6) + 1, p.modSagesse);
  if (visee === "eau") {
    const eauL = total >= TERRAIN_RULES[terrain].foragingDc ? apport.eauL : 0;
    return { heure: { visee, contree: contree.id, total, eauL, trouvailles: [], especes: [], prelevements: null, pieds: null }, fait: cueilletteDite({ visee, total, trouvailles: [], eauL }) };
  }
  const gardes = p.scene.prelevements ?? [];
  const date = dateDeNature(p.scene.time.day, p.contexte.calendar, contree.climat.latitude);
  const recolte = recolter({ contree, date, terrain, visee, pression: pressionDeLaContree(gardes, contree.id, date), dejaPris: (f) => prisesDuJour(gardes, contree.id, f, date.jour), total, apport });
  const especes = recolte ? await blocsDEspece(supabase, p.worldId) : [];
  // V4-37 donnera sa langue au peuple du lieu ; d'ici là, le vrai nom.
  const nommer = (espece: string, nomReel: string) => nomsDeLEspece({ graine: reglages.world_seed || pays.graineDuMonde, espece, nomReel, langue: null, reglage: reglages.solo_nature_names }).nom;
  const vues = recolte ? voirLesTrouvailles(recolte.trouvailles, { ...p.nature.jet(), connues: especesConnues(especes), origine: p.nature.origine }, nommer) : [];
  // V4-99 : dans une terre marquée, l'un de ces pieds est peut-être altéré.
  const pieds = p.scene.piedsAlteres ?? [];
  const pied =
    recolte && pays.marches
      ? chercherUnPied({
          graineDuMonde: pays.graineDuMonde, graineDeLaPartie: contree.graineMeteo, contree: contree.id, empreinte: empreinteDuJour(pays.marches, contree.id, date.jour, p.contexte.calendar),
          jour: date.jour, joursParAn: date.joursParAn, pieds, trouvailles: recolte.trouvailles, reconnues: especesReconnues(vues),
        })
      : null;
  const trouvailles = pied ? ajouterLePied(vues, pied, { arcanes: p.arcanes, dejaSue: alterationsConnues(especes).has(pied.key) }, nommer) : vues;
  // Chercher sa pitance rapporte aussi de l'eau, comme avant (SRD) ; ramasser du bois ou des simples, non.
  const eauL = recolte && recolte.famille !== "wood" && recolte.famille !== "herbs" ? apport.eauL : 0;
  return {
    heure: { visee, contree: contree.id, total, eauL, trouvailles, especes, prelevements: recolte ? noterUnPrelevement(gardes, { contree: contree.id, famille: recolte.famille, quantite: 1, date }) : null, pieds: pied ? noterUnPied(pieds, contree.id, date.jour, date.joursParAn) : null },
    fait: cueilletteDite({ visee, total, trouvailles, eauL }),
  };
}

/**
 * Range la récolte : ce qui manque à la journée se mange sur place, le reste
 * va au sac, et les pages s'écrivent. « Annuler ce tour » rend le sac et la
 * pression ; ce qu'on a appris reste, comme un prix ou un visage (ADR 0186).
 */
export async function rangerLaRecolte(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; entityId: string; userId: string; scene: SceneState; calendrier: WeatherContext["calendar"]; trouvailles: readonly TrouvailleVue[]; especes: BlocsDEspece; mange: ReadonlyMap<string, number> }
): Promise<string[]> {
  const trouvailles = p.trouvailles.map((t) => ({ ...t, frais: fraisJusquA(t.family, p.scene.time.day) }));
  const repas = mangerLesTrouvailles(trouvailles, p.mange, p.scene.locationId);
  const faits: string[] = [];
  const mangees = [...p.mange.values()].reduce((s, n) => s + n, 0);
  if (mangees > 0) faits.push(dire({ sorte: "mange_sur_place", mesures: { quantite: mangees } }));
  // Les pages d'abord : ce qu'un sosie avalé apprendra corrige ce qu'on vient d'y écrire.
  await ecrireLesPages(supabase, p);
  faits.push(...(await rangerLesTrouvailles(supabase, { ...p, repas })));
  return faits;
}
