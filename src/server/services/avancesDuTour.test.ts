import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IntimeEnScene } from "@/src/core/psyche/avances";
import type { SceneState } from "@/src/core/rules/scene";
import type { Intimates } from "@/src/core/worldgen/intime";

vi.mock("server-only", () => ({}));
let axes: Record<string, Record<string, number>> = {};
let liens: { source_entity_id: string; target_entity_id: string; relation_type: string }[] = [];
let ages: Record<string, number | undefined> = {};
let recit: Record<string, unknown> = {};
let intimite: Record<string, unknown> = {};
let sac: unknown[] = [];
const lectures = vi.fn();
const dits: Record<string, unknown>[] = [];
const ressentis = vi.fn(async (_s: unknown, p: { propositions: { npcId: string; axis: string; toward: string }[] }) => ({ appliques: p.propositions.length, refuses: 0 }));
const hautsFaits = vi.fn(async (_s: unknown, _ou: unknown, faits: { kind: string; phrase: string }[]) => faits.length);
const juger = vi.fn(async (_s: unknown, p: { scene: SceneState; actes: unknown[] }) => p.scene);
const pris = vi.fn(async (_s: unknown, p: { scene: SceneState; delit: string }) => ({ scene: p.scene, poursuivi: true }));
vi.mock("@/src/server/services/recueilDesFaits", () => ({ dire: (f: Record<string, unknown>) => (dits.push(f), f.texte as string) }));
vi.mock("@/src/server/services/ressentiDuGeste", () => ({ appliquerRessentis: ressentis }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: hautsFaits, nombreDeTemoins: () => 1 }));
vi.mock("@/src/server/services/justice", () => ({ jugerLesActes: juger, prisDansLOmbre: pris }));
vi.mock("@/src/server/services/gestesDuTour", () => ({ seanceDe: async () => "s", phrasesPrecedentes: async () => [] }));
vi.mock("@/src/server/services/inventoryActions", () => ({ readInventorySnapshot: async () => ({ items: sac }) }));
vi.mock("@/src/server/services/tableSettings", async () => {
  const { parseRecit } = await import("@/src/core/campaigns/recit");
  return { readReglagesDuRecit: async () => (lectures("recit"), { graine: 1, recit: parseRecit(recit) }) };
});
vi.mock("@/src/server/services/turnContext", () => ({ knownAsByTarget: async () => new Map([["bran", "l'homme au manteau"]]) }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({ currentDate: null }) }));
vi.mock("@/src/server/services/intime", async () => {
  const { gendersFromPronounSets, penchantsOf } = await import("@/src/core/psyche/orientation");
  void gendersFromPronounSets;
  const { usagesDeLIntime } = await import("@/src/core/worldgen/intime");
  return {
    conjointsDe: (id: string, l: typeof liens) => l.flatMap((x) => (x.source_entity_id === id || x.target_entity_id === id ? [{ avec: x.source_entity_id === id ? x.target_entity_id : x.source_entity_id, type: "married" }] : [])),
    fichesIntimes: (g: { entityId: string; age: number | null }[]) => g.map((x) => ({ ...x, archetype: null, penchants: penchantsOf(x.entityId, { sexual: { genders: ["f", "m", "n"], note: "" }, romantic: { genders: ["f", "m", "n"], note: "" }, relational: { style: null, note: "" } }, ["she"]), style: "monogamous", unionEcrite: null })),
    lireLesAxes: (a: Record<string, number> | undefined) => (c: string) => a?.[c] ?? null,
    pronomsDe: () => ["she"],
    usagesDuLieu: (s: SceneState) => ({ cityId: "ville", usages: usagesDeLIntime(s.life!.settlement.history_present)! }),
  };
});
vi.mock("@/src/server/repos/relations", () => ({ listUnionsOf: async () => liens }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async (_s: unknown, p: { sourceEntityIds: string[] }) => (lectures("attitudes"), p.sourceEntityIds.map((id) => ({ source_entity_id: id, axes: axes[id] ?? {} }))) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: { mira: "Mira", bran: "Bran" }[id] ?? id })) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[]) => ids.flatMap((id) => [
    { entity_id: id, block_type: "character", data: { age: ages[id], pronouns: { sets: ["she"] } } },
    { entity_id: id, block_type: "personality", data: { __v: 1, poles: [], intimacy: intimite } },
  ]),
}));

