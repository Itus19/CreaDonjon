import { REPONSES_DES_DIEUX, type ReponseDesDieux } from "../rules/reponseDesDieux";
import { z } from "zod";
import { zPlayStyle, type PlayStyle } from "../remote/feed";
import { GAME_SEED_NONE, isGameSeed } from "../worldgen/gameSeed";
import { DEFAULT_ROAD_DANGER, ROAD_DANGERS, type RoadDanger } from "../voyage/imprevus";
import { DEFAULT_DESTINY, DEFAULT_INTRIGUE_DENSITY, DESTINIES, INTRIGUE_DENSITIES, type Destiny, type IntrigueDensity } from "../intrigues/settings";
import { zSourcesChoisies, type SourcesChoisies } from "../rules/profil";
import { NAISSANCE_PAR_DEFAUT, zReglagesDeNaissance, type ReglagesDeNaissance } from "../rules/reglagesDeNaissance";
import { PALIERS_DE_VIE, type PalierDeVie } from "../rules/servicesSrd";
import { NATURE_NAMES, type NatureNames } from "../nature/reglages";
import { lireDevoilements, type Devoilement } from "@/src/core/rules/monstresDevoiles";
import { zHarmonisation, type Harmonisation } from "../rules/harmonisation";
import { DEFAULT_RECIT, mergeRecit, parseRecit, zRecitPatch, type RecitSettings } from "./recit";

/**
 * V3.1-108 (ADR 0036 §5, ADR 0043) — « Ce que les joueurs modifient
 * eux-memes » : les reglages de table d'une campagne (`campaigns.table_settings`).
 *
 * Six interrupteurs, un par champ de l'etat de jeu qu'une joueuse peut
 * changer a la main sur sa fiche. Ils ne concernent que les gestes manuels :
 * le moteur (repos, resolution) ecrit ces memes champs sans les consulter.
 * Le MJ n'est jamais concerne.
 */
export const PLAYER_EDITABLE_FIELDS = ["conditions", "inspiration", "hp", "currency", "spell_slots", "hit_dice"] as const;
export type PlayerEditableField = (typeof PLAYER_EDITABLE_FIELDS)[number];

