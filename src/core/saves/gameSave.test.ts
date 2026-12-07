import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  GAME_SAVE_FORMAT_VERSION,
  compareSaves,
  copySaveAsNewGame,
  emptySaveTables,
  journalOrder,
  missingEntityReferences,
  readGameSave,
  rebaseGameSave,
  saveVersion,
  zGameSave,
  type GameSave,
  type SaveVersion,
} from "./gameSave";
import { GAME_SAVE_EXCLUDED_TABLES, GAME_SAVE_TABLES, type SaveTable } from "./tables";

const PARTIE = "11111111-1111-4111-8111-111111111111";
const MONDE = "22222222-2222-4222-8222-222222222222";
const MOI = "33333333-3333-4333-8333-333333333333";
const SEANCE = "44444444-4444-4444-8444-444444444444";
const RULESET = "55555555-5555-4555-8555-555555555555";
const E1 = "66666666-6666-4666-8666-666666666661";
const E2 = "66666666-6666-4666-8666-666666666662";

function sauvegarde(): GameSave {
  const tables = emptySaveTables();
  tables.worlds.push({
    id: MONDE,
    owner_id: MOI,
    name: "Anteau",
    slug: "anteau",
    calendar: {},
    default_ruleset_id: RULESET,
    entity_kind_order: null,
    wiki_background: null,
    wiki_welcome_message: null,
    created_at: "2026-12-01T10:00:00+00:00",
    updated_at: "2026-12-01T10:00:00+00:00",
    deleted_at: null,
  });
  tables.campaigns.push({
    id: PARTIE,
    world_id: MONDE,
    gm_user_id: MOI,
    name: "Ma partie",
    mode: "solo",
    party_entity_id: null,
    rng_seed: 42,
    ruleset_id: RULESET,
    table_settings: {},
    target_session_minutes: null,
    created_at: "2026-12-01T10:00:00+00:00",
    updated_at: "2026-12-01T10:00:00+00:00",
    deleted_at: null,
  });
  tables.sessions.push({ id: SEANCE, campaign_id: PARTIE, started_at: "2026-12-01T10:00:00+00:00", ended_at: null, summary: null, title: null });
  tables.session_events.push(
    { id: E2, session_id: SEANCE, seq: 2, kind: "narration", actor: "gm", actor_user_id: null, payload: {}, visible_to: null, created_at: "2026-12-01T10:01:00+00:00" },
    { id: E1, session_id: SEANCE, seq: 1, kind: "player_action", actor: "player", actor_user_id: MOI, payload: {}, visible_to: null, created_at: "2026-12-01T10:00:30+00:00" }
  );
  return {
    header: {
      formatVersion: GAME_SAVE_FORMAT_VERSION,
      gameId: PARTIE,
      worldId: MONDE,
      gameName: "Ma partie",
      turn: 1,
      head: E2,
      basedOn: null,
      savedAt: "2026-12-07T18:00:00.000Z",
      machine: "surface",
      rulesets: [{ id: RULESET, name: "D&D 2024 (SRD 5.2)", isOfficialBase: true, baseSystem: "dnd_srd_52" }],
    },
    tables,
  };
}

describe("le fichier de sauvegarde d'une partie (V3.2-237, ADR 0140)", () => {
  it("accepte une sauvegarde complète", () => {
    expect(zGameSave.safeParse(sauvegarde()).success).toBe(true);
  });

  it("refuse un en-tête incomplet", () => {
    const s = sauvegarde() as unknown as { header: Record<string, unknown> };
    delete s.header.gameId;
    expect(zGameSave.safeParse(s).success).toBe(false);
  });

  it("refuse un en-tête qui ne nomme aucun ruleset, ou une machine sans nom", () => {
    const sansRegles = sauvegarde();
    sansRegles.header.rulesets = [];
    expect(zGameSave.safeParse(sansRegles).success).toBe(false);
    const sansMachine = sauvegarde();
    sansMachine.header.machine = "";
    expect(zGameSave.safeParse(sansMachine).success).toBe(false);
  });

  it("refuse une ligne à qui manque une colonne, ou qui en porte une inconnue", () => {
    const manque = sauvegarde() as unknown as { tables: { sessions: Record<string, unknown>[] } };
    delete manque.tables.sessions[0]!.title;
    expect(zGameSave.safeParse(manque).success).toBe(false);
    const enTrop = sauvegarde() as unknown as { tables: { sessions: Record<string, unknown>[] } };
    enTrop.tables.sessions[0]!.secret = "x";
    expect(zGameSave.safeParse(enTrop).success).toBe(false);
  });

  it("refuse une table oubliée et une table inconnue", () => {
    const oubli = sauvegarde() as unknown as { tables: Record<string, unknown> };
    delete oubli.tables.npc_knowledge;
    expect(zGameSave.safeParse(oubli).success).toBe(false);
    const inconnue = sauvegarde() as unknown as { tables: Record<string, unknown> };
    inconnue.tables.ai_usage_log = [];
    expect(zGameSave.safeParse(inconnue).success).toBe(false);
  });

  it("refuse une partie et un monde qui ne sont pas ceux de l'en-tête", () => {
    const s = sauvegarde();
    s.tables.campaigns[0]!.id = "77777777-7777-4777-8777-777777777777";
    expect(zGameSave.safeParse(s).success).toBe(false);
    const m = sauvegarde();
    m.tables.worlds[0]!.id = "77777777-7777-4777-8777-777777777777";
    expect(zGameSave.safeParse(m).success).toBe(false);
  });
});

