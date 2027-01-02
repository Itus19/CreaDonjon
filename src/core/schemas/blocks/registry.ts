import { z } from "zod";
import { zBlockDisplay } from "./envelope";
import { zTextBlockData } from "./text";
import { zInfoboxBlockData } from "./infobox";
import { zImageBlockData } from "./image";
import { zCustomTableBlockData } from "./customTable";
import { zNoteTreeBlockData } from "./noteTree";
import { zCharacterBlockData } from "./character";
import { zInventoryBlockData } from "./inventory";
import { zSpellcastingBlockData } from "./spellcasting";
import { zResourcesBlockData } from "./resources";
import { zStatblockBlockData } from "./statblock";
import { zRandomTableBlockData } from "./randomTable";
import { zGeneratorBlockData } from "./generator";
import { zMusicBlockData } from "./music";
import { zGenealogyBlockData } from "./genealogy";
import { zQuestBlockData } from "./quest";
import { zPersonalityBlockData } from "./personality";
import { zRelationshipBlockData } from "./relationship";
import { zWorldviewBlockData } from "./worldview";
import { zRelationsGraphBlockData } from "./relationsGraph";
import { zTimelineBlockData } from "./timeline";
import { zMapBlockData, DEFAULT_MAP_BLOCK_DATA } from "./map";
import { zSessionJournalMetaBlockData } from "./sessionJournalMeta";
import { zEquippableBlockData, DEFAULT_EQUIPPABLE_BLOCK_DATA } from "./equippable";
import { zPriceListBlockData, DEFAULT_PRICE_LIST_BLOCK_DATA } from "./priceList";
import { zKnownPricesBlockData, DEFAULT_KNOWN_PRICES_BLOCK_DATA } from "./knownPrices";
import { zLanguageBlockData, DEFAULT_LANGUAGE_BLOCK_DATA } from "./language";
import { zPlaceFindsBlockData, zSpeciesBlockData, DEFAULT_PLACE_FINDS_BLOCK_DATA, DEFAULT_SPECIES_BLOCK_DATA } from "./nature";
import { zSettlementBlockData } from "./settlement";
import { DEFAULT_REGIME_BLOCK_DATA, zRegimeBlockData } from "./regime";
import { DEFAULT_SPACE_PLAN_BLOCK_DATA, zSpacePlanBlockData } from "./spacePlan";
import { DEFAULT_INTRIGUE_BLOCK_DATA, zIntrigueBlockData } from "./intrigue";
import { DEFAULT_THREAT_BLOCK_DATA, zThreatBlockData } from "./threat";
import { DEFAULT_WRONGS_BLOCK_DATA, zWrongsBlockData } from "./wrongs";
import { zGeneratedWorldBlockData, DEFAULT_GENERATED_WORLD_BLOCK_DATA } from "./generatedWorld";
import { zMapGeometryBlockData, DEFAULT_MAP_GEOMETRY_BLOCK_DATA } from "./mapGeometry";
import { zWorldPagesBlockData, DEFAULT_WORLD_PAGES_BLOCK_DATA, zWorldSeasonBlockData, DEFAULT_WORLD_SEASON_BLOCK_DATA } from "./mondeRange";
import { zRoomsBlockData, DEFAULT_ROOMS_BLOCK_DATA } from "./rooms";
import { zTrapsBlockData, DEFAULT_TRAPS_BLOCK_DATA } from "./traps";
import { zPlaceTraitsBlockData, DEFAULT_PLACE_TRAITS_BLOCK_DATA } from "./placeTraits";
import { zDungeonBlockData, DEFAULT_DUNGEON_BLOCK_DATA } from "./dungeon";
import { zMapBackupBlockData, DEFAULT_MAP_BACKUP_BLOCK_DATA } from "./mapBackup";
import { zMapEditsBlockData, DEFAULT_MAP_EDITS_BLOCK_DATA } from "./mapEdits";
import { zWorldMagicBlockData, DEFAULT_WORLD_MAGIC_BLOCK_DATA } from "./worldMagic";
import { PERSONALITY_POLE_KEYS, WORLDVIEW_POLE_KEYS } from "@/src/core/psyche/keys";