export interface CampaignTableSettings {
  inspiration_max: number;
  /**
   * ADR 0103 — la façon de jouer : à table, à distance, ou les deux. Elle ne
   * règle que ce que l'app montre. Absente du schéma d'écriture ci-dessous :
   * elle ne change que par sa route à elle, avec confirmation, jamais au
   * passage d'un autre réglage.
   */
  play_style: PlayStyle;
  /**
   * AG-10 — la campagne se sert du niveau de visibilité « Joueurs ». Coupé,
   * l'interface ne le propose plus (le contenu déjà « Joueurs » le garde) ;
   * rien ne change côté base ni filtrage.
   */
  players_level: boolean;
  player_can_edit: Record<PlayerEditableField, boolean>;
  /**
   * AG-14 — les PJ « en réserve » (identifiants d'entité) : un PJ invité qui
   * n'est pas toujours là. Rien n'est supprimé : l'outil Table replie leur
   * carte et « Toute la table » ne les coche plus d'office.
   */
  reserve: string[];
  /**
   * V3.2-20 — le solo montre-t-il le DD (ou la CA) et l'issue d'un jet ?
   * Coupé par défaut (décision de l'auteur, 25 novembre) : c'est le récit qui
   * dit si l'on a réussi. Ce n'est que de l'affichage : le moteur calcule
   * toujours l'issue et la donne au narrateur (règle absolue 8).
   */
  solo_show_outcome: boolean;
  /** V3.2-5 : comment la narration solo s'adresse à la table, son registre, les scènes intimes (`recit.ts`). */
  recit: RecitSettings;
  /**
   * V3.2-91 — la mort est définitive : l'écran de fin ne propose plus de
   * revenir avant le coup fatal. Coupée par défaut (décision de l'auteur,
   * 28 novembre : revenir reste permis).
   */
  solo_permadeath: boolean;
  /** V3.2-106 — la faim et la soif comptent (règles SRD). Coupées par défaut. */
  solo_hunger_thirst: boolean;
  /**
   * V3.2-222 — les composantes coûteuses comptent : un sort qui demande un
   * objet chiffré (« un diamant de 50 po ») exige cet objet dans l'inventaire,
   * et le retire s'il est consumé. Coupé par défaut (décision de l'auteur,
   * 7 décembre). Mains et bouche libres sont toujours vérifiées.
   */
  solo_costly_components: boolean;
  /** V4-97 — le train de vie du personnage (SRD), payé toutes les sept nuits ; `null` : rien n'est compté. Coupé par défaut, comme la faim et la soif. */
  solo_lifestyle: PalierDeVie | null;
  /** V3.2-113 — combien d'intrigues tournent dans chaque ville (specs/intrigues.md §7). Ordinaire par défaut. */
  solo_intrigue_density: IntrigueDensity;
  /** V3.2-113 — à quel point le monde tourne autour du personnage ; ne touche jamais aux dés. Remarquable par défaut. */
  solo_destiny: Destiny;
  /** V3.2-226 (ADR 0139) — la fréquence des imprévus sur la route et des nuits dehors ; le monde donne le taux, ce réglage le multiplie. Normal par défaut. */
  solo_road_danger: RoadDanger;
  /** V4-76 — les plantes et les bêtes sous le nom de ce monde (défaut) ou sous leur vrai nom. Sans langue de nommage (V4-37), les deux donnent le vrai nom. */
  solo_nature_names: NatureNames;
  /**
   * V3.2-90 — la graine du monde de cette partie (`src/core/worldgen/gameSeed.ts`).
   * `0` : aucune (une partie d'avant ce ticket, ou une campagne de table), et
   * les tirages restent ceux d'avant. Absente du schéma d'écriture : elle se
   * pose à la création de la partie et ne change plus, sinon les PNJ déjà
   * rencontrés changeraient de fiche.
   */
  world_seed: number;
  /**
   * V3.2-89 (ADR 0126) — le monde dont celui de cette partie solo est la
   * copie ; `null` pour un monde qui n'est la copie d'aucun. Une trace, sans
   * propagation : un changement du monde source ne descend jamais dans la
   * partie. Absente du schéma d'écriture, comme la graine.
   */
  source_world_id: string | null;
  /**
   * V3.2-239 (ADR 0140) — la version de la dernière sauvegarde reprise dans
   * cette base : l'en-tête des sauvegardes suivantes la porte comme « version
   * dont elle part ». `null` : partie née ici. Écrite par l'import seul,
   * absente du schéma d'écriture, comme la graine.
   */
  save_base: { turn: number; head: string | null } | null;
  /**
   * V5-74 — quand cette partie en ligne est descendue sur une machine ; `null` :
   * jamais. Écrite par la descente seule, hors du fichier de sauvegarde.
   */
  descendue: string | null;
  /**
   * V4-416 (ADR 0219) — la source des domaines (les règles, le monde, ou rien)
   * quand elle s'écarte de ce que joue une partie d'avant ; `null` : aucun
   * écart. Se lit par `sourcesDeLaPartie`. Posée à la création et absente du
   * schéma d'écriture : les langues et les prix, qui changent en jeu, suivent
   * leur propre réglage.
   */
  sources: SourcesChoisies | null;
  /** V5-37 — ce que la création fixe pour toute entité sans classe (`reglagesDeNaissance.ts`) ; absent du schéma d'écriture, comme les sources. */
  birth: ReglagesDeNaissance;
  /**
   * V4-174 : le MJ montre le plan du combat aux joueuses du jeu à distance.
   * Coupé par défaut ; ne vaut que pour la façon de jouer « à distance » (à la
   * table, le plan est toujours visible). Voir `planVisibleAuxJoueuses`.
   */
  remote_plan_shown: boolean;
  /**
   * V4-170 (ADR 0177) : à la table, une joueuse finit son tour depuis son
   * écran. Permis par défaut ; le MJ le coupe dans Règles actives, et
   * `public.end_own_turn` refuse alors la demande.
   */
  player_can_end_turn: boolean;
  /** V5-51 : combien d'objets se lient et en combien de temps ; `null` : le défaut des règles (`harmonisationDeLaPartie`). */
  harmonisation: Harmonisation | null;
  /** V5-28 : dans des règles sans classes, l'âge use le corps et finit par tuer (`vieillir.ts`) ; sans effet avec des classes. */
  aging: boolean;
  /** V5-34 : les dieux répondent aux prières, seulement en terre sacrée ou dans un lieu de culte (`distant`), ou jamais (`silent`) ; sans effet avec des classes. */
  gods: ReponseDesDieux;
  /** V5-62 : ce que la table voit de chaque monstre (clé de la fiche) ; absent : caché. */
  monstres_devoiles: Record<string, Devoilement>;
}