describe("la lecture d'un fichier, toutes versions du format", () => {
  it("lit la version courante", () => {
    expect(readGameSave(sauvegarde()).header.gameId).toBe(PARTIE);
  });

  it("refuse une version plus récente que l'app, avec une phrase claire", () => {
    const s = sauvegarde() as unknown as { header: { formatVersion: number } };
    s.header.formatVersion = GAME_SAVE_FORMAT_VERSION + 1;
    expect(() => readGameSave(s)).toThrow(/plus récente/);
  });

  it("refuse ce qui n'est pas une sauvegarde", () => {
    expect(() => readGameSave({ formatVersion: 1, world: {} })).toThrow(/sauvegarde/);
    expect(() => readGameSave(null)).toThrow(/sauvegarde/);
  });
});

describe("l'ordre du journal et la version d'une sauvegarde", () => {
  it("range les événements par séance puis par numéro", () => {
    const s = sauvegarde();
    expect(journalOrder(s.tables.sessions, s.tables.session_events)).toEqual([E1, E2]);
  });

  it("compte les tours d'après les actions de la personne qui joue", () => {
    const v = saveVersion(sauvegarde());
    expect(v).toMatchObject({ gameId: PARTIE, turn: 1, head: E2, eventIds: [E1, E2] });
  });
});

describe("compareSaves : la plus récente gagne, on ne fusionne jamais (ADR 0140, point 4)", () => {
  const v = (head: string | null, eventIds?: string[], basedOn: SaveVersion["basedOn"] = null): SaveVersion => ({
    gameId: PARTIE,
    turn: eventIds?.length ?? 0,
    head,
    basedOn,
    eventIds,
  });

  it("identiques : même dernier événement", () => {
    expect(compareSaves(v("e2", ["e1", "e2"]), v("e2", ["e1", "e2"]))).toBe("identiques");
    expect(compareSaves(v(null, []), v(null, []))).toBe("identiques");
  });

  it("a plus récente : le journal de b est le début de celui de a", () => {
    expect(compareSaves(v("e3", ["e1", "e2", "e3"]), v("e2", ["e1", "e2"]))).toBe("a_plus_recente");
    expect(compareSaves(v("e1", ["e1"]), v(null, []))).toBe("a_plus_recente");
  });

  it("b plus récente : le symétrique", () => {
    expect(compareSaves(v("e2", ["e1", "e2"]), v("e4", ["e1", "e2", "e3", "e4"]))).toBe("b_plus_recente");
  });

  it("divergentes : les deux ont avancé depuis le même point", () => {
    expect(compareSaves(v("e3", ["e1", "e2", "e3"]), v("x3", ["e1", "e2", "x3"]))).toBe("divergentes");
    // Plus de tours d'un côté ne suffit pas : le plus grand numéro ne gagne que dans la même lignée.
    expect(compareSaves(v("e5", ["e1", "e2", "e3", "e4", "e5"]), v("x3", ["e1", "e2", "x3"]))).toBe("divergentes");
  });

  it("d'après les seuls en-têtes : a part de la version de b, donc a est plus récente", () => {
    const b = v("e2");
    b.turn = 2;
    const a = v("e5", undefined, { turn: 2, head: "e2" });
    a.turn = 5;
    expect(compareSaves(a, b)).toBe("a_plus_recente");
    expect(compareSaves(b, a)).toBe("b_plus_recente");
  });

  it("d'après les seuls en-têtes, sans lien connu : divergentes, jamais un écrasement au hasard", () => {
    const a = v("e5", undefined, { turn: 1, head: "e1" });
    const b = v("e2", undefined, { turn: 1, head: "e1" });
    expect(compareSaves(a, b)).toBe("divergentes");
    expect(compareSaves(v("e5"), v("e2"))).toBe("divergentes");
  });

  it("refuse de comparer deux parties différentes", () => {
    expect(() => compareSaves(v("e1", ["e1"]), { ...v("e1", ["e1"]), gameId: MONDE })).toThrow(/parties différentes/);
  });
});

