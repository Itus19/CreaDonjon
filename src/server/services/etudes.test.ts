import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Etudes } from "@/src/core/rules/etudesEtat";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { grandMonde } from "@/src/core/worldgen/history/grandMondeEssai";
import { lieuEnResume, lieuxDAventureOf } from "@/src/core/worldgen/history/lieuxAventure";
import { blocDesRestes, contenuDuLieu, LIVRE_DU_LIEU } from "@/src/core/worldgen/history/pagesDesLieux";
import { simulateHistory } from "@/src/core/worldgen/history/simulate";
import { savoirsDeLaPage } from "@/src/core/worldgen/savoirsEnVille";
import type { Database } from "@/src/types/database";

/** V4-345 — la base est simulée : la bourse, le sac, la carte ; les villes sont de vraies pages, le monde a une vraie histoire. Les trois histoires du §8.9, de bout en bout. */
const base = { bourse: 0, sac: null as InventoryBlockData | null, scene: null as SceneState | null, fiche: null as unknown, pris: [] as string[], gestes: [] as { kind: string; placeId: string }[], pages: {} as Record<string, unknown>, comprend: false, carte: null as unknown, preuves: 0 };
const nom = (id: string) => ({ brumeval: "Brumeval", marenque: "Marenque" })[id] ?? id;
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: nom(id) })) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async (_s: unknown, [id]: string[]) => (base.pages[id!] ? [{ data: base.pages[id!] }] : []) }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({ currentDate: null }) }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => base.fiche }));
vi.mock("@/src/server/services/credit", () => ({ enServitude: () => false }));
vi.mock("@/src/server/services/fabrication", () => ({ recetteADonner: async () => ({ cle: "longsword", nom: "une épée longue" }) }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async (_s: unknown, p: { placeId: string }, faits: { kind: string }[]) => void base.gestes.push(...faits.map((f) => ({ kind: f.kind, placeId: p.placeId }))) }));
vi.mock("@/src/server/services/justice", () => ({ prisDansLOmbre: async (_s: unknown, p: { delit: string; scene: SceneState }) => (base.pris.push(p.delit), { scene: p.scene }) }));
vi.mock("@/src/server/services/lieuxAlentour", () => ({ lireLaCarte: async () => base.carte }));
vi.mock("@/src/server/services/lieuxAventure", () => ({ lieuDUneChronique: async () => "Une tour, au nord.", pageConnue: (map: { placePages?: { placeId: string; entity: { id: string } }[] }, l: { id: string }) => map.placePages?.find((x) => x.placeId === l.id)?.entity.id ?? null }));
vi.mock("@/src/server/services/pagesDesRecits", () => ({ preuveDuLieu: async () => (base.preuves++, ["Les traces sur place disent ce qui s'est passé : la famine."]) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => base.bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => ((base.bourse += cp), true) }));
vi.mock("@/src/server/services/sacEcriture", () => ({ loadInventory: async () => (base.sac ? { data: base.sac } : null), writeInventory: async (_s: unknown, _sac: unknown, data: InventoryBlockData) => ((base.sac = data), {}) }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));

const { lireTonSavoir, rejouerLesSavoirsPortes, repondreSurLeSavoir, vivreDeSesEtudes } = await import("./etudes");
const client = {} as SupabaseClient<Database>;

const monde = { ...grandMonde(), savoirs: "alive" as const, cultures: [{ id: "c-1", name: "Skips" }], sites: grandMonde().sites.map((s) => ({ ...s, cultureId: "c-1" })) };
const resume = simulateHistory(monde, { years: 500 }).summary!;
const [ville] = lieuxDAventureOf(monde, { events: [{ kind: "ruin", year: 700, siteId: "h-1", stateId: null, reason: "famine", foundedYear: 500 }], ruins: [["h-1", "Kisber", ["b-3", 21]]], pastStates: [] });
const ruine = ville!;
const histoire = { ...resume, places: [lieuEnResume(ruine)], ruinLore: [[ruine.ruinSiteId!, "shipwrights"]] as typeof resume.ruinLore };
const TRAITE = () => blocDesRestes(contenuDuLieu(ruine, monde, histoire), new Map()).items.find((i) => i.id === LIVRE_DU_LIEU)!;