/** Decides par l'auteur le 4 octobre : etats et inspiration au MJ, le reste a la joueuse. */
export const DEFAULT_TABLE_SETTINGS: CampaignTableSettings = {
  inspiration_max: 1,
  play_style: "table",
  players_level: true,
  player_can_edit: { conditions: false, inspiration: false, hp: true, currency: true, spell_slots: true, hit_dice: true },
  reserve: [],
  recit: DEFAULT_RECIT,
  solo_show_outcome: false,
  solo_permadeath: false,
  solo_hunger_thirst: false,
  solo_costly_components: false,
  solo_lifestyle: null,
  solo_road_danger: DEFAULT_ROAD_DANGER,
  solo_nature_names: "world",
  solo_intrigue_density: DEFAULT_INTRIGUE_DENSITY,
  solo_destiny: DEFAULT_DESTINY,
  world_seed: GAME_SEED_NONE,
  source_world_id: null,
  save_base: null,
  descendue: null,
  sources: null,
  birth: NAISSANCE_PAR_DEFAUT,
  remote_plan_shown: false,
  player_can_end_turn: true,
  harmonisation: null,
  aging: true,
  gods: "answer",
  monstres_devoiles: {},
};

/** Une campagne compte quelques PJ : la borne protège seulement la colonne d'une écriture démesurée. */
const RESERVE_MAX = 50;

/** Schema d'ECRITURE : partiel (un reglage a la fois), strict (aucune cle inconnue), bornes. */
export const zCampaignTableSettings = z
  .object({
    inspiration_max: z.number().int().min(1).max(5).optional(),
    players_level: z.boolean().optional(),
    player_can_edit: z
      .object(Object.fromEntries(PLAYER_EDITABLE_FIELDS.map((f) => [f, z.boolean().optional()])) as Record<PlayerEditableField, z.ZodOptional<z.ZodBoolean>>)
      .strict()
      .optional(),
    /** AG-14 : la liste entière, écrite d'un bloc. */
    reserve: z.array(z.string().uuid()).max(RESERVE_MAX).optional(),
    /** V3.2-20 : DD et issue des jets, visibles ou non dans le solo. */
    solo_show_outcome: z.boolean().optional(),
    /** V4-174 : montrer le plan du combat aux joueuses à distance. */
    remote_plan_shown: z.boolean().optional(),
    /** V4-170 : les joueuses finissent leur tour depuis leur écran. */
    player_can_end_turn: z.boolean().optional(),
    /** V3.2-5 : le réglage « Récit », champ par champ. */
    recit: zRecitPatch.optional(),
    /** V3.2-91 / 105 : la mort définitive, réglable en cours de partie. */
    solo_permadeath: z.boolean().optional(),
    /** V3.2-106 : la faim et la soif, réglables en cours de partie. */
    solo_hunger_thirst: z.boolean().optional(),
    /** V3.2-222 : les composantes coûteuses, réglables en cours de partie. */
    solo_costly_components: z.boolean().optional(),
    /** V4-97 : le train de vie, réglable en cours de partie ; `null` le coupe. */
    solo_lifestyle: z.enum(PALIERS_DE_VIE).nullable().optional(),
    /** V3.2-113 : densité d'intrigues et destinée, réglables en cours de partie ; valent pour l'avenir. */
    solo_intrigue_density: z.enum(INTRIGUE_DENSITIES).optional(),
    solo_road_danger: z.enum(ROAD_DANGERS).optional(),
    /** V4-76 : le nom des plantes et des bêtes, réglable en cours de partie. */
    solo_nature_names: z.enum(NATURE_NAMES).optional(),
    solo_destiny: z.enum(DESTINIES).optional(),
    /** V5-51 : l'harmonisation, réglable en cours de partie ; `null` revient au défaut des règles. */
    harmonisation: zHarmonisation.nullable().optional(),
    /** V5-28 : la vieillesse, réglable en cours de partie ; vaut pour les années à venir. */
    aging: z.boolean().optional(),
    /** V5-34 : les dieux, réglables en cours de partie ; la Faveur déjà gagnée reste. */
    gods: z.enum(REPONSES_DES_DIEUX).optional(),
  })
  .strict();