describe("chaque table de la base dit si elle entre dans le fichier (ADR 0140, conséquences)", () => {
  // Les types de la base, générés par `supabase gen types` : la seule liste complète des tables et de leurs colonnes.
  const source = readFileSync(new URL("../../types/database.ts", import.meta.url), "utf8");
  const debut = source.indexOf("Tables: {", source.indexOf("public: {"));
  const fin = source.indexOf("Views:", debut);
  const tablesDeLaBase = new Map<string, string[]>();
  for (const m of source.slice(debut, fin).matchAll(/\n {6}(\w+): \{\n {8}Row: \{\n([\s\S]*?)\n {8}\}/g)) {
    tablesDeLaBase.set(
      m[1]!,
      m[2]!.split("\n").map((l) => l.trim().split(":")[0]!)
    );
  }

  it("lit bien les types de la base", () => {
    expect(tablesDeLaBase.size).toBeGreaterThan(50);
  });

  it("aucune table n'est oubliée, aucune n'est à la fois dedans et dehors", () => {
    const dedans = GAME_SAVE_TABLES.map((t) => t.name as string);
    const dehors = Object.keys(GAME_SAVE_EXCLUDED_TABLES);
    expect(dedans.filter((t) => dehors.includes(t))).toEqual([]);
    expect([...tablesDeLaBase.keys()].filter((t) => !dedans.includes(t) && !dehors.includes(t))).toEqual([]);
    expect([...dedans, ...dehors].filter((t) => !tablesDeLaBase.has(t))).toEqual([]);
  });

  it("une table dedans porte toutes ses colonnes, sauf celles que la base calcule", () => {
    for (const t of GAME_SAVE_TABLES as readonly SaveTable[]) {
      const attendues = tablesDeLaBase.get(t.name)!.filter((c) => !(t.generated ?? []).includes(c));
      expect([...t.columns].sort(), t.name).toEqual(attendues.sort());
    }
  });

  it("ni règles, ni clés, ni jetons, ni journal de consommation", () => {
    const dedans = GAME_SAVE_TABLES.map((t) => t.name as string);
    for (const t of ["rulesets", "ruleset_entries", "ai_providers", "ai_usage_log", "share_links", "campaign_invites", "account_reset_tokens"]) {
      expect(dedans).not.toContain(t);
    }
  });
});

describe("recaler une sauvegarde sur la base qui la reçoit (V3.2-239, ADR 0140, point 3)", () => {
  const AUTRE = "88888888-8888-4888-8888-888888888888";
  const OFFICIEL_ICI = "99999999-9999-4999-8999-999999999999";

  function recalee() {
    const s = sauvegarde();
    s.tables.blocks.push({
      id: "aaaaaaaa-0000-4000-8000-00000000000b",
      entity_id: E1,
      block_type: "text",
      display: {},
      data: {},
      display_order: 1,
      visibility_level: "user",
      visibility_scope_id: MOI,
      version: 1,
      created_at: "2026-12-01T10:00:00+00:00",
      created_by: MOI,
      updated_at: "2026-12-01T10:00:00+00:00",
    });
    s.tables.session_events[0]!.visible_to = [MOI];
    s.tables.entity_mechanical_revisions.push({
      id: "aaaaaaaa-0000-4000-8000-00000000000c",
      entity_id: E1,
      revision_number: 1,
      mechanical_data: {},
      change_note: null,
      based_on_ruleset_entry_id: "aaaaaaaa-0000-4000-8000-00000000000d",
      created_at: "2026-12-01T10:00:00+00:00",
      created_by: MOI,
    });
    return rebaseGameSave(s, { userId: AUTRE, rulesetIds: new Map([[RULESET, OFFICIEL_ICI]]), knownRulesetEntryIds: new Set() });
  }

  it("chaque compte cité devient la personne qui importe", () => {
    const t = recalee();
    expect(t.worlds[0]!.owner_id).toBe(AUTRE);
    expect(t.session_events.find((e) => e.id === E1)!.actor_user_id).toBe(AUTRE);
    expect(t.session_events.find((e) => e.id === E2)!.actor_user_id).toBeNull();
    expect(t.session_events.find((e) => e.id === E2)!.visible_to).toEqual([AUTRE]);
    expect(t.blocks[0]).toMatchObject({ visibility_scope_id: AUTRE, created_by: AUTRE });
  });

  it("les identifiants des fiches, de la partie et du journal ne bougent pas", () => {
    const t = recalee();
    expect(t.campaigns[0]!.id).toBe(PARTIE);
    expect(t.session_events.map((e) => e.id).sort()).toEqual([E1, E2].sort());
  });

  it("le ruleset nommé est remplacé par son équivalent dans cette base", () => {
    const t = recalee();
    expect(t.worlds[0]!.default_ruleset_id).toBe(OFFICIEL_ICI);
    expect(t.campaigns[0]!.ruleset_id).toBe(OFFICIEL_ICI);
  });

  it("une règle d'origine absente de cette base n'est plus citée par la révision", () => {
    expect(recalee().entity_mechanical_revisions[0]!.based_on_ruleset_entry_id).toBeNull();
  });

  it("la partie retient la version dont elle part désormais", () => {
    expect(recalee().campaigns[0]!.table_settings).toMatchObject({ save_base: { turn: 1, head: E2 } });
  });

  it("ne touche pas au fichier d'origine", () => {
    const s = sauvegarde();
    rebaseGameSave(s, { userId: AUTRE, rulesetIds: new Map([[RULESET, OFFICIEL_ICI]]), knownRulesetEntryIds: new Set() });
    expect(s.tables.worlds[0]!.owner_id).toBe(MOI);
  });
});

describe("les fiches citées par une sauvegarde sont toutes dans le fichier", () => {
  it("rien à redire d'une sauvegarde cohérente", () => {
    const s = sauvegarde();
    s.tables.entities.push({ id: E1 } as never);
    s.tables.campaign_characters.push({ campaign_id: PARTIE, entity_id: E1, user_id: MOI, is_pc: true });
    expect(missingEntityReferences(s)).toEqual([]);
  });

  it("signale une fiche citée qui n'est pas dans le fichier, colonne ou liste", () => {
    const s = sauvegarde();
    s.tables.campaign_characters.push({ campaign_id: PARTIE, entity_id: E1, user_id: MOI, is_pc: true });
    s.tables.pc_deeds.push({ id: "x", subject_entity_id: null, witness_ids: [E2] } as never);
    expect(missingEntityReferences(s)).toEqual(["campaign_characters.entity_id", "pc_deeds.witness_ids"]);
  });
});

describe("garder les deux : la sauvegarde devient une partie à part (V3.2-240, ADR 0140)", () => {
  function copie() {
    const s = sauvegarde();
    s.tables.entities.push({ id: E1, world_id: MONDE, name: "Pierre" } as never);
    s.tables.sessions[0]!.title = `voir ${E1}`;
    let n = 0;
    const nouvelId = () => `ffffffff-0000-4000-8000-${String(++n).padStart(12, "0")}`;
    return { source: s, copie: copySaveAsNewGame(s, nouvelId) };
  }

  it("renumérote la partie, le monde et le journal, et cite partout les nouveaux", () => {
    const { source, copie: c } = copie();
    expect(c.header.gameId).not.toBe(source.header.gameId);
    expect(c.header.worldId).not.toBe(source.header.worldId);
    expect(c.tables.campaigns[0]!.id).toBe(c.header.gameId);
    expect(c.tables.campaigns[0]!.world_id).toBe(c.header.worldId);
    expect(c.tables.sessions[0]!.campaign_id).toBe(c.header.gameId);
    expect(c.tables.session_events[0]!.session_id).toBe(c.tables.sessions[0]!.id);
    expect(c.header.head).toBe(c.tables.session_events[0]!.id);
  });

  it("n'en laisse aucun de l'ancienne partie, pas même dans un texte", () => {
    const { source, copie: c } = copie();
    const texte = JSON.stringify(c.tables);
    for (const id of [source.header.gameId, source.header.worldId, E1, E2, SEANCE]) expect(texte).not.toContain(id);
    expect(c.tables.sessions[0]!.title).toMatch(/^voir ffffffff/);
  });

  it("garde les comptes et les rulesets, qui ne sont pas des lignes du fichier", () => {
    const { copie: c } = copie();
    expect(c.tables.campaigns[0]!.gm_user_id).toBe(MOI);
    expect(c.tables.campaigns[0]!.ruleset_id).toBe(RULESET);
    expect(c.header.rulesets[0]!.id).toBe(RULESET);
  });

  it("dit la copie dans le nom et le slug, et n'a plus d'ancêtre", () => {
    const { copie: c } = copie();
    expect(c.header.gameName).toBe("Ma partie (copie du 2026-12-07)");
    expect(c.tables.campaigns[0]!.name).toBe(c.header.gameName);
    expect(c.tables.worlds[0]!.slug).toMatch(/^anteau-copie-ffffffff$/);
    expect(c.header.basedOn).toBeNull();
  });

  it("reste un fichier valide, et ne touche pas à l'original", () => {
    const source = sauvegarde();
    const c = copySaveAsNewGame(source, () => randomUUID());
    expect(zGameSave.safeParse(c).success).toBe(true);
    expect(source.header.gameId).toBe(PARTIE);
  });
});
