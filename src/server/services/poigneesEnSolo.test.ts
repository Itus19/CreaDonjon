import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ regle: vi.fn(), scene: vi.fn(), carte: vi.fn(), page: vi.fn(), blocsDUnType: vi.fn(), blocs: vi.fn(), liens: vi.fn(), entites: vi.fn(), ligne: vi.fn(), patch: vi.fn(), echange: vi.fn(), releve: vi.fn(), dater: vi.fn(), ecrire: vi.fn(), hauts: vi.fn(), coups: vi.fn(), retour: vi.fn(), ans: vi.fn(), ansDuPj: vi.fn(), etat: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: m.blocsDUnType, listBlocksByTypesForEntities: m.blocs }));
vi.mock("@/src/server/repos/combats", () => ({ getCombatParticipantById: m.ligne }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: m.entites }));
vi.mock("@/src/server/repos/relations", () => ({ listRelationsOfTypesToTargets: m.liens }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: m.scene }));
vi.mock("@/src/server/services/combats", () => ({ patchCombatParticipant: m.patch }));
vi.mock("@/src/server/services/creatureAssemblee", () => ({ blocsDeLaCreature: (f: unknown) => f }));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: vi.fn(async () => ({})) }));
vi.mock("@/src/server/services/effetsDIntrigue", () => ({ releverEffet: m.releve }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: m.hauts, releverLesCoups: m.coups, nombreDeTemoins: () => 2 }));
vi.mock("@/src/server/services/inventoryActions", () => ({ applyTrade: m.echange }));
vi.mock("@/src/server/services/lieuxAlentour", () => ({ lireLaCarte: m.carte }));
vi.mock("@/src/server/services/pageDuDefunt", () => ({ ecrireSurLaPage: m.ecrire }));
vi.mock("@/src/server/services/reprendreLeRound", () => ({ leRoundSeReprend: m.retour }));
vi.mock("@/src/server/services/rules", () => ({ resolveEntryBlocksInRuleset: m.regle, getRuleEntryForWorld: vi.fn(async () => ({ bloc: { creature_type: "beast" } })) }));
vi.mock("@/src/server/services/runtimeState", () => ({ applyRuntimeStateChange: m.etat, getEntityRuntimeState: vi.fn(async () => ({})) }));
vi.mock("@/src/server/services/soloAnnees", () => ({ dater: m.dater }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: vi.fn(async () => "sess") }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: vi.fn(async () => 1) }));
vi.mock("@/src/server/services/vieillir", () => ({ anneesAccordees: m.ansDuPj }));
vi.mock("@/src/server/services/viesDesPnj", () => ({ accorderAUnPnj: m.ans }));
vi.mock("@/src/server/services/voyage", () => ({ pageDeLaVille: m.page }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: vi.fn(async () => CALENDRIER) }));

import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { composer, zComposition } from "@/src/core/rules/composer";
import { pouvoirDe } from "@/src/core/rules/pouvoirsMagiques";
import { MAGIE_D_ESSAI } from "@/src/core/rules/magieEssai";
import { avantLesPoignees, poigneesDuTour, transmuterLeSac } from "@/src/server/services/poigneesEnSolo";

const CALENDRIER = { ...DEFAULT_CALENDAR, currentDate: { year: 1200, month: 1, day: 1, precision: "day" as const, end: null, label: null } };
type Db = Parameters<typeof poigneesDuTour>[0];
const db = {} as Db;
const lot = (id: string, qty: number) => ({ id, label: "un chargement de planches", qty, trade_good: "planches" });
const ctx = { entityId: "pj", entityName: "Ael", worldId: "w", rulesetId: "r", competences: {}, inventoryData: { items: [lot("a", 2), lot("b", 9), { id: "c", label: "corde", qty: 1 }] } } as unknown as CharacterActionContext;
const VISE = { siteId: "s1", ville: "Hornver", ici: false, rayon: 1500, type: "fire", tranches: 4 };