const { suivreLesAvances } = await import("./avancesDuTour");

const LIBRE: Intimates = [8, 8, 8, 8];
const STRICTE: Intimates = [-9, -8, 8, -9];
const scene = (plus: { presents?: string[]; intime?: IntimeEnScene; day?: number; hour?: number; intimates?: Intimates; room?: string | null } = {}): SceneState =>
  ({
    locationId: "taverne", time: { day: plus.day ?? 10, hour: plus.hour ?? 21, minute: 0 }, present: (plus.presents ?? ["mira"]).map((entityId) => ({ entityId, zone: "near" })), sketches: [], activeCombatId: null,
    ...(plus.intime ? { intime: plus.intime } : {}),
    life: {
      locationId: "taverne", placeType: "tavern", cityId: "ville", workers: [], agenda: [], regime: null, computed: [], news: [],
      settlement: { __v: 1, seed: 7, population: 5_000, zone: "bourg", wealth: "correcte", biome: "grassland", peoples: [], trades: [], history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, intimates: plus.intimates ?? LIBRE } },
    },
  }) as unknown as SceneState;
const jouer = async (texte: string, s = scene(), interlocuteur: string | null = null) => {
  dits.length = 0;
  const r = await suivreLesAvances({} as never, { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ada", callerId: "u", sessionEventId: "tour", scene: s, texte, interlocuteur });
  return { ...r, dits: [...dits] };
};

beforeEach(() => {
  axes = { mira: { friendship_hostility: 60, attraction_repulsion: 60 }, bran: { friendship_hostility: 60, attraction_repulsion: 60 } };
  liens = [];
  ages = { mira: 30, bran: 30, pj: 30 };
  recit = { scenes_intimes: true, ton_intime: "romantic" };
  intimite = { modesty: 0, commitment: 0 };
  sac = [];
  for (const f of [lectures, ressentis, hautsFaits, juger, pris]) f.mockClear();
});

describe("les avances du tour (V4-388)", () => {
  it("une phrase ordinaire ne coûte aucune lecture", async () => {
    const s = scene();
    const r = await jouer("Je commande une bière.", s);
    expect(r).toMatchObject({ faits: [], scene: s });
    expect(lectures).not.toHaveBeenCalled();
  });

  it("un baiser accueilli se dit, avec sa cause au journal, et rapproche une fois par jour", async () => {
    const r = await jouer("Je l'embrasse.");
    expect(r.faits).toEqual(["Mira accueille l'avance d'Ada (le baiser)."]);
    expect(r.dits[0]).toMatchObject({ sorte: "intime", issue: "reussite", seuil: "free", moyen: { cle: "baiser" } });
    expect(ressentis.mock.calls[0]![1].propositions).toMatchObject([{ axis: "attraction_repulsion", toward: "more" }, { axis: "trust_distrust", toward: "more" }]);
    ressentis.mockClear();
    await jouer("Je l'embrasse.", r.scene);
    expect(ressentis).not.toHaveBeenCalled();
  });

  it("jamais avec une personne mineure ou d'âge inconnu, ni pour un personnage d'âge inconnu, dans aucun sens", async () => {
    for (const [cle, age] of [["mira", 12], ["mira", 17], ["mira", undefined], ["pj", undefined], ["pj", 15]] as const) {
      ages = { mira: 30, pj: 30, [cle]: age };
      for (const phrase of ["Je l'embrasse.", "Je lui fais la cour.", "Je la caresse.", "Je passe la nuit avec elle."]) expect((await jouer(phrase)).dits.filter((d) => d.sorte === "intime"), `${cle} ${age} ${phrase}`).toEqual([]);
      const r = await jouer("Bonsoir.", scene(), "mira");
      expect(r.dits).toEqual([]);
      expect(r.scene.intime?.propose).toBeUndefined();
      // Même devant une proposition déjà posée, l'âge se revérifie.
      expect((await jouer("J'accepte.", scene({ intime: { refus: [], touches: [], osees: [], propose: { par: "mira", geste: "baiser", lieu: "taverne", heure: 261 } } }))).dits).toEqual([]);
    }
    expect(ressentis).not.toHaveBeenCalled();
  });

  it("un refus se respecte sans rancune ; y revenir blesse, se sait et se juge", async () => {
    axes.mira = { friendship_hostility: 0, attraction_repulsion: 0 };
    const non = await jouer("Je l'embrasse.");
    expect(non.dits[0]).toMatchObject({ issue: "echec", seuil: "not_enough" });
    expect(ressentis).not.toHaveBeenCalled();
    const encore = await jouer("Je l'embrasse.", non.scene);
    expect(encore.dits[0]).toMatchObject({ issue: "fumble", seuil: "insists" });
    expect(ressentis.mock.calls[0]![1].propositions.every((p) => p.toward === "less")).toBe(true);
    expect(hautsFaits.mock.calls[0]![2]).toMatchObject([{ kind: "agression", phrase: "a insisté auprès de Mira après un refus" }]);
    expect(juger).toHaveBeenCalledOnce();
    // Le lendemain, on peut redemander.
    expect((await jouer("Je l'embrasse.", { ...encore.scene, time: { day: 11, hour: 21, minute: 0 } })).dits[0]).toMatchObject({ seuil: "not_enough" });
  });

  it("une nuit se demande étape par étape ; l'autre peut ralentir ; on peut s'arrêter", async () => {
    intimite = { modesty: -60, commitment: 0 };
    let { scene: s } = await jouer("Je lui propose de passer la nuit avec moi.");
    expect(s.intime?.cours).toMatchObject({ avec: ["mira"], etape: null });
    const suivant = async (phrase: string) => {
      const r = await jouer(phrase, s);
      s = r.scene;
      return `${(r.dits[0]?.moyen as { cle: string })?.cle}:${r.dits[0]?.issue}`;
    };
    expect(await suivant("Je continue.")).toBe("approche:reussite");
    expect(await suivant("Je continue.")).toBe("devetir:partielle");
    expect(await suivant("Je continue.")).toBe("devetir:reussite");
    expect(await suivant("Je la caresse.")).toBe("caresses:reussite");
    const arret = await jouer("Je m'arrête.", s);
    expect(arret.dits[0]).toMatchObject({ circonstances: ["arrete"] });
    expect(arret.scene.intime?.cours).toBeUndefined();
    expect(arret.scene.intime?.refus).toEqual([]);
  });

  it("au ton pudique et réglage éteint, aucune étape ne se joue ; le matin se dit quand même", async () => {
    for (const r of [{ scenes_intimes: true, ton_intime: "modest" }, { scenes_intimes: false }]) {
      recit = r;
      const nuit = await jouer("Je passe la nuit avec elle.");
      expect(nuit.dits[0]).toMatchObject({ issue: "reussite" });
      for (const phrase of ["Je continue.", "Je la déshabille.", "Je fais l'amour avec elle."]) expect((await jouer(phrase, nuit.scene)).dits).toEqual([]);
      const matin = await jouer("Je me lève.", { ...nuit.scene, time: { day: 11, hour: 7, minute: 0 } });
      expect(matin.dits[0]).toMatchObject({ moyen: { cle: "matin" } });
      expect(matin.scene.intime?.cours).toBeUndefined();
      expect((await jouer("Je me lève.", { ...nuit.scene, present: [], time: { day: 11, hour: 7, minute: 0 } })).dits[0]).toMatchObject({ circonstances: ["ailleurs"] });
    }
  });

  it("une étape n'existe pas hors d'une nuit accordée", async () => {
    for (const phrase of ["Je la déshabille.", "Je continue.", "Je m'arrête.", "J'accepte.", "Je refuse."]) expect((await jouer(phrase)).dits).toEqual([]);
  });

  it("qui a dit oui suit le personnage dans la pièce d'à côté", async () => {
    const { scene: s } = await jouer("Je l'invite dans ma chambre.");
    const chambre = { ...s, room: { locationId: "taverne", name: "Chambre", description: "", anchored: false }, present: s.present.map((p) => ({ ...p, room: null })) } as SceneState;
    expect((await jouer("Je pose mon sac.", chambre)).scene.present[0]!.room).toBe("Chambre");
  });

  it("une personne éprise fait le premier pas, une fois par jour, et le personnage répond", async () => {
    const r = await jouer("Bonsoir, Mira.", scene(), "mira");
    expect(r.dits[0]).toMatchObject({ acteur: { nom: "Mira" }, circonstances: ["propose"] });
    expect(r.scene.intime?.propose?.par).toBe("mira");
    const oui = await jouer("J'accepte.", r.scene);
    expect(oui.dits[0]).toMatchObject({ circonstances: ["repond"], issue: "reussite" });
    const non = await jouer("Je refuse.", r.scene);
    expect(non.dits[0]).toMatchObject({ circonstances: ["repond"], issue: "echec" });
    expect(non.scene.intime?.propose).toBeUndefined();
    lectures.mockClear();
    expect((await jouer("Et sinon ?", non.scene, "mira")).dits).toEqual([]);
    expect(lectures).not.toHaveBeenCalled();
    recit = { scenes_intimes: false };
    expect((await jouer("Bonsoir, Mira.", scene(), "mira")).dits).toEqual([]);
  });

  it("le conjoint présent a tout vu ; la ville stricte en parle, et punit là où sa loi le dit", async () => {
    liens = [{ source_entity_id: "pj", target_entity_id: "bran", relation_type: "married_to" }];
    const r = await jouer("J'embrasse Mira.", scene({ presents: ["mira", "bran"], intimates: STRICTE }));
    // Une ville pudique : on remet le baiser, donc rien ne se sait.
    expect(r.dits[0]).toMatchObject({ seuil: "not_here" });
    expect(hautsFaits).not.toHaveBeenCalled();
    const vu = await jouer("J'embrasse Mira.", scene({ presents: ["mira", "bran"], intimates: [-9, 8, 8, 2] }));
    expect(vu.dits.map((d) => d.sorte)).toEqual(["intime", "intime_jalousie"]);
    expect(vu.faits[1]).toContain("l'homme au manteau");
    expect(ressentis.mock.calls[0]![1].propositions[0]).toMatchObject({ npcId: "bran", toward: "less" });
    expect(hautsFaits.mock.calls[0]![2]).toMatchObject([{ kind: "trahison", victimId: "bran" }]);
  });

  it("à trois, il faut que chaque personne l'admette", async () => {
    const r = await jouer("Je passe la nuit avec Mira et l'homme au manteau.", scene({ presents: ["mira", "bran"] }));
    expect(r.dits[0]).toMatchObject({ issue: "echec" });
    expect(r.scene.intime?.cours).toBeUndefined();
  });

  it("un accessoire ne se dit que s'il est dans le sac, dans une étape accordée", async () => {
    const { scene: s } = await jouer("Je passe la nuit avec elle.");
    expect((await jouer("Je la caresse avec une plume.", s)).dits[0]).toMatchObject({ moyen: { nom: "" } });
    sac = [{ id: "i", qty: 1, label: "Plume d'oie" }];
    expect((await jouer("Je la caresse avec une plume.", s)).dits[0]).toMatchObject({ moyen: { nom: "une plume" } });
  });
});
