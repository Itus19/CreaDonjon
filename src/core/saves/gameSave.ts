import { z } from "zod";
import { GAME_SAVE_TABLES, type SaveTable, type SaveTableName } from "./tables";

/**
 * V3.2-237 (ADR 0140) — le fichier de sauvegarde d'une partie solo.
 *
 * Trois choses, rien de plus : un **en-tête** (quelle partie, où en est son
 * journal, de quelle version elle part), et les **lignes** du monde de la
 * partie et de son état de jeu, table par table, identifiants compris
 * (`tables.ts` dit lesquelles et pourquoi). Ni règles (l'en-tête les nomme),
 * ni valeurs dérivées (règle 16), ni clés ou jetons.
 *
 * Le contenu d'une colonne jsonb n'est pas revalidé ici : c'est une copie
 * fidèle de la base. La validation fine des blocs se fait à l'import
 * (`validateBlockData`), comme pour l'export de monde.
 */
export const GAME_SAVE_FORMAT_VERSION = 1;

const zUuid = z.string().uuid();

/** Une version d'une partie : où en est son journal. */
const zSaveHead = z
  .object({
    /** Nombre d'actions de la personne qui joue dans tout le journal (`session_events.kind = 'player_action'`). */
    turn: z.number().int().min(0),
    /** Le dernier événement du journal, toutes séances confondues ; `null` tant que la partie n'a rien joué. */
    head: zUuid.nullable(),
  })
  .strict();

const zSaveRuleset = z
  .object({
    id: zUuid,
    name: z.string().min(1),
    isOfficialBase: z.boolean(),
    baseSystem: z.string().min(1),
  })
  .strict();

export const zGameSaveHeader = z
  .object({
    formatVersion: z.literal(GAME_SAVE_FORMAT_VERSION),
    /** L'identifiant de la partie (`campaigns.id`) : le même dans toutes les bases (ADR 0140, point 3). */
    gameId: zUuid,
    worldId: zUuid,
    gameName: z.string(),
    turn: zSaveHead.shape.turn,
    head: zSaveHead.shape.head,
    /** La version dont cette sauvegarde part : la dernière reçue par cette base. `null` : partie née dans cette base. */
    basedOn: zSaveHead.nullable(),
    savedAt: z.string().datetime({ offset: true }),
    /** Le nom de la machine qui a écrit le fichier, pour que l'écran dise d'où vient chaque version. */
    machine: z.string().min(1).max(100),
    /** Les rulesets que la partie cite (monde et campagne) : nommés, jamais copiés. */
    rulesets: z.array(zSaveRuleset).min(1),
  })
  .strict();
export type GameSaveHeader = z.infer<typeof zGameSaveHeader>;

/** Une valeur JSON : ce qu'une colonne Postgres devient une fois lue. */
type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };
export type SaveRow = Record<string, JsonValue>;
export type SaveTables = Record<SaveTableName, SaveRow[]>;

/** Une ligne porte exactement les colonnes de sa table : aucune oubliée, aucune en trop. */
function zRow(columns: readonly string[]) {
  return z.strictObject(Object.fromEntries(columns.map((c) => [c, z.json()]))) as unknown as z.ZodType<SaveRow>;
}

const zTables = z.strictObject(
  Object.fromEntries(GAME_SAVE_TABLES.map((t) => [t.name, z.array(zRow(t.columns))])) as Record<SaveTableName, z.ZodArray<z.ZodType<SaveRow>>>
);

export const zGameSave = z
  .object({
    header: zGameSaveHeader,
    tables: zTables,
  })
  .strict()
  .superRefine((save, ctx) => {
    const { worlds, campaigns } = save.tables as SaveTables;
    if (worlds.length !== 1 || worlds[0]!.id !== save.header.worldId) {
      ctx.addIssue({ code: "custom", path: ["tables", "worlds"], message: "Le fichier doit porter le seul monde nommé par son en-tête." });
    }
    const partie = campaigns.find((c) => c.id === save.header.gameId);
    if (campaigns.length !== 1 || !partie) {
      ctx.addIssue({ code: "custom", path: ["tables", "campaigns"], message: "Le fichier doit porter la seule partie nommée par son en-tête." });
    } else if (partie.world_id !== save.header.worldId) {
      ctx.addIssue({ code: "custom", path: ["tables", "campaigns"], message: "La partie du fichier n'appartient pas à son monde." });
    }
  });
