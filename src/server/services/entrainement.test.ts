import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lecteurDeCompetences, type CatalogueDeCompetences } from "@/src/core/rules/competences";
import { heuresPour } from "@/src/core/rules/pratique";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { defaultRuntimeState, type RuntimeState } from "@/src/core/schemas/runtimeState";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "./characterActions";

/** V5-29 — le geste long, la base simulée : la source, le prix, les heures et le temps qui passe. */
vi.mock("server-only", () => ({}));
let etat: RuntimeState;
let maitresse: RuntimeState;
let amitie: number | null;
let bourse: number;
let present: { id: string; nom: string } | null;
vi.mock("./characterActions", () => ({ getOrInitializeRuntimeState: async () => ({ state: etat }), itemLabel: (i: { label: string }) => i.label }));
vi.mock("./runtimeState", () => ({ applyRuntimeStateChange: async (_s: unknown, p: { patch: Partial<RuntimeState> }) => void (etat = { ...etat, ...p.patch }) }));
/** V5-32 : les sorts que le personnage vient d'apprendre, et la fiche de Boule d'Ael (5 points). */
const appris: string[] = [];
/** La ville dont on foule les rues, quand la scène ne la porte pas. */
let rue: unknown = null;
vi.mock("./sceneLife", () => ({ dansSaVille: async (_s: unknown, s: SceneState) => (rue ? { ...s, life: { locationId: s.locationId, cityId: s.locationId, settlement: rue } } : s) }));
vi.mock("./recettes", () => ({ savoirLeSort: async (_s: unknown, _c: unknown, cle: string) => (appris.push(cle), true) }));
vi.mock("./objetsQuiLancent", () => ({ sortsDesObjets: (c: { parchemins?: string[] }) => (c.parchemins ?? []).map((spellKey) => ({ spellKey, lancer: { consomme: true } })) }));
vi.mock("./referenceChips", () => ({ resolveRuleNames: async (_s: unknown, _r: string, _l: string, cles: string[]) => new Map(cles.map((c) => [c, "Boule d'Ael"])) }));
vi.mock("./rules", () => ({ resolveEntryBlocksInRuleset: async () => ({ blocksByType: new Map([["spell_casting", { level: 3, school: "Evocation", classes: [], casting_time: { unit: "action", amount: 1 }, range: { kind: "self" }, duration: { unit: "instantaneous" }, concentration: false, components: ["V"], ritual: false, recipe: { cost: 5, skills: ["t-forge"] } }]]) }) }));
vi.mock("./pratique", () => ({ apprentissageDe: async () => ({}) }));
vi.mock("./biens", () => ({ presentNomme: async () => present }));
vi.mock("./etudes", () => ({ dejaPris: () => false }));
vi.mock("./maisonDuPersonnage", () => ({ lireLaBourse: async () => bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => ((bourse += cp), true) }));
let desSaFiche = 0;
vi.mock("./viesDesPnj", () => ({ heuresDuPnj: async () => ({ "t-forge": desSaFiche }) }));
vi.mock("./recueilDesFaits", () => ({ dire: (f: { texte: string }) => f.texte }));
vi.mock("@/src/server/repos/runtimeState", () => ({ getRuntimeState: async () => ({ state: maitresse }) }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => (amitie === null ? [] : [{ axes: { friendship_hostility: amitie } }]) }));

const { tourDEntrainement } = await import("./entrainement");
const JEU: CatalogueDeCompetences = [
  { key: "t-forge", name: "Forge", family: "metiers" },
  { key: "t-arc", name: "Arcs", family: "armes", weapons: ["longbow"], book_max: 3 },
];
const ELFIQUE = { key: "elvish", name: "elfique" };
const manuel = (level: number) => ({ id: "livre", qty: 1, label: "Le Livre des enclumes", manual: { skill: "t-forge", level, language: ELFIQUE } });
const ctx = (items: unknown[] = []) =>
  ({ entityId: "pj", campaignId: "c", worldId: "m", entityName: "Ael", inventoryData: { items }, weaponByKey: {}, ruleNameByKey: {}, competences: { catalogue: JEU, lecteur: lecteurDeCompetences(JEU, {}), dons: [] } }) as unknown as CharacterActionContext;
const langues = { pj: { origine: { key: "common", name: "commun" }, choisies: [], regles: ["elvish"], dites: [] } };
const scene = (plus: Partial<SceneState> = {}): SceneState => ({ ...emptyScene("clairiere"), time: { day: 10, hour: 8, minute: 0 }, ...plus });
const jouer = (texte: string, p: { ctx?: CharacterActionContext; scene?: SceneState; faim?: boolean; minutesEcrites?: number | null } = {}) =>
  tourDEntrainement({} as SupabaseClient<Database>, { ctx: p.ctx ?? ctx(), scene: p.scene ?? scene(), texte, campaignId: "c", callerId: "u", minutesEcrites: p.minutesEcrites ?? null, faim: p.faim ?? false });

beforeEach(() => {
  etat = defaultRuntimeState();
  maitresse = { ...defaultRuntimeState(), practice: { hours: { "t-forge": heuresPour(9) } } };
  amitie = null;
  rue = null;
  bourse = 100_000;
  present = { id: "pnj", nom: "Odile" };
});