const trace = (key: string) => ({ key, since: 900, crisis: "defeat", borrowed: false });
const page = (traces: string[], plus: object = {}, present: object = {}) =>
  zSettlementBlockData.parse({ __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland", resources: ["metal", "timber"], history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, mores: [0, 0, 0, 0, 0, 0], knowledge: 1, traces: traces.map(trace), ...present }, ...plus });
type Page = ReturnType<typeof page>;
const BRUMEVAL = page(["fine_metal"], {}, { labour: [{ sector: "workshops", owner: "guild", bond: "apprenticeship", wage_setter: "guild", entry: "guild_closed" }] });
const MARENQUE = page([]);
const PORT = page(["writing"], { townFeatures: { port: true } });
const TEMPLE = page(["medicine", "writing"], {}, { society: { classes: [0, 0, 0, 0, 0], institutions: [{ key: "temple_order", since: 900, force: 8, origin: "custom" }] } });

const enVille = (s: SceneState | null, cityId: string, settlement: Page, jour: number, plus: object = {}): SceneState =>
  ({
    ...(s ?? emptyScene("place", { day: jour, hour: 8, minute: 0 })),
    time: { day: jour, hour: 8, minute: 0 },
    life: { locationId: "place", cityId, placeType: "market", settlement, workers: [], agenda: [], regime: null, computed: [], news: [] },
    ...plus,
  }) as unknown as SceneState;
const fiche = (classes: string[] = []) => ({ rulesetId: "r", characterData: { classes: classes.map((key) => ({ class: { kind: "rule", key } })) }, spellcastingData: { known: base.comprend ? [{ ref: { kind: "rule", key: "comprehend-languages" } }] : [] }, inventoryData: base.sac, sheet: { grantedSpells: [], skills: { religion: { proficiency: "none" } } } }) as never;
const qui = { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Le personnage", callerId: "u", sessionEventId: "e" } as never as Omit<Parameters<typeof repondreSurLeSavoir>[1], "scene" | "texte" | "fiche">;
const dire = (s: SceneState, texte: string, f = fiche()) => repondreSurLeSavoir(client, { ...qui, fiche: f, scene: s, texte });
const minuit = (s: SceneState, jour: number) => vivreDeSesEtudes(client, { ...qui, scene: { ...s, time: { ...s.time, day: jour } } });
const etudes = (s: SceneState): Etudes => zSceneState.shape.etudes.parse(s.etudes)!.pj!;
const sac = (items: InventoryBlockData["items"]): InventoryBlockData => ({ __v: 1, items, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });

beforeEach(() => void Object.assign(base, { bourse: 0, sac: null, scene: null, fiche: null, pris: [], gestes: [], pages: { brumeval: BRUMEVAL }, comprend: false, preuves: 0, carte: { map: { world: monde, history: histoire, places: [] } } }));

describe("les trois histoires du §8.9, avec un personnage (V4-345)", () => {
  it("un secret de guilde qui s'en va : reçu, il l'apprend en cinquante jours, le porte à Marenque, et Brumeval finit par le savoir", async () => {
    const dehors = await dire(enVille(null, "brumeval", BRUMEVAL, 100), "Je me mets en apprentissage : j'apprends le beau métal.");
    expect(dehors.faits.join()).toContain("la guilde n'enseigne qu'à qui elle a reçu");
    const recu = enVille(null, "brumeval", BRUMEVAL, 100, { metiers: { pj: { jour: 100, communes: [], recu: [{ cityId: "brumeval", secteur: "workshops" }] } } });
    const debut = await dire(recu, "Je me mets en apprentissage : j'apprends le beau métal.");
    expect(etudes(debut.scene).lecon).toMatchObject({ par: "guild", quoi: { savoir: "fine_metal", garde: true } });
    const prix = etudes(debut.scene).lecon!.prixCp;
    base.bourse = prix * 60;
    const fin = await minuit(debut.scene, 150);
    expect(base.bourse).toBe(prix * 10);
    expect(etudes(fin.scene)).toMatchObject({ savoirs: [{ savoir: "fine_metal", cityId: "brumeval", garde: true }], outils: ["smiths-tools"] });

    const surPlace = await dire(fin.scene, "J'enseigne aux gens d'ici le beau métal.");
    expect(base.pris).toEqual(["smuggling"]);
    expect(surPlace.scene.etudes).toEqual(fin.scene.etudes);

    const avant = base.bourse;
    let vus = 0;
    for (let jour = 200; jour < 230; jour++) {
      base.gestes = [];
      const r = await dire(enVille(fin.scene, "marenque", MARENQUE, jour), "J'enseigne aux gens d'ici le beau métal.");
      expect(savoirsDeLaPage(r.scene.life!.settlement)!.savoirs.map((s) => s.savoir)).toEqual(["fine_metal"]);
      expect(base.gestes[0]).toEqual({ kind: "service_rendu", placeId: "marenque" });
      if (base.gestes.some((g) => g.kind === "trahison" && g.placeId === "brumeval")) {
        vus++;
        expect(r.faits.join()).toContain("À Brumeval");
        expect(zSceneState.shape.justice.parse(r.scene.justice)).toBeDefined();
      }
    }
    expect(base.bourse).toBeGreaterThan(avant);
    expect(vus).toBeGreaterThan(5);
    expect(vus).toBeLessThan(30);
  });

  it("un savoir perdu et retrouvé : le traité de la ruine, le scribe, et la charpente renaît au port", async () => {
    base.sac = sac([{ ...TRAITE(), concealed: undefined }]);
    const illettree = await dire(enVille(null, "marenque", MARENQUE, 100), "Je lis le livre ancien.");
    expect(illettree.faits.join()).toContain("Personne ici ne lit");
    const port = enVille(null, "port", PORT, 110);
    expect((await dire(port, "Je lis le livre ancien.")).faits.join()).toContain("Un scribe d'ici");
    expect((await dire(port, "Je fais traduire le livre par un scribe.")).faits.join()).toContain("ne les a pas");
    base.bourse = 100_000;
    const lu = await dire(port, "Je fais traduire le livre par un scribe.");
    expect(base.bourse).toBeLessThan(100_000);
    expect(lu.faits.join()).toContain("traité de la charpente navale");
    expect(etudes(lu.scene).savoirs).toEqual([{ savoir: "shipwrights", garde: false, jour: 110 }]);
    expect(base.sac!.items[0]).toMatchObject({ label: "Traité ancien de la charpente navale", book: { read: { kind: "knowledge", knowledge: "shipwrights" } } });

    // Sans port, rien ne naît, et le traité reste au sac.
    const manque = await dire(enVille(lu.scene, "marenque", MARENQUE, 120), "Je remets le traité aux gens d'ici.");
    expect(manque.faits.join()).toContain("un port");
    expect(base.sac!.items).toHaveLength(1);
    const prime = base.bourse;
    const rendu = await dire(lu.scene, "Je remets le traité aux gens d'ici.");
    expect(rendu.faits.join()).toContain("renaît");
    expect(base.bourse).toBeGreaterThan(prime);
    expect(base.sac!.items).toHaveLength(0);
    // Il revient plus tard : la page relue n'en dit rien, la scène le rejoue ; ailleurs, rien.
    const retour = rejouerLesSavoirsPortes(enVille(rendu.scene, "port", PORT, 400));
    expect(savoirsDeLaPage(retour.life!.settlement)!.savoirs.map((s) => s.savoir)).toEqual(["writing", "shipwrights"]);
    const ailleurs = enVille(rendu.scene, "marenque", MARENQUE, 400);
    expect(rejouerLesSavoirsPortes(ailleurs)).toBe(ailleurs);
    expect((await dire(retour, "J'enseigne aux gens d'ici la charpente navale.")).faits.join()).toContain("On sait déjà ici");
  });

  it("V5-65 : dans la rue d'une ville qui écrit, un scribe lit le livre", async () => {
    base.sac = sac([{ ...TRAITE(), concealed: undefined }]);
    base.bourse = 100_000;
    const port = enVille(null, "port", PORT, 110);
    const lu = await dire({ ...port, life: { ...port.life!, placeType: "street" } }, "Je fais traduire le livre par un scribe.");
    expect(lu.faits.join()).toContain("traité de la charpente navale");
  });

  it("un savoir tenu par un clergé : le temple n'enseigne la médecine qu'aux siens", async () => {
    const s = enVille(null, "temple", TEMPLE, 100);
    expect((await dire(s, "Je veux apprendre la médecine.")).faits.join()).toContain("le temple n'enseigne qu'aux siens");
    expect(etudes((await dire(s, "Je veux apprendre la médecine.", fiche(["cleric"]))).scene).lecon).toMatchObject({ par: "temple" });
  });
});

describe("lire, apprendre une langue, et la carte (V4-345)", () => {
  it("un sort qui fait tout comprendre ouvre le livre, sans scribe", async () => {
    base.sac = sac([TRAITE()]);
    base.comprend = true;
    expect((await dire(enVille(null, "marenque", MARENQUE, 100), "Je lis le livre ancien.", fiche())).faits.join()).toContain("charpente navale");
    expect(base.bourse).toBe(0);
  });
  it("une langue morte ne se rend que là où la foi s'y récite encore, ou dans une école (V4-381)", async () => {
    const livre = TRAITE();
    base.sac = sac([{ ...livre, book: { ...livre.book!, language: { key: "c-morte", name: "Soumi", dead: 700 } } }]);
    base.bourse = 100_000;
    const avec = (cult: string) => zSettlementBlockData.parse({ ...PORT, history_present: { ...PORT.history_present, languages: { people: { key: "c-1", name: "Skips" }, cult: { key: cult, name: "x" } } } });
    const ailleurs = await dire(enVille(null, "port", avec("c-1"), 100), "Je fais traduire le livre par un scribe.");
    expect(ailleurs.faits.join()).toContain("Plus personne ne la parle");
    expect(base.bourse).toBe(100_000);
    const temple = await dire(enVille(null, "port", avec("c-morte"), 100), "Je fais traduire le livre par un scribe.");
    expect(temple.faits.join()).toContain("traité de la charpente navale");
  });
  it("on apprend la langue de son livre là où l'on lit, puis on le lit seul", async () => {
    base.sac = sac([TRAITE()]);
    const debut = await dire(enVille(null, "port", PORT, 100), "Je prends des leçons : je veux apprendre la langue du peuple de Skips.");
    base.bourse = 1_000_000;
    const fin = await minuit(debut.scene, 150);
    expect(etudes(fin.scene).langues).toEqual([{ key: "c-1", name: "Skips" }]);
    expect((await dire(enVille(fin.scene, "marenque", MARENQUE, 160), "Je lis le livre ancien.")).faits.join()).toContain("traité");
  });
  it("un livre qu'on ne lit pas se vend là où l'on lit, et ne vaut rien ailleurs", async () => {
    base.sac = sac([TRAITE()]);
    expect((await dire(enVille(null, "marenque", MARENQUE, 100), "Je vends le livre ancien.")).faits.join()).toContain("n'y vaut rien");
    const r = await dire(enVille(null, "port", PORT, 100), "Je cède le livre ancien à qui sait lire ici.");
    expect(r.faits.join()).toContain("On prend le livre");
    expect(base.bourse).toBeGreaterThan(0);
    expect(base.sac!.items).toEqual([]);
    expect((await dire(enVille(null, "port", PORT, 100), "Je vends le livre.")).faits).toEqual([]);
  });
  it("un monde simple, une phrase ordinaire, un livre ordinaire : le moteur se tait", async () => {
    const simple = page(["fine_metal"], {}, { knowledge: undefined });
    for (const t of ["J'apprends le beau métal.", "Quels savoirs ici ?", "J'enseigne aux gens d'ici le beau métal."]) expect((await dire(enVille(null, "x", simple, 1), t)).faits, t).toEqual([]);
    for (const t of ["J'apprends la nouvelle.", "Je lis le livre."]) expect((await dire(enVille(null, "x", MARENQUE, 1), t)).faits, t).toEqual([]);
  });
  it("la carte dit ce qu'on sait ici, et ne montre rien d'un livre qu'on n'a pas lu", async () => {
    base.sac = sac([TRAITE()]);
    base.scene = enVille(null, "brumeval", BRUMEVAL, 100);
    base.fiche = fiche();
    const lignes = JSON.stringify(await lireTonSavoir(client, { campaignId: "c", userId: "u", locale: "fr" }));
    expect(lignes).toContain("Le beau métal");
    expect(lignes).not.toMatch(/charpente|shipwrights/);
    base.scene = enVille(null, "brumeval", page([], {}, { knowledge: undefined }), 100);
    expect(await lireTonSavoir(client, { campaignId: "c", userId: "u", locale: "fr" })).toEqual([]);
  });
});

describe("les inscriptions d'un lieu (V4-383)", () => {
  const vrien = { key: "c-vrie", name: "Vriens" };
  const parle = (cle: string, s: SceneState): SceneState => ({ ...s, langues: { pj: { origine: { key: cle, name: cle }, choisies: [], regles: [], dites: [] } } }) as unknown as SceneState;
  const devant = (cle: string) => parle(cle, { ...emptyScene("la-ruine", { day: 10, hour: 9, minute: 0 }) } as SceneState);
  const auCran = (langues: "peoples" | "simple") => (base.carte = { map: { world: { ...monde, langues }, history: histoire, placePages: [{ placeId: ruine.id, entity: { id: "la-ruine" } }], places: [] } });
  it("sans en lire la langue, rien n'en est lu ni dit ; on les recopie, et un scribe rend la copie", async () => {
    auCran("peoples");
    const vu = await dire(devant("c-vrie"), "Je lis les inscriptions.");
    expect(vu.faits.join()).toContain("ne lit pas");
    expect([vu.faits.join().includes("famine"), base.preuves]).toEqual([false, 0]);
    const copie = await dire(devant("c-vrie"), "Je recopie les inscriptions.");
    expect(etudes(copie.scene).copies).toEqual([{ from: ruine.id, nom: ruine.name, language: { key: "c-1", name: "Skips" } }]);
    base.bourse = 1_000;
    const ville = { ...TEMPLE, history_present: { ...TEMPLE.history_present!, languages: { people: vrien } } };
    const rendue = await dire(parle("c-vrie", enVille(copie.scene, "port", ville, 12, { locationId: "place" })), "Je fais traduire les inscriptions par un scribe.");
    expect(rendue.faits.join()).toContain("famine");
    expect(base.bourse).toBeLessThan(1_000);
    expect(etudes(rendue.scene).copies).toEqual([]);
  });
  it("qui en parle la langue les lit sur place ; au réglage simple, le moteur n'en dit rien de plus", async () => {
    auCran("peoples");
    expect((await dire(devant("c-1"), "Je lis les inscriptions.")).faits.join()).toContain("famine");
    auCran("simple");
    expect((await dire(devant("c-vrie"), "Je lis les inscriptions.")).faits).toEqual([]);
  });
});

describe("les sorts perdus et ceux d'ici (V5-38)", () => {
  const magique = { ...resume, places: [lieuEnResume(ruine)], present: { ...resume.present!, spells: { found: [["boule", "Boule d'Ael", 5, 640, "h-1", "Edmira"]], towns: [], ruins: [["h-1", [0]]] } as NonNullable<NonNullable<typeof resume.present>["spells"]> } };
  const GRIMOIRE = () => blocDesRestes(contenuDuLieu(ruine, monde, magique), new Map()).items.find((i) => i.id === LIVRE_DU_LIEU)!;
  const mage = (known: string[] = []) => ({ ...(fiche() as unknown as object), competences: { magie: { recettes: {} } }, inventoryData: base.sac, spellcastingData: { known: known.map((key) => ({ ref: { kind: "rule", key } })) } }) as unknown as ReturnType<typeof fiche>;
  const carteDuJoueur = () => lireTonSavoir(client, { campaignId: "c", userId: "u", locale: "fr" });

  it("le grimoire d'une ruine ne dit rien avant d'être lu ; lu, il nomme le sort, et la carte propose de l'étudier", async () => {
    base.carte = { map: { world: monde, history: magique, places: [] } } as never;
    base.sac = sac([GRIMOIRE()]);
    base.scene = enVille(null, "port", PORT, 100);
    base.fiche = mage();
    expect(JSON.stringify([base.sac, await carteDuJoueur()])).not.toMatch(/Boule|boule|Edmira/);
    base.bourse = 100_000;
    const r = await dire(base.scene, "Je fais traduire le livre par un scribe.");
    expect(r.faits.join()).toContain("Boule d'Ael, un sort que Edmira trouva en l'an 640");
    expect(base.sac!.items[0]).toMatchObject({ label: "Grimoire ancien (Boule d'Ael)", book: { read: { kind: "spell", spell: "boule" } } });
    base.fiche = mage();
    expect((await carteDuJoueur())[0]).toMatchObject({ texte: "Ton grimoire garde un sort perdu : Boule d'Ael.", gestes: [{ cle: "sort" }] });
  });
  it("la carte dit les sorts qu'on enseigne ici, sans le réglage des savoirs ; avec la magie des règles, rien", async () => {
    base.scene = enVille(null, "marenque", page([], {}, { knowledge: undefined, spells: { known: [["boule", "Boule d'Ael", 5]] } }), 100);
    base.fiche = mage();
    expect(await carteDuJoueur()).toMatchObject([{ ville: "Marenque", texte: expect.stringContaining("Boule d'Ael (5 points)") }]);
    base.fiche = mage(["boule"]);
    expect((await carteDuJoueur())[0]!.gestes).toEqual([]);
    base.fiche = fiche();
    expect(await carteDuJoueur()).toEqual([]);
  });
});