export type GameSave = { header: GameSaveHeader; tables: SaveTables };

/** Des tables vides, une par table du fichier : le point de départ d'un export. */
export function emptySaveTables(): SaveTables {
  return Object.fromEntries(GAME_SAVE_TABLES.map((t) => [t.name, []])) as unknown as SaveTables;
}

/**
 * Lit un fichier de sauvegarde, de quelque version du format qu'il soit.
 * Une version antérieure se convertit ici, étape par étape, avant la
 * validation (aucune n'existe encore : le format naît en version 1). Une
 * version plus récente que l'app est refusée : elle porte des tables que
 * cette app ne sait pas écrire.
 */
export function readGameSave(raw: unknown): GameSave {
  const header = raw !== null && typeof raw === "object" ? (raw as { header?: unknown }).header : undefined;
  const version = header !== null && typeof header === "object" ? (header as { formatVersion?: unknown }).formatVersion : undefined;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    throw new Error("Ce fichier n'est pas une sauvegarde de partie.");
  }
  if (version > GAME_SAVE_FORMAT_VERSION) {
    throw new Error("Cette sauvegarde vient d'une version plus récente de l'app : mettez l'app à jour pour la reprendre.");
  }
  const parsed = zGameSave.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Sauvegarde illisible : ${parsed.error.issues[0]?.message ?? "format inattendu"}.`);
  }
  return parsed.data as GameSave;
}

/**
 * L'ordre du journal d'une partie : les séances par date de début (puis
 * identifiant, pour départager), les événements de chaque séance par numéro.
 * Le journal est en ajout seul (ADR 0005) : deux versions de la même lignée
 * partagent toujours le début de cette liste.
 */
export function journalOrder(sessions: readonly SaveRow[], events: readonly SaveRow[]): string[] {
  const rang = new Map(
    [...sessions]
      .sort((a, b) => String(a.started_at).localeCompare(String(b.started_at)) || String(a.id).localeCompare(String(b.id)))
      .map((s, i) => [String(s.id), i])
  );
  return [...events]
    .sort((a, b) => (rang.get(String(a.session_id)) ?? 0) - (rang.get(String(b.session_id)) ?? 0) || Number(a.seq) - Number(b.seq))
    .map((e) => String(e.id));
}

/** Ce que `compareSaves` regarde d'une version. `eventIds` (le journal dans l'ordre), quand on l'a, rend la comparaison exacte. */
export interface SaveVersion {
  gameId: string;
  turn: number;
  head: string | null;
  basedOn: { turn: number; head: string | null } | null;
  eventIds?: readonly string[];
}

/** La version d'une sauvegarde complète, journal compris. */
export function saveVersion(save: GameSave): SaveVersion & { eventIds: string[] } {
  const eventIds = journalOrder(save.tables.sessions, save.tables.session_events);
  const turn = save.tables.session_events.filter((e) => e.kind === "player_action").length;
  return { gameId: save.header.gameId, turn, head: eventIds.at(-1) ?? null, basedOn: save.header.basedOn, eventIds };
}

export type SaveComparison = "a_plus_recente" | "b_plus_recente" | "identiques" | "divergentes";

function estDebutDe(court: readonly string[], long: readonly string[]): boolean {
  return court.length < long.length && court.every((id, i) => long[i] === id);
}

/**
 * ADR 0140, point 4 — la plus récente gagne, on ne fusionne jamais.
 *
 * Même dernier événement : identiques. Avec les deux journaux, la réponse
 * est exacte : la plus récente est celle dont le journal prolonge l'autre ;
 * si aucun ne prolonge l'autre, les deux ont avancé chacun de leur côté.
 * Avec les seuls en-têtes, une version n'est plus récente que si elle part
 * exactement de l'autre (`basedOn`). Dans le doute : divergentes. Une
 * divergence ne remplace rien, elle demande : se tromper dans ce sens coûte
 * une question, dans l'autre une soirée de jeu.
 */
export function compareSaves(a: SaveVersion, b: SaveVersion): SaveComparison {
  if (a.gameId !== b.gameId) throw new Error("Ces deux sauvegardes sont celles de parties différentes.");
  if (a.head === b.head) return "identiques";
  if (a.eventIds && b.eventIds) {
    if (estDebutDe(b.eventIds, a.eventIds)) return "a_plus_recente";
    if (estDebutDe(a.eventIds, b.eventIds)) return "b_plus_recente";
    return "divergentes";
  }
  const partDe = (x: SaveVersion, y: SaveVersion) => x.basedOn !== null && x.basedOn.head === y.head && x.basedOn.turn === y.turn;
  if (partDe(a, b)) return "a_plus_recente";
  if (partDe(b, a)) return "b_plus_recente";
  return "divergentes";
}

export interface RebaseOptions {
  /** La personne qui importe : elle devient propriétaire de tout ce que le fichier attribue à un compte. */
  userId: string;
  /** Ruleset du fichier → ruleset de cette base (le même identifiant s'il existe ici). */
  rulesetIds: ReadonlyMap<string, string>;
  /** Les règles d'origine des révisions qui existent dans cette base ; les autres ne sont plus citées. */
  knownRulesetEntryIds: ReadonlySet<string>;
}

/**
 * V3.2-239 (ADR 0140, point 3) — recale une sauvegarde sur la base qui la
 * reçoit, sans toucher au fichier d'origine. Les identifiants des fiches, de
 * la partie et du journal restent ceux du fichier : c'est la même partie.
 * Changent seulement ce qui n'a pas de sens d'une base à l'autre :
 *  - les comptes (une partie solo n'en connaît qu'un : la personne qui importe) ;
 *  - les rulesets, nommés par le fichier, remplacés par leur équivalent ici ;
 *  - la règle d'origine d'une révision, oubliée si elle n'existe pas ici
 *    (une trace de provenance, rien n'en dépend pour jouer).
 * La partie retient enfin la version dont elle part désormais (`save_base`).
 */
export function rebaseGameSave(save: GameSave, options: RebaseOptions): SaveTables {
  const { userId } = options;
  const tables = emptySaveTables();
  for (const def of GAME_SAVE_TABLES as readonly SaveTable[]) {
    const userColumns = def.userColumns ?? [];
    const userArrayColumns = def.userArrayColumns ?? [];
    tables[def.name as SaveTableName] = save.tables[def.name as SaveTableName].map((ligne) => {
      const copie: SaveRow = { ...ligne };
      for (const c of userColumns) if (copie[c] !== null) copie[c] = userId;
      for (const c of userArrayColumns) if (Array.isArray(copie[c])) copie[c] = [...new Set((copie[c] as JsonValue[]).map(() => userId))];
      if (def.scoped && copie.visibility_level === "user") copie.visibility_scope_id = userId;
      return copie;
    });
  }
  const remplace = (id: JsonValue) => (typeof id === "string" ? (options.rulesetIds.get(id) ?? id) : id);
  for (const w of tables.worlds) w.default_ruleset_id = remplace(w.default_ruleset_id!);
  for (const c of tables.campaigns) {
    c.ruleset_id = remplace(c.ruleset_id!);
    const reglages = c.table_settings !== null && typeof c.table_settings === "object" && !Array.isArray(c.table_settings) ? c.table_settings : {};
    c.table_settings = { ...reglages, save_base: { turn: save.header.turn, head: save.header.head } };
  }
  for (const r of tables.entity_mechanical_revisions) {
    if (typeof r.based_on_ruleset_entry_id === "string" && !options.knownRulesetEntryIds.has(r.based_on_ruleset_entry_id)) {
      r.based_on_ruleset_entry_id = null;
    }
  }
  return tables;
}

/** Une colonne qui cite une fiche : `entity_id`, `…_entity_id`, ou la liste des témoins d'un haut fait. */
function citeUneFiche(colonne: string): "valeur" | "liste" | null {
  if (colonne === "entity_id" || colonne.endsWith("_entity_id")) return "valeur";
  if (colonne === "witness_ids") return "liste";
  return null;
}

/**
 * Les colonnes (`table.colonne`) qui citent une fiche absente du fichier.
 * Une sauvegarde est un monde fermé : rien n'y pointe vers une fiche d'un
 * autre monde. La RLS refuserait déjà d'écrire sur la fiche d'un autre ; ce
 * contrôle donne, avant d'écrire quoi que ce soit, une phrase claire.
 */
export function missingEntityReferences(save: GameSave): string[] {
  const fiches = new Set(save.tables.entities.map((e) => e.id));
  const fautes = new Set<string>();
  for (const def of GAME_SAVE_TABLES) {
    for (const ligne of save.tables[def.name]) {
      for (const colonne of def.columns) {
        const genre = citeUneFiche(colonne);
        if (!genre || (def.name === "entities" && colonne === "id")) continue;
        const valeurs = genre === "liste" ? (Array.isArray(ligne[colonne]) ? (ligne[colonne] as JsonValue[]) : []) : [ligne[colonne]];
        if (valeurs.some((v) => v !== null && v !== undefined && !fiches.has(v))) fautes.add(`${def.name}.${colonne}`);
      }
    }
  }
  return [...fautes].sort();
}

const UUID_DANS_TEXTE = /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;

function remplaceIdentifiants(valeur: JsonValue, nouveaux: ReadonlyMap<string, string>): JsonValue {
  if (typeof valeur === "string") return valeur.replace(UUID_DANS_TEXTE, (id) => nouveaux.get(id.toLowerCase()) ?? id);
  if (Array.isArray(valeur)) return valeur.map((v) => remplaceIdentifiants(v, nouveaux));
  if (valeur !== null && typeof valeur === "object") {
    return Object.fromEntries(Object.entries(valeur).map(([cle, v]) => [cle, remplaceIdentifiants(v, nouveaux)]));
  }
  return valeur;
}

/**
 * V3.2-240 (ADR 0140) — « garder les deux » : la sauvegarde devient une
 * seconde partie, à part. Chaque identifiant de ligne du fichier (colonne
 * `id`) est remplacé par un neuf, partout où il est cité — colonnes, listes,
 * et jusque dans le contenu des blocs. Sont laissés tels quels les
 * identifiants qui ne sont pas ceux d'une ligne du fichier : comptes,
 * rulesets, règles d'origine. Le monde et la partie reçoivent un nom et un
 * `slug` qui disent la copie, car `(owner_id, slug)` est unique.
 *
 * Pure : `nouvelId` est fourni par l'appelant, ce qui rend le test exact.
 * La copie n'a pas d'ancêtre : `basedOn` redevient `null`.
 */
export function copySaveAsNewGame(save: GameSave, nouvelId: () => string): GameSave {
  const nouveaux = new Map<string, string>();
  for (const def of GAME_SAVE_TABLES) {
    for (const ligne of save.tables[def.name]) {
      const id = ligne.id;
      if (typeof id === "string" && !nouveaux.has(id.toLowerCase())) nouveaux.set(id.toLowerCase(), nouvelId());
    }
  }
  const tables = emptySaveTables();
  for (const def of GAME_SAVE_TABLES) {
    tables[def.name] = save.tables[def.name].map((ligne) => remplaceIdentifiants(ligne, nouveaux) as SaveRow);
  }
  const date = save.header.savedAt.slice(0, 10);
  const nouveauMondeId = nouveaux.get(save.header.worldId.toLowerCase())!;
  const nouvellePartieId = nouveaux.get(save.header.gameId.toLowerCase())!;
  const monde = tables.worlds[0]!;
  monde.name = `${String(monde.name)} (copie du ${date})`;
  monde.slug = `${String(monde.slug)}-copie-${nouveauMondeId.slice(0, 8)}`;
  const partie = tables.campaigns[0]!;
  const nomDeLaPartie = `${save.header.gameName} (copie du ${date})`;
  partie.name = nomDeLaPartie;
  return {
    header: {
      ...save.header,
      gameId: nouvellePartieId,
      worldId: nouveauMondeId,
      gameName: nomDeLaPartie,
      head: save.header.head === null ? null : (nouveaux.get(save.header.head.toLowerCase()) ?? save.header.head),
      basedOn: null,
    },
    tables,
  };
}