export type CampaignTableSettingsPatch = z.infer<typeof zCampaignTableSettings>;

/**
 * LECTURE de la colonne : complete champ par champ avec les defauts. Une
 * valeur illisible (ecrite a la main en base) retombe sur les defauts, qui
 * sont restrictifs pour ce qui compte (etats, inspiration) — jamais sur
 * « tout permis ».
 */
export function parseTableSettings(raw: unknown): CampaignTableSettings {
  const source = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const max = source.inspiration_max;
  const edits = source.player_can_edit !== null && typeof source.player_can_edit === "object" ? (source.player_can_edit as Record<string, unknown>) : {};
  return {
    inspiration_max: typeof max === "number" && Number.isInteger(max) && max >= 1 && max <= 5 ? max : DEFAULT_TABLE_SETTINGS.inspiration_max,
    play_style: zPlayStyle.safeParse(source.play_style).data ?? DEFAULT_TABLE_SETTINGS.play_style,
    players_level: typeof source.players_level === "boolean" ? source.players_level : DEFAULT_TABLE_SETTINGS.players_level,
    player_can_edit: Object.fromEntries(
      PLAYER_EDITABLE_FIELDS.map((f) => [f, typeof edits[f] === "boolean" ? (edits[f] as boolean) : DEFAULT_TABLE_SETTINGS.player_can_edit[f]])
    ) as Record<PlayerEditableField, boolean>,
    reserve: lireReserve(source.reserve),
    solo_show_outcome: typeof source.solo_show_outcome === "boolean" ? source.solo_show_outcome : DEFAULT_TABLE_SETTINGS.solo_show_outcome,
    recit: parseRecit(source.recit),
    solo_permadeath: source.solo_permadeath === true,
    solo_hunger_thirst: source.solo_hunger_thirst === true,
    solo_costly_components: source.solo_costly_components === true,
    solo_lifestyle: z.enum(PALIERS_DE_VIE).safeParse(source.solo_lifestyle).data ?? null,
    solo_intrigue_density: z.enum(INTRIGUE_DENSITIES).safeParse(source.solo_intrigue_density).data ?? DEFAULT_INTRIGUE_DENSITY,
    solo_road_danger: z.enum(ROAD_DANGERS).safeParse(source.solo_road_danger).data ?? DEFAULT_ROAD_DANGER,
    solo_nature_names: z.enum(NATURE_NAMES).safeParse(source.solo_nature_names).data ?? DEFAULT_TABLE_SETTINGS.solo_nature_names,
    solo_destiny: z.enum(DESTINIES).safeParse(source.solo_destiny).data ?? DEFAULT_DESTINY,
    world_seed: isGameSeed(source.world_seed) ? source.world_seed : GAME_SEED_NONE,
    source_world_id: typeof source.source_world_id === "string" && z.string().uuid().safeParse(source.source_world_id).success ? source.source_world_id : null,
    save_base: zSaveBase.safeParse(source.save_base).data ?? null,
    descendue: z.iso.datetime().safeParse(source.descendue).data ?? null,
    sources: zSourcesChoisies.safeParse(source.sources).data ?? null,
    birth: zReglagesDeNaissance.safeParse(source.birth ?? {}).data ?? NAISSANCE_PAR_DEFAUT,
    remote_plan_shown: source.remote_plan_shown === true,
    // Seul un « false » écrit coupe le droit (même lecture que `end_own_turn`).
    player_can_end_turn: source.player_can_end_turn !== false,
    harmonisation: zHarmonisation.safeParse(source.harmonisation).data ?? null,
    aging: source.aging !== false,
    gods: z.enum(REPONSES_DES_DIEUX).safeParse(source.gods).data ?? DEFAULT_TABLE_SETTINGS.gods,
    monstres_devoiles: lireDevoilements(source.monstres_devoiles),
  };
}

const zSaveBase = z.object({ turn: z.number().int().min(0), head: z.string().uuid().nullable() }).strict();

function lireReserve(valeur: unknown): string[] {
  if (!Array.isArray(valeur)) return [];
  const ids = valeur.filter((v): v is string => typeof v === "string" && z.string().uuid().safeParse(v).success);
  return [...new Set(ids)].slice(0, RESERVE_MAX);
}