describe("s'entraîner auprès de quelqu'un", () => {
  const PHRASE = "Je m'entraîne à la forge avec Odile pendant trente jours";
  it("trente jours auprès d'une maîtresse de niveau 9 : 480 heures, trente journées payées, l'horloge avance d'autant", async () => {
    const r = await jouer(PHRASE);
    expect(etat.practice?.hours["t-forge"]).toBe(480);
    expect(r).toMatchObject({ jours: 30, minutes: 29 * 1440 + 480 });
    expect(r?.faits[0]).toContain("480 h gagnées, niveau 7");
    expect(bourse).toBe(100_000 - 30 * 100);
  });
  it("une amie ne fait rien payer ; une ennemie refuse, sauf si le renom a ouvert sa porte", async () => {
    amitie = 60;
    await jouer(PHRASE);
    expect(bourse).toBe(100_000);
    amitie = -60;
    expect((await jouer(PHRASE))?.minutes).toBeNull();
    const savoir = { ventes: [], recettes: [], depenses: [{ personne: "pnj", groupe: "g", quoi: "lecon" as const, cout: 5, heure: 1 }] };
    expect((await jouer(PHRASE, { scene: scene({ savoir, time: { day: 60, hour: 8, minute: 0 } }) }))?.jours).toBeGreaterThan(0);
    expect(bourse).toBe(100_000);
  });
  it("qui ne sait rien là-dessus n'enseigne rien ; la bourse arrête les leçons", async () => {
    bourse = 250;
    const r = await jouer(PHRASE);
    expect(r).toMatchObject({ jours: 2 });
    expect(r?.faits[0]).toContain("La bourse ne paie pas une leçon de plus.");
    maitresse = defaultRuntimeState();
    expect((await jouer(PHRASE))?.faits[0]).toContain("Odile n'a rien à apprendre");
    // V5-47 : un PNJ enseigne ce que disent les heures de sa fiche.
    desSaFiche = 1_700;
    bourse = 100_000;
    expect((await jouer(PHRASE))?.jours).toBe(30);
    desSaFiche = 0;
  });
  it("l'appel aux armes qui approche l'interrompt", async () => {
    const devoirs = { pj: { jour: 10, habite: null, guerres: [], appel: { cityId: "v", limite: 20 } } };
    const r = await jouer(PHRASE, { scene: scene({ devoirs }) });
    expect(r?.jours).toBe(9);
    expect(r?.faits[0]).toContain("l'appel aux armes");
  });
});

describe("s'entraîner dans un livre", () => {
  const PHRASE = "J'étudie la forge dans mon traité pendant dix jours";
  beforeEach(() => void (present = null));
  it("un traité elfique ne s'étudie pas sans Elfique 6", async () => {
    etat = { ...etat, practice: { hours: { "language:elvish": heuresPour(5) } } };
    const refus = await jouer(PHRASE, { ctx: ctx([manuel(8)]), scene: scene({ langues }) });
    expect(refus).toMatchObject({ minutes: null });
    expect(refus?.faits[0]).toContain("au niveau 6 : elfique");
    etat = { ...etat, practice: { hours: { "language:elvish": heuresPour(6) } } };
    await jouer(PHRASE, { ctx: ctx([manuel(8)]), scene: scene({ langues }) });
    expect(etat.practice?.hours["t-forge"]).toBe(120);
  });
  it("un simple livre se contente du niveau 4 ; sans livre ni école, rien", async () => {
    etat = { ...etat, practice: { hours: { "language:elvish": heuresPour(4) } } };
    expect((await jouer(PHRASE, { ctx: ctx([manuel(5)]), scene: scene({ langues }) }))?.jours).toBe(10);
    expect((await jouer(PHRASE))?.faits[0]).toContain("Aucun livre à portée");
  });
});

describe("s'entraîner sans aide", () => {
  beforeEach(() => void (present = null));
  it("la moitié des heures ; deux heures écrites n'en prennent que deux ; la faim borne à trente jours", async () => {
    expect(await jouer("Je m'entraîne à l'arc pendant deux heures", { minutesEcrites: 120 })).toMatchObject({ minutes: 120 });
    expect(etat.practice?.hours["t-arc"]).toBe(1);
    expect((await jouer("Je m'entraîne à la forge pendant 60 jours", { faim: true }))?.jours).toBe(30);
  });
  it("sans compétence nommée, le moteur demande ; avec des classes, il ne répond pas", async () => {
    expect((await jouer("Je m'entraîne pendant dix jours"))?.faits[0]).toContain("À quoi");
    const avecClasses = ctx();
    delete avecClasses.competences;
    expect(await jouer("Je m'entraîne à l'arc pendant dix jours", { ctx: avecClasses })).toBeNull();
  });
});