/**
 * Catalogue des blocs de wiki (specs/wiki-blocs.md §1, docs/SCHEMA.md §7).
 * V0 : text, infobox, image, custom_table (`text` ex-`description` et
 * `image` ex-`gallery`, renommes en V0-06e). V1 (V1-B2) : character,
 * inventory, spellcasting, resources, statblock. V1-E1 : random_table
 * (specs/outils-mj.md §2) — attache entite seulement pour l'instant,
 * l'attache ruleset (bibliotheque partagee) reste a ouvrir avec son propre
 * cas concret (regle des trois, meme decision que V1-D4 pour weapon).
 * V1-E2 : generator (specs/outils-mj.md §3) — trois emplois concrets
 * (noms, rumeurs, butin), pas la recette complete a `rule_query`/promotion
 * en entite de la spec (V2, cf. src/core/generators/types.ts).
 * Pas de bloc `encounter` : le generateur de rencontres (V1-E3) est un
 * outil d'ecran MJ autonome (table `campaign_encounters`), jamais attache
 * a une fiche — decision explicite de l'utilisateur, revenant sur le plan
 * initial de docs/SCHEMA.md qui le prevoyait en bloc V2.
 * V2-G3 : music — jamais de fichier audio heberge par nous, une "station"
 * est un bloc nomme portant une liste de liens Spotify/SoundCloud/YouTube
 * (`src/core/music/embedUrl.ts` valide le domaine et traduit chaque lien
 * en URL d'integration). Le nom de la station est choisi par la personne
 * elle-meme (le `display.label` du bloc, comme tout bloc) — jamais une
 * categorie ou une marque de franchise fournie par l'application.
 * V2-H3 : genealogy — arbre genealogique derive de `relations`, jamais
 * stocke lui-meme (specs/wiki-blocs.md §2). Pas de bloc `relationships`
 * (liste simple) separe : cette information est deja affichee sans
 * condition en tete de fiche (`RelationsChips.tsx`/`PublicRelations.tsx`,
 * V2-G11), un bloc dedie ne ferait que la dupliquer.
 * V2-H4 : quest — cocher un objectif est un fait de partie, pas une simple
 * edition redactionnelle : passe par sa propre route
 * (`app/api/blocks/[blockId]/quest-objective`), qui ecrit aussi un
 * `session_event` (kind `world_update`, meme convention que
 * `runtimeState.ts`) si une session de campagne est ouverte pour le monde.
 * V2.1-2 : note_tree — cahier de notes MJ/joueuse (arbre de pages et de
 * fiches epinglees), un seul bloc par entite `notes` (`src/server/services/
 * notebook.ts`) — jamais attachable via "+ Bloc" sur une fiche de wiki
 * normale (`EntityBlocks.tsx` ne le liste pas), cree directement par cette
 * entite systeme comme `text` l'etait pour l'ancien textarea de notes.
 * `session_log` retire au meme ticket (retour utilisateur : l'outil de
 * notes remplace ce besoin) — `sessions.summary` reste la seule source de
 * verite pour le Livre de seance (V2.1-3), inchangee par ce retrait.
 * V2-H1 : personality — temperament d'une entite, portee entite (pas
 * campagne, docs/adr/0013-tables-psyche-pnj.md). Les valeurs de `poles`
 * changent uniquement via `POST /api/blocks/[id]/personality-event`
 * (journalise dans `personality_events` ET applique le delta), jamais par
 * le PATCH generique des blocs.
 * V2-H1 : relationship — un bloc par relation, mais ne stocke PAS les
 * valeurs d'axes : elles vivent dans `entity_attitudes`/`attitude_events`,
 * portee CAMPAGNE (contrairement a `personality`). Le bloc ne porte que le
 * structurel (cible, `knownAs`, `historyVisible`) ; les axes se lisent/
 * s'ecrivent via `src/server/services/psyche.ts` (memes fonctions que
 * `personality`, pattern partage, portee differente).
 * V2-H1 : worldview — convictions morales/politiques, meme portee que
 * `personality` (l'entite seule). Partage le meme journal
 * (`personality_events`) plutot qu'une nouvelle table : filtre par cles
 * de poles a l'affichage, jamais un evenement mal range.
 * V2-H1 : relations_graph — graphe auto-organise des vraies relations de
 * l'entite (n'importe quel type, contrairement a `genealogy`). Fourche
 * tranchee avec l'utilisateur : ce qu'il decrivait pour "worldview"
 * (survol des liens, degre configurable, masquage coordonne) n'a de sens
 * que sur un vrai graphe de relations, jamais sur des poles abstraits —
 * devient ce bloc separe plutot qu'une fonctionnalite de `worldview`.
 * V2-H2 : timeline — entrees en ligne d'une chronologie, attachable a
 * n'importe quelle entite, plusieurs fois (specs/wiki-blocs.md §7). Chaque
 * entree porte toujours sa propre date complete ; `ref` (vers une entite
 * `event` promue) ne sert qu'a la navigation, jamais de source de date —
 * simplification actee avec l'utilisateur par rapport a la requete
 * `scope.query` par tags de la spec, remplacee par la vue generale du
 * monde qui agrege directement les entrees de tous les blocs `timeline`.
 * Lot I : map — attachable a n'importe quelle entite (pas seulement
 * `location`, retour utilisateur), propriétaire OU référent d'une image
 * (ADR 0017). Punaises/zones/couches (phases C/D/E) vivent dans des tables
 * dediees, jamais dans ce JSON — elles ont besoin de leur propre
 * visibilite RLS, qu'un sous-champ ne peut pas porter.
 * V2.1-3 (suite) : session_journal_meta — les quatre champs fixes d'une
 * entree du Livre de sessions (date ingame, autrice, date IRL de
 * redaction, seance reelle). Jamais dans "+ Ajouter un bloc"
 * (EntityBlocks.tsx l'exclut explicitement), pose une seule fois par
 * `assignJournalEntry` (V3.1-150).
 * AG-19 (ADR 0107) : equippable — « Objet équipable », ce qu'un artéfact
 * fait à la fiche de qui le porte (modificateurs, sorts accordés, actions à
 * charges), lu par `effetsDeLObjet` quand l'objet est dans un sac.
 * V3.2-9 (ADR 0110) : price_list — « Carte et tarifs » d'un lieu, la liste
 * fermée de ce qu'on y achète et à quel prix, tirée une fois par le
 * générateur Taverne puis figée (`src/core/rules/priceList.ts`).
 * V3.2-19 : rooms — « Pièces » d'un lieu, les espaces d'un bâtiment avec
 * leur description ; la narration solo y entre, et une pièce inventée par
 * l'IA puis contrôlée par le moteur s'y ajoute (`src/core/rules/rooms.ts`).
 * G-3 (ADR 0109) : settlement — « Ville », une ville décrite par ses
 * agrégats (population, rang, richesse, biome, peuples, métiers) et une
 * graine ; les habitants se tirent à la découverte (`src/core/worldgen`).
 * V3.2-33 : regime — « Régime », les agrégats sociopolitiques d'une ville
 * (stabilité, emprise, légitimité…) et ses groupes d'intérêt. Toujours
 * réservé au MJ (`GM_ONLY_BLOCK_TYPES`).
 * V3.2-109 : intrigue — « Intrigue », l'état d'une intrigue née (ADR 0127),
 * posé par le moteur, toujours réservé au MJ. Jamais dans la palette.
 * G-7b (ADR 0109) : generated_world — « Monde généré », toute la carte d'un
 * monde créé depuis Azgaar, posée sur la frise du monde, réservée au MJ ;
 * ses villes naissent à la découverte. Jamais dans la palette.
 * V4-285 (ADR 0215) : world_pages — « Pages du monde », ce qui a déjà sa page
 * (villes, routes, figures…), et world_season — « Saison du monde », le présent de
 * l'histoire et l'instantané de la simulation : deux parties du monde généré,
 * écrites à leur rythme, posées à côté de lui. Toujours réservées au MJ. Jamais
 * dans la palette.
 * V3.2-124 (ADR 0132) : space_plan — « Plans des pièces », les retouches
 * des plans tirés à la demande (meuble déplacé, retiré, brisé ; objet posé),
 * posé par le moteur, toujours réservé au MJ. Jamais dans la palette.
 * V3.2-141 (ADR 0133) : map_geometry — « Géométrie de la carte », de quoi
 * dessiner la carte d'un monde créé depuis Azgaar, posée à côté du monde
 * généré. Toujours réservée au MJ (`GM_ONLY_BLOCK_TYPES`). Jamais dans la palette.
 * V4-96 : traps — « Pièges » d'un lieu, les pièges posés d'après les fiches
 * du SRD, leur pièce, leur objet et leur état. Toujours réservé au MJ ;
 * ce que la personne qui joue en sait vit dans ses facettes (`trap:`).
 * V4-359 : dungeon — « Donjon », ce que le MJ fixe d'un lieu d'aventure : sa
 * profondeur, son fond, l'énigme d'une porte. Toujours réservé au MJ.
 * V5-14 (ADR 0222) : map_edits — « Retouches de la carte », ce que le MJ change
 * au monde, à une contrée ou à une ville tirés. Sur la fiche de la frise et sur
 * les pages des villes, toujours réservé au MJ. Jamais dans la palette.
 * V5-78 : map_backup — « Carte d'avant », de quoi annuler le dernier réimport d'une
 * carte corrigée. À côté de la géométrie, toujours réservé au MJ. Jamais dans la palette.
 * V4-196 : place_traits — « Particularités du lieu » (autre plan, cercle de
 * téléportation), posé par les pastilles de l'en-tête d'une page de lieu,
 * jamais dans la palette ni dans la liste des blocs.
 * V4-196 : world_magic — « Magie du lieu », à la table, les objets et les
 * illusions que les sorts ont touchés dans ce lieu. Toujours réservé au MJ.
 * V4-235 : wrongs — « Torts », la mémoire des torts d'une ville (ADR 0184),
 * posée par le moteur, toujours réservée au MJ, jamais dans la palette ni
 * dans la liste des blocs.
 * V4-240 : threat — « Menace », l'état d'une menace née de l'histoire
 * (specs/intrigues.md §17), sur sa page réservée au MJ, comme wrongs.
 * V4-86 : known_prices — « Cours connus » d'une ville, ce que le personnage a
 * appris du prix des denrées là-bas et quand. Écrit par le moteur, lisible
 * par la personne qui joue, jamais dans la palette.
 * V4-76 : species — « Espèce », la page d'une plante ou d'une bête trouvée ;
 * place_finds — « Trouvailles », ce qu'on a pris dans un lieu. Écrits par le
 * moteur, lisibles par la personne qui joue, jamais dans la palette.
 * V4-382 : language — « Langue », la page d'une langue entendue, écrite et lue
 * de la même façon.
 */