const PAGE = { __v: 1, seed: 1, population: 20_000, zone: "ville", wealth: "correcte", biome: "grassland" };
/** Le sort que l'atelier compose vraiment, rendu comme sa fiche du ruleset. */
const sort = (x: Record<string, unknown>) => {
  const r = composer(MAGIE_D_ESSAI, zComposition.parse(x), "Essai");
  if (!r.ok) throw new Error(JSON.stringify(r.refus));
  m.regle.mockResolvedValue({ blocksByType: new Map<string, unknown>([["effects", r.sort.effects], ["spell_casting", r.sort.casting]]) });
};
const temps = (pouvoir: Parameters<typeof pouvoirDe>[0], plus: Record<string, unknown> = {}) => ({ intention: `i-${pouvoirDe(pouvoir).verbe}`, elements: ["e-tout"], pouvoir, ...plus });
const boule = (taille: number) => sort({ intention: "i-harm", elements: ["e-feu"], pouvoir: "damage", tranches: 4, portee: "horizon", zone: { forme: "sphere", taille } });
const avant = (text = "", cible: unknown = null) => avantLesPoignees(db, { ctx, campaignId: "c", spellKey: "s", cible: cible as never, text });
const scene = (x: Partial<SceneState> = {}): SceneState => ({ ...emptyScene("place", { day: 40, hour: 10, minute: 0 }), ...x });
const tour = (detail: Record<string, unknown>, s = scene()) => poigneesDuTour(db, { ctx, campaignId: "c", callerId: "u", eventId: "evt", scene: s, detail });

beforeEach(() => {
  vi.resetAllMocks();
  m.scene.mockResolvedValue(scene());
  m.carte.mockResolvedValue({ map: { world: { sites: [{ id: "s1", name: "Hornver" }, { id: "s2", name: "Vaubrume" }] } } });
  m.page.mockResolvedValue("ville");
  m.blocsDUnType.mockResolvedValue([]);
  m.blocs.mockResolvedValue([]);
  m.liens.mockResolvedValue([]);
  m.entites.mockImplementation(async (_: unknown, ids: string[]) => ids.map((id) => ({ id })));
  m.coups.mockResolvedValue([]);
  m.echange.mockResolvedValue({ items: [] });
});

describe("avant de payer (V5-41)", () => {
  it("un round qu'on ne peut pas reprendre, un sac trop maigre, une bête sans âge : le sort ne part pas", async () => {
    sort(temps("rewind"));
    m.retour.mockResolvedValue(null);
    expect(await avant()).toEqual({ refus: "nothing_to_rewind" });
    m.retour.mockResolvedValue({ event_ids: ["a"], from_seq: 3 });
    expect(await avant()).toEqual({ retour: { event_ids: ["a"], from_seq: 3 } });
    sort(temps("transmute", { matiere: { de: "planches", vers: "fer" }, livres: 1 }));
    expect(await avant()).toEqual({ refus: "not_enough_matter" });
    sort(temps("age", { annees: 10 }));
    m.ligne.mockResolvedValue({ id: "x", entity_id: null, rule_key: "", conditions: [] });
    expect(await avant("", { id: "participant:x" })).toEqual({ refus: "time_has_no_hold" });
    m.ligne.mockResolvedValue({ id: "x", entity_id: null, rule_key: "wolf", conditions: [] });
    expect(await avant("", { id: "participant:x" })).toEqual({});
  });
  it("à perte de vue, la ville nommée ; sous 150 m, ou nulle part, aucune", async () => {
    boule(1500);
    expect(await avant("Je lance le feu sur Hornver")).toEqual({ desastre: VISE });
    expect(await avant("Je lance le feu sur la colline")).toEqual({});
    boule(12);
    expect(await avant("Je lance le feu sur Hornver")).toEqual({});
  });
});