/** AG-14 : ce PJ est-il en réserve ? */
export function estEnReserve(settings: CampaignTableSettings, entityId: string): boolean {
  return settings.reserve.includes(entityId);
}

/** Applique un reglage partiel sur les reglages courants (route d'ecriture du MJ). */
export function mergeTableSettings(current: CampaignTableSettings, patch: CampaignTableSettingsPatch): CampaignTableSettings {
  return {
    monstres_devoiles: current.monstres_devoiles,
    inspiration_max: patch.inspiration_max ?? current.inspiration_max,
    play_style: current.play_style,
    players_level: patch.players_level ?? current.players_level,
    player_can_edit: Object.fromEntries(
      PLAYER_EDITABLE_FIELDS.map((f) => [f, patch.player_can_edit?.[f] ?? current.player_can_edit[f]])
    ) as Record<PlayerEditableField, boolean>,
    reserve: patch.reserve ? [...new Set(patch.reserve)] : current.reserve,
    solo_show_outcome: patch.solo_show_outcome ?? current.solo_show_outcome,
    recit: mergeRecit(current.recit, patch.recit),
    solo_permadeath: patch.solo_permadeath ?? current.solo_permadeath,
    solo_hunger_thirst: patch.solo_hunger_thirst ?? current.solo_hunger_thirst,
    solo_costly_components: patch.solo_costly_components ?? current.solo_costly_components,
    solo_lifestyle: patch.solo_lifestyle !== undefined ? patch.solo_lifestyle : current.solo_lifestyle,
    solo_intrigue_density: patch.solo_intrigue_density ?? current.solo_intrigue_density,
    solo_road_danger: patch.solo_road_danger ?? current.solo_road_danger,
    solo_nature_names: patch.solo_nature_names ?? current.solo_nature_names,
    solo_destiny: patch.solo_destiny ?? current.solo_destiny,
    harmonisation: patch.harmonisation !== undefined ? patch.harmonisation : current.harmonisation,
    aging: patch.aging ?? current.aging,
    gods: patch.gods ?? current.gods,
    world_seed: current.world_seed,
    source_world_id: current.source_world_id,
    save_base: current.save_base,
    descendue: current.descendue,
    sources: current.sources,
    birth: current.birth,
    remote_plan_shown: patch.remote_plan_shown ?? current.remote_plan_shown,
    player_can_end_turn: patch.player_can_end_turn ?? current.player_can_end_turn,
  };
}

export function mayPlayerChange(field: PlayerEditableField, settings: CampaignTableSettings, caller: { callerIsGm: boolean }): boolean {
  return caller.callerIsGm || settings.player_can_edit[field];
}

/**
 * V3.1-109 — les commandes que la fiche montre à SON lecteur : un champ dont
 * l'interrupteur est coupé se voit, sans commande. Le MJ garde tout. Hors
 * campagne (`settings` null : fiche d'essai, état « hors partie »), il n'y a
 * pas de table, donc rien à couper. Indication d'interface : le serveur
 * refuse de toute façon le geste (`decideSheetActionAccess`).
 */
export function sheetControls(settings: CampaignTableSettings | null, caller: { callerIsGm: boolean }): Record<PlayerEditableField, boolean> {
  return Object.fromEntries(
    PLAYER_EDITABLE_FIELDS.map((f) => [f, settings === null || mayPlayerChange(f, settings, caller)])
  ) as Record<PlayerEditableField, boolean>;
}

/** ADR 0103 — change la seule façon de jouer, en gardant tout le reste. */
export function withPlayStyle(current: CampaignTableSettings, playStyle: PlayStyle): CampaignTableSettings {
  return { ...current, play_style: playStyle };
}

/** L'écran « Jeu à distance » existe pour cette campagne. */
export function showsRemotePlay(settings: CampaignTableSettings): boolean {
  return settings.play_style !== "table";
}

/**
 * V4-174 — les joueuses voient-elles le plan du combat ? Toujours à la table
 * et en « les deux » ; à distance seulement quand le MJ l'a montré.
 */
export function planVisibleAuxJoueuses(settings: CampaignTableSettings): boolean {
  return settings.play_style !== "remote" || settings.remote_plan_shown;
}