export const BLOCK_TYPES = [
  "text",
  "infobox",
  "image",
  "custom_table",
  "character",
  "inventory",
  "spellcasting",
  "resources",
  "statblock",
  "random_table",
  "generator",
  "music",
  "genealogy",
  "quest",
  "note_tree",
  "personality",
  "relationship",
  "worldview",
  "relations_graph",
  "timeline",
  "map",
  "session_journal_meta",
  "equippable",
  "price_list",
  "rooms",
  "settlement",
  "regime",
  "generated_world",
  "intrigue",
  "space_plan",
  "map_geometry",
  "world_pages",
  "world_season",
  "traps",
  "place_traits",
  "world_magic",
  "wrongs",
  "threat",
  "known_prices",
  "species",
  "place_finds",
  "language",
  "dungeon",
  "map_edits",
  "map_backup",
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

/**
 * V3.2-33 — Les types de bloc toujours réservés au MJ, quoi qu'en dise la
 * requête : le régime d'une ville est un secret de MJ (specs/vie-du-monde.md
 * §15), les joueurs n'en perçoivent que des signes. La RLS fait le reste.
 */
export const GM_ONLY_BLOCK_TYPES: readonly BlockType[] = ["regime", "intrigue", "space_plan", "map_geometry", "world_pages", "world_season", "traps", "world_magic", "wrongs", "threat", "dungeon", "map_edits", "map_backup"];

/** La visibilité qu'un bloc reçoit vraiment : celle demandée, sauf pour un type réservé au MJ. */
export function imposedVisibility(
  blockType: string,
  requested: { visibilityLevel: string; visibilityScopeId: string | null }
): { visibilityLevel: string; visibilityScopeId: string | null } {
  return (GM_ONLY_BLOCK_TYPES as readonly string[]).includes(blockType) ? { visibilityLevel: "gm", visibilityScopeId: null } : requested;
}

export const DEFAULT_LAYOUT_BY_BLOCK_TYPE: Record<BlockType, BlockDisplayLayout> = {
  text: "prose",
  infobox: "key_values",
  image: "image",
  custom_table: "table",
  character: "character",
  inventory: "inventory",
  spellcasting: "spellcasting",
  resources: "resources",
  statblock: "statblock",
  random_table: "table",
  generator: "prose",
  music: "music",
  genealogy: "graph",
  quest: "quest",
  note_tree: "prose",
  personality: "poles",
  relationship: "poles",
  worldview: "poles",
  relations_graph: "graph",
  timeline: "timeline",
  map: "map",
  session_journal_meta: "key_values",
  equippable: "key_values",
  price_list: "table",
  known_prices: "table",
  species: "key_values",
  place_finds: "table",
  language: "key_values",
  rooms: "key_values",
  settlement: "key_values",
  regime: "key_values",
  generated_world: "key_values",
  map_geometry: "key_values",
  world_pages: "key_values",
  world_season: "key_values",
  intrigue: "key_values",
  space_plan: "key_values",
  traps: "key_values",
  dungeon: "key_values",
  map_edits: "key_values",
  map_backup: "key_values",
  place_traits: "key_values",
  world_magic: "key_values",
  wrongs: "key_values",
  threat: "key_values",
};
type BlockDisplayLayout = z.infer<typeof zBlockDisplay>["layout"];

const DATA_SCHEMA_BY_BLOCK_TYPE = {
  text: zTextBlockData,
  infobox: zInfoboxBlockData,
  image: zImageBlockData,
  custom_table: zCustomTableBlockData,
  character: zCharacterBlockData,
  inventory: zInventoryBlockData,
  spellcasting: zSpellcastingBlockData,
  resources: zResourcesBlockData,
  statblock: zStatblockBlockData,
  random_table: zRandomTableBlockData,
  generator: zGeneratorBlockData,
  music: zMusicBlockData,
  genealogy: zGenealogyBlockData,
  quest: zQuestBlockData,
  note_tree: zNoteTreeBlockData,
  personality: zPersonalityBlockData,
  relationship: zRelationshipBlockData,
  worldview: zWorldviewBlockData,
  relations_graph: zRelationsGraphBlockData,
  timeline: zTimelineBlockData,
  map: zMapBlockData,
  session_journal_meta: zSessionJournalMetaBlockData,
  equippable: zEquippableBlockData,
  price_list: zPriceListBlockData,
  known_prices: zKnownPricesBlockData,
  species: zSpeciesBlockData,
  place_finds: zPlaceFindsBlockData,
  language: zLanguageBlockData,
  rooms: zRoomsBlockData,
  settlement: zSettlementBlockData,
  regime: zRegimeBlockData,
  generated_world: zGeneratedWorldBlockData,
  map_geometry: zMapGeometryBlockData,
  world_pages: zWorldPagesBlockData,
  world_season: zWorldSeasonBlockData,
  intrigue: zIntrigueBlockData,
  space_plan: zSpacePlanBlockData,
  traps: zTrapsBlockData,
  dungeon: zDungeonBlockData,
  map_edits: zMapEditsBlockData,
  map_backup: zMapBackupBlockData,
  place_traits: zPlaceTraitsBlockData,
  world_magic: zWorldMagicBlockData,
  wrongs: zWrongsBlockData,
  threat: zThreatBlockData,
} satisfies Record<BlockType, z.ZodTypeAny>;

const DEFAULT_DATA_BY_BLOCK_TYPE: Record<BlockType, unknown> = {
  text: { __v: 1, segments: [], dropCap: false },
  infobox: { __v: 1, entries: [] },
  image: {
    __v: 1,
    url: "",
    caption: "",
    wrapMode: "intercalate",
    align: "center",
    sizePct: 100,
    useAsWikiBackground: false,
    backgroundBlurPx: 20,
    fadeMs: 600,
  },
  custom_table: { __v: 1, columns: [], rows: [] },
  random_table: {
    __v: 1,
    key: "nouvelle-table",
    die: "d20",
    entries: [{ range: { min: 1, max: 20 }, weight: 20, text: "Nouveau résultat" }],
    unique_draws: false,
  },
  generator: {
    __v: 1,
    slots: [{ key: "resultat", table: "nouvelle-table" }],
    template: "{resultat}",
  },
  character: {
    __v: 1,
    species: null,
    background: null,
    classes: [],
    abilities: { method: "standard_array", base: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } },
    choices: {},
    hp_method: "fixed",
    portrait_asset_id: null,
    gender: "unspecified",
    pronouns: { sets: [] },
  },
  inventory: { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } },
  spellcasting: { __v: 1, sources: [], known: [], prepared: [], slot_override: null },
  resources: { __v: 1, trackers: [] },
  statblock: {
    __v: 1,
    size: "Moyenne",
    creature_type: "humanoïde",
    ac: { value: 10 },
    hp: { value: 4 },
    speed: "9 m",
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    traits: [],
    actions: [],
    reactions: [],
    legendary_actions: [],
  },
  music: { __v: 1, tracks: [], autoplayOnVisit: false, fadeInMs: 1500, fadeOutMs: 1500, loop: false },
  genealogy: { __v: 1, rootEntityId: null, depthUp: 2, depthDown: 2 },
  quest: { __v: 1, state: "not_started", giver: null, objectives: [], rewards: [], prerequisites: [] },
  note_tree: { __v: 1, items: [] },
  personality: {
    __v: 1,
    poles: PERSONALITY_POLE_KEYS.map((key) => ({ key, value: 0 })),
    priority: [],
    aspirations: [],
    motive: null,
    interests: [],
    intimacy: null,
    lines: [],
    limits: [],
    baseline: { trust: 0, affinity: 0, respect: 0, fear: 0 },
    speech: { register: "", tics: [], voice: null },
  },
  relationship: { __v: 1, target: null, knownAs: "", historyVisible: 20 },
  worldview: { __v: 1, poles: WORLDVIEW_POLE_KEYS.map((key) => ({ key, value: 0 })), priority: [] },
  relations_graph: { __v: 1, rootEntityId: null, degreesVisible: 1 },
  timeline: { __v: 1, entries: [], groupBy: "none" },
  map: DEFAULT_MAP_BLOCK_DATA,
  session_journal_meta: {
    __v: 1,
    ingameDate: { year: 0, month: 1, day: 1, precision: "day", end: null, label: null },
    writtenBy: null,
    writtenAt: null,
    realSession: null,
  },
  equippable: DEFAULT_EQUIPPABLE_BLOCK_DATA,
  price_list: DEFAULT_PRICE_LIST_BLOCK_DATA,
  known_prices: DEFAULT_KNOWN_PRICES_BLOCK_DATA,
  species: DEFAULT_SPECIES_BLOCK_DATA,
  place_finds: DEFAULT_PLACE_FINDS_BLOCK_DATA,
  language: DEFAULT_LANGUAGE_BLOCK_DATA,
  rooms: DEFAULT_ROOMS_BLOCK_DATA,
  settlement: {
    __v: 1,
    seed: 0,
    population: 1000,
    zone: "bourg",
    wealth: "modeste",
    biome: "temperate_deciduous_forest",
    peoples: [],
    trades: [],
  },
  regime: DEFAULT_REGIME_BLOCK_DATA,
  generated_world: DEFAULT_GENERATED_WORLD_BLOCK_DATA,
  map_geometry: DEFAULT_MAP_GEOMETRY_BLOCK_DATA,
  world_pages: DEFAULT_WORLD_PAGES_BLOCK_DATA,
  world_season: DEFAULT_WORLD_SEASON_BLOCK_DATA,
  intrigue: DEFAULT_INTRIGUE_BLOCK_DATA,
  space_plan: DEFAULT_SPACE_PLAN_BLOCK_DATA,
  traps: DEFAULT_TRAPS_BLOCK_DATA,
  dungeon: DEFAULT_DUNGEON_BLOCK_DATA,
  map_edits: DEFAULT_MAP_EDITS_BLOCK_DATA,
  map_backup: DEFAULT_MAP_BACKUP_BLOCK_DATA,
  place_traits: DEFAULT_PLACE_TRAITS_BLOCK_DATA,
  world_magic: DEFAULT_WORLD_MAGIC_BLOCK_DATA,
  wrongs: DEFAULT_WRONGS_BLOCK_DATA,
  threat: DEFAULT_THREAT_BLOCK_DATA,
};