describe("la matière du sac", () => {
  it("prend les lots qu'il faut, dans plusieurs lignes, et rend des lots entiers", async () => {
    const r = await transmuterLeSac(db, { ctx, campaignId: "c", callerId: "u", sort: "Transmuter", effet: { action: "transmute", who: "pj", from: "planches", to: "fer", pounds: 50000 } as never });
    const { give, receive } = m.echange.mock.calls[0]![1].trade;
    expect(give.map((g: { itemId: string }) => g.itemId)).not.toContain("c");
    expect(give.reduce((n: number, g: { qty: number }) => n + g.qty, 0)).toBeLessThanOrEqual(11);
    expect(receive).toEqual([{ kind: "item", item: expect.objectContaining({ trade_good: "fer" }), qty: expect.any(Number) }]);
    expect(r.change).toBe(true);
  });
});

describe("les années", () => {
  it("une bête au bout de sa vie meurt en combat ; un haut fait en naît", async () => {
    m.ligne.mockResolvedValue({ id: "x", entity_id: null, rule_key: "wolf", conditions: [] });
    const r = await tour({ age: [{ id: "participant:x", label: "Le loup", annees: 100 }] });
    expect(m.patch.mock.calls[0]![1]).toMatchObject({ participantId: "x", patch: { hpCurrent: 0 } });
    expect(m.coups.mock.calls[0]![2].coups).toEqual([{ who: "participant:x", from: 1, to: 0 }]);
    expect(r.faits[0]).toContain("meurt de vieillesse");
    m.patch.mockClear();
    expect((await tour({ age: [{ id: "participant:x", label: "Le loup", annees: 1 }] })).faits[0]).not.toContain("meurt");
    expect(m.patch).not.toHaveBeenCalled();
  });
  it("hors du temps, rien ne vieillit", async () => {
    m.ligne.mockResolvedValue({ id: "x", entity_id: null, rule_key: "wolf", conditions: ["hors_du_temps"] });
    expect((await tour({ age: [{ id: "participant:x", label: "Le loup", annees: 100 }] })).faits).toEqual(["Le loup : le temps n'a pas de prise là-dessus."]);
  });
});

describe("la ville ravagée", () => {
  const gens = Array.from({ length: 40 }, (_, i) => `g${i}`);
  beforeEach(() => {
    m.blocsDUnType.mockResolvedValue([{ data: PAGE }]);
    m.liens.mockImplementation(async (_: unknown, p: { relationTypes: string[] }) => (p.relationTypes[0] === "part_of" ? ["auberge", "forge"] : gens).map((id) => ({ source_entity_id: id })));
    m.blocs.mockImplementation(async (_: unknown, ids: string[]) => ids.map((id) => ({ id: `b-${id}`, entity_id: id, block_type: "character", data: {} })));
  });
  it("garde ses morts, sa date et ses tombes ; les pages sont relevées avant d'être écrites", async () => {
    const r = await tour({ disaster: VISE });
    const vecue = r.scene.catastrophes!.s1!;
    expect(vecue).toMatchObject({ nombre: 14_000, avant: 20_000, type: "fire", jour: 40 });
    expect(vecue.tombes.length).toBeGreaterThan(15);
    expect(r.scene.faitsQuiPesent!.map((f) => f.genre)).toContain("catastrophe");
    expect(m.dater).toHaveBeenCalled();
    expect(m.ecrire.mock.calls.length).toBeLessThanOrEqual(48);
    expect(m.releve.mock.invocationCallOrder[0]!).toBeLessThan(m.ecrire.mock.invocationCallOrder[0]!);
    // Le récit reçoit le compte, jamais un nom : on n'apprend pas de si loin qui est mort.
    expect(r.faits.join(" ")).toContain("14 000 morts");
    expect(m.hauts.mock.calls[0]![2][0]).toMatchObject({ kind: "meurtre", gravity: "legendaire" });
    // Elle est loin : la loi du lieu où l'on se tient ne juge rien ce tour-ci.
    expect(r.actes).toEqual([]);
  });
  it("sur place, l'acte passe devant la loi du lieu, et les présents ne meurent pas du compte de la ville", async () => {
    const present = scene({ present: gens.map((entityId) => ({ entityId, name: entityId })) as never });
    const r = await tour({ disaster: { ...VISE, ici: true } }, present);
    expect(r.scene.catastrophes!.s1!.tombes).toEqual([]);
    expect(r.actes).toHaveLength(1);
  });
});