describe("étudier un sort (V5-32)", () => {
  const CLE = "recipe:boule";
  const mage = (p: { connus?: string[]; parchemins?: string[] } = {}) => {
    const c = ctx();
    return { ...c, competences: { ...c.competences!, magie: { recettes: {} } }, spellcastingData: { known: (p.connus ?? []).map((key) => ({ ref: { kind: "rule", key }, origin: "recipe" })) }, parchemins: p.parchemins } as unknown as CharacterActionContext;
  };
  beforeEach(() => void (appris.length = 0));
  it("auprès d'une personne qui le sait, il s'apprend, et les leçons se paient", async () => {
    maitresse = { ...defaultRuntimeState(), practice: { hours: { [CLE]: 20 } } };
    const r = await jouer("J'étudie Boule d'Ael avec Odile pendant dix jours", { ctx: mage() });
    expect(r).toMatchObject({ jours: 2 });
    expect(r?.faits[0]).toContain("sait désormais le lancer");
    expect(appris).toEqual(["boule"]);
    expect(bourse).toBe(100_000 - 2 * 100);
  });
  it("qui ne le sait pas ne l'enseigne pas ; un parchemin suffit à l'apprendre", async () => {
    const PHRASE = (avec: string) => `J'étudie Boule d'Ael ${avec} pendant dix jours`;
    expect((await jouer(PHRASE("avec Odile"), { ctx: mage({ parchemins: ["boule"] }) }))?.faits[0]).toContain("Odile ne connaît pas ce sort");
    present = null;
    expect(await jouer(PHRASE("dans mon parchemin"), { ctx: mage({ parchemins: ["boule"] }) })).toMatchObject({ jours: 2 });
    expect(appris).toEqual(["boule"]);
  });
  it("V5-38 : la ville tient ce sort de son histoire, un maître l'enseigne et se paie ; au ban, personne n'ose ; ailleurs, rien", async () => {
    present = null;
    const ville = (traces: unknown[] = []) => scene({ life: { locationId: "clairiere", cityId: "v", settlement: { population: 500, history_present: { spells: { known: [["boule", "Boule d'Ael", 5]] }, traces } } } } as unknown as Partial<SceneState>);
    const PHRASE = "J'étudie le sort Boule d'Ael avec un maître pendant dix jours";
    expect((await jouer(PHRASE, { ctx: mage(), scene: ville([{ key: "magic_ban" }]) }))?.faits[0]).toContain("au ban");
    expect(appris).toEqual([]);
    expect(await jouer(PHRASE, { ctx: mage(), scene: ville() })).toMatchObject({ jours: 2 });
    expect(appris).toEqual(["boule"]);
    expect(bourse).toBe(100_000 - 2 * 100);
  });
  it("V5-38 : dans la rue, où la scène ne porte pas la ville, on trouve les mêmes maîtres", async () => {
    present = null;
    rue = { population: 500, history_present: { spells: { known: [["boule", "Boule d'Ael", 5]] }, traces: [] } };
    expect(await jouer("Je demande à un maître de m'enseigner Boule d'Ael", { ctx: mage() })).toMatchObject({ jours: 1 });
    expect(bourse).toBe(100_000 - 100);
    // Une demande qui ne nomme rien de connu parle d'autre chose : elle n'est pas un entraînement raté.
    expect(await jouer("Je demande à Jean de m'apprendre la nouvelle", { ctx: mage() })).toBeNull();
  });
  it("V5-38 : un grimoire de ruine déjà lu s'étudie comme un parchemin", async () => {
    present = null;
    const c = mage();
    const grimoire = { id: "g", qty: 1, label: "Grimoire ancien", book: { from: "lieu", language: ELFIQUE, read: { kind: "spell", spell: "boule" } } };
    const r = await jouer("J'étudie Boule d'Ael dans mon grimoire pendant dix jours", { ctx: { ...c, inventoryData: { items: [grimoire] } } as unknown as CharacterActionContext });
    expect(r).toMatchObject({ jours: 2 });
    expect(appris).toEqual(["boule"]);
    expect(bourse).toBe(100_000);
  });
  it("seul·e, on affine un sort qu'on sait déjà", async () => {
    present = null;
    const r = await jouer("Je m'entraîne à Boule d'Ael pendant cinq jours", { ctx: mage({ connus: ["boule"] }) });
    expect(etat.practice?.hours[CLE]).toBe(60);
    expect(r?.faits[0]).toContain("un point de moins");
    expect(appris).toEqual([]);
  });
});

describe("apprendre une langue (V5-48)", () => {
  it("dix jours avec quelqu'un du pays, là où on l'entend : 160 heures de cette langue", async () => {
    present = null;
    const settlement = { population: 500, history_present: { languages: { people: { key: "c-elfe", name: "Ael'or" } } } };
    const enVille = scene({ life: { locationId: "clairiere", cityId: "v", settlement }, langues: { pj: { origine: { key: "c-vrie", name: "Vriens" }, choisies: [], regles: [], dites: [], heures: {} } } } as unknown as Partial<SceneState>);
    const r = await jouer("Je prends des leçons d'Ael'or avec un maître pendant dix jours", { scene: enVille });
    expect(etat.practice?.hours["language:c-elfe"]).toBe(160);
    expect(r?.faits[0]).toContain("Ael'or : 160 h gagnées");
  });
});