/**
 * `undefined` quand le type n'est pas au catalogue. La signature le DIT
 * plutot que de le cacher : un `block_type` venu de la base n'est qu'une
 * chaine, et le caster en `BlockType` faisait mentir le typage — jusqu'a ce
 * qu'un `.parse` de `undefined` fasse tomber la resolution de toute la
 * fiche sur un message incomprehensible (constate le 21 septembre 2026, sur
 * une surcharge `add_block` sans `block_type`).
 *
 * Un appelant qui doit TOLERER l'inconnu passe par `isBlockType` et ecarte
 * le bloc en le signalant. Un appelant pour qui l'inconnu est une faute
 * utilise `validateBlockData`, qui leve une erreur nommant le type.
 */
export function dataSchemaForBlockType(blockType: BlockType): z.ZodTypeAny | undefined {
  return DATA_SCHEMA_BY_BLOCK_TYPE[blockType];
}

/** Garde de type pour un `block_type` venu de la base ou d'un import (bloc de wiki). */
export function isBlockType(value: string): value is BlockType {
  return Object.prototype.hasOwnProperty.call(DATA_SCHEMA_BY_BLOCK_TYPE, value);
}

export function validateBlockData(blockType: BlockType, data: unknown) {
  const schema = dataSchemaForBlockType(blockType);
  if (!schema) throw new Error(`Type de bloc inconnu : "${blockType}".`);
  return schema.parse(data);
}

export function defaultBlockData(blockType: BlockType): unknown {
  return DEFAULT_DATA_BY_BLOCK_TYPE[blockType];
}

export function defaultBlockDisplay(blockType: BlockType, label: string) {
  return { label, layout: DEFAULT_LAYOUT_BY_BLOCK_TYPE[blockType] };
}
