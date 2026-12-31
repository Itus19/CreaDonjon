import { beforeEach, describe, expect, it, vi } from "vitest";
import { zVueDuTableau } from "@/src/i18n/guildeFr";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { accueillir, fonder } from "@/src/core/rules/compagnie";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { FaitProche } from "@/src/core/rules/tamisDuPresent";
import type { QuestBlockData } from "@/src/core/schemas/blocks/quest";

/** V4-24 — Câblage : ce qu'on lit selon le tour, ce qui se coche et ce qui s'offre. Les règles sont testées dans `src/core/rules/quetesDuTour.test.ts` et `soloQuests.test.ts`. */
const MIRA = "11111111-1111-4111-8111-111111111111";
const BLOC = "22222222-2222-4222-8222-222222222222";
const GARIN = "33333333-3333-4333-8333-333333333333";
const PJ = "99999999-9999-4999-8999-999999999999";

let mj = true;
let scene: SceneState | null = null;
let quetes: { bloc: { id: string; entity_name: string }; data: QuestBlockData; titre: string }[] = [];
let amitie = 0;
let evenements: unknown[] = [];
let blocs: Record<string, unknown[]> = {};
let affaires: unknown[] = [];
let prime: unknown = null;
let aide: unknown = null;
let refus: { ok: false; raison: string } | null = null;
let lectures: string[] = [];
const cochees: { ids: string[]; actor: string }[] = [];
const offres: Record<string, unknown>[] = [];
const dejouees: string[] = [];
let maison: unknown = null;
let sansMaison: unknown = null;
let affiches: unknown[] = [];
let bourse = 0;
const ecrits: unknown[] = [];
const affichees: unknown[] = [];
const lies: unknown[] = [];
const depenses: number[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/soloQuests", () => ({
  ecrireEvenement: async (_s: unknown, p: { payload: unknown }) => (ecrits.push(p.payload), "ev"),
  estLeMjDeLaPartie: async () => mj,
  lireLesQuetes: async () => quetes,
  journal: (e: unknown) => e,
  cocherDansLaQuete: async (_s: unknown, p: { objectiveIds: string[]; actor: string; quete: { data: QuestBlockData; titre: string } }) => {
    cochees.push({ ids: [...p.objectiveIds], actor: p.actor });
    return { ok: true, fait: `coché : ${p.objectiveIds.join(",")}`, reussie: p.quete.data.objectives.every((o) => o.done || p.objectiveIds.includes(o.id)) };
  },
  offrirQuete: async (_s: unknown, p: { affiche?: unknown; offre: Record<string, unknown> & { quete?: { title: string; objectives: { text: string }[] } } }) => {
    offres.push(p.offre);
    if (p.affiche) affichees.push(p.affiche);
    return refus ?? { ok: true, blockId: BLOC, title: p.offre.quete?.title ?? "L'anneau perdu", etapes: p.offre.quete?.objectives.map((o) => o.text) ?? ["Retrouver l'anneau"] };
  },
}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    scene = p.state;
  },
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => (lectures.push("fiches"), ids.map((id) => ({ id, name: id === MIRA ? "Mira" : "Garin" }))) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, _ids: string[], types: string[]) => blocs[types[0]!] ?? [],
  listBlocksOfTypeForWorld: async () => (lectures.push("affaires"), affaires),
}));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => ({}) }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => [{ source_entity_id: MIRA, axes: { friendship_hostility: amitie } }] }));
vi.mock("@/src/server/repos/runtimeState", () => ({ listRuntimeStatesForCampaign: async () => [] }));
vi.mock("@/src/server/repos/sessions", () => ({ listJournalDesQuetes: async () => (lectures.push("journal"), evenements) }));
vi.mock("@/src/server/services/absents", () => ({ absentsDontParler: async () => [{ id: GARIN, label: "Garin" }] }));
vi.mock("@/src/server/services/inventoryActions", () => ({ readInventorySnapshot: async () => (lectures.push("sac"), { __v: 1, items: [], containers: [], currency: {} }) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => (depenses.push(cp), true) }));
vi.mock("@/src/server/services/tableauDeGuilde", () => ({ laMaisonIci: async () => maison, panneauSansMaison: async () => sansMaison, lireLeTableau: async () => affiches, pageDeLaVille: (s: SceneState) => (s.voyage ? null : s.locationId) }));
vi.mock("@/src/server/services/intrigues", () => ({
  lierLIntrigue: async () => {},
  contrecarrerIntrigueDeQuete: async (_s: unknown, p: { questBlockId: string }) => (dejouees.push(p.questBlockId), true),
  demanderDeLAide: async () => aide,
}));
vi.mock("@/src/server/services/menaces", () => ({ lierLaMenace: async (_s: unknown, p: unknown) => (lies.push(p), undefined), demanderDeLAideContreUneMenace: async () => null, lireLaPrime: async () => prime, menacesDesBlocs: () => [] }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async (_s: unknown, p: { userId: string }) => (p.userId === "u" ? { entityId: PJ, worldId: "w" } : { refus: "interdit" }) }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s" }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => (lectures.push("graine"), 42) }));
vi.mock("@/src/server/services/turnContext", () => ({ knownAsByTarget: async () => new Map(), resolveMoveTargets: async () => [{ id: "44444444-4444-4444-8444-444444444444", name: "Le moulin" }] }));
vi.mock("@/src/server/services/visibility", () => ({ buildViewerForWorld: async () => ({}) }));

const { cocherALaMain, quetesDuTour } = await import("./quetesDuTour");
const supabase = {} as SupabaseClient<Database>;
const quete = (data: Partial<QuestBlockData>) => ({ bloc: { id: BLOC, entity_name: "L'anneau perdu" }, titre: "L'anneau perdu", data: { __v: 1 as const, state: "in_progress" as const, giver: { kind: "entity" as const, id: MIRA }, objectives: [], rewards: [], prerequisites: [], ...data } });
const jouer = (text: string, plus: Partial<Parameters<typeof quetesDuTour>[1]> = {}) =>
  quetesDuTour(supabase, { worldId: "w", campaignId: "c", sessionId: "s", eventId: "tour", playerEntityId: PJ, callerId: "u", text, detail: {}, entre: false, offrir: true, ...plus });
const don = (label: string, status = "settled") => ({ trade: { direction: "give", status, label }, intent: { target_id: `entity:${MIRA}` } });

beforeEach(() => {
  maison = sansMaison = null;
  affiches = [];
  bourse = 0;
  for (const l of [ecrits, affichees, lies, depenses]) l.length = 0;
  mj = true;
  scene = { ...emptyScene("place"), present: [PJ, MIRA].map((entityId) => ({ entityId, zone: "near" as const })) };
  [quetes, evenements, affaires, lectures] = [[], [], [], []];
  blocs = {};
  amitie = 0;
  prime = aide = refus = null;
  for (const l of [cochees, offres, dejouees]) l.length = 0;
});

describe("quetesDuTour — les étapes", () => {
  const rendre = { id: "o1", text: "Rapporter l'anneau à Mira", done: false, check: { kind: "item_given" as const, name: "Anneau d'argent", entity_id: MIRA } };

  it("« rapporter l'objet » se coche quand l'objet est remis, pas quand la phrase ou le récit le dit", async () => {
    quetes = [quete({ objectives: [rendre] })];
    expect(await jouer("je lui rends l'anneau")).toMatchObject({ faits: [], sceneARelire: false });
    expect(await jouer("je lui rends l'anneau", { detail: don("Anneau d'argent", "refused") })).toMatchObject({ faits: [] });
    expect(cochees).toEqual([]);
    expect(await jouer("je lui rends l'anneau", { detail: don("Anneau d'argent") })).toEqual({ faits: ["coché : o1"], sceneARelire: true, offre: false });
    expect(cochees).toEqual([{ ids: ["o1"], actor: "system" }]);
    // Réussie : l'affaire liée, s'il y en a une, est déjouée.
    expect(dejouees).toEqual([BLOC]);
  });

  it("parler à la personne coche l'étape ; ne rien lui dire, non", async () => {
    quetes = [quete({ giver: null, objectives: [{ id: "o1", text: "Parler à Mira", done: false, check: { kind: "talked_to", entity_id: MIRA } }, { id: "o2", text: "Revenir", done: false }] })];
    await jouer("je regarde Mira");
    expect(cochees).toEqual([]);
    await jouer("« Mira, on m'envoie te voir. »");
    expect(cochees).toEqual([{ ids: ["o1"], actor: "system" }]);
    expect(dejouees).toEqual([]);
  });

  it("un tour sans rien à vérifier ni parole ne lit que la scène et les quêtes", async () => {
    quetes = [quete({ objectives: [{ id: "o1", text: "Convaincre la baronne", done: false }] })];
    expect(await jouer("je marche")).toEqual({ faits: [], sceneARelire: false, offre: false });
    expect(lectures).toEqual([]);
  });
});

describe("quetesDuTour — l'offre", () => {
  it("parler à qui porte une quête du wiki la fait offrir, avec sa carte, sans rien dire d'une somme", async () => {
    quetes = [quete({ state: "not_started" })];
    const r = await jouer("« Bonjour Mira ! »");
    expect(offres).toEqual([{ kind: "existante", blockId: BLOC }]);
    expect(r).toMatchObject({ offre: true });
    expect(r.faits[0]).toContain("Mira confie une tâche au personnage, « L'anneau perdu »");
  });

  it("demander du travail tire une petite quête dont chaque étape se vérifie", async () => {
    const r = await jouer("« Mira, tu aurais du travail pour moi ? »");
    expect(r.offre).toBe(true);
    const tiree = offres[0] as { kind: string; quete: { giverId: string; objectives: { check?: unknown }[] } };
    expect(tiree).toMatchObject({ kind: "nouvelle", quete: { giverId: MIRA } });
    expect(tiree.quete.objectives.every((o) => o.check !== undefined)).toBe(true);
  });

  it("une personne hostile refuse ; une offre refusée par les règles ne se raconte pas", async () => {
    amitie = -80;
    expect(await jouer("« Mira, tu aurais du travail pour moi ? »")).toEqual({ faits: ["Mira ne veut rien confier au personnage."], sceneARelire: false, offre: false });
    expect(offres).toEqual([]);
    amitie = 0;
    refus = { ok: false, raison: "deja_proposee" };
    expect(await jouer("« Mira, tu aurais du travail pour moi ? »")).toMatchObject({ offre: false, faits: ["Mira n'a pas de tâche à confier au personnage aujourd'hui."] });
  });

  it("qui s'inquiète d'une intrigue demande de l'aide quand on lui parle", async () => {
    aide = { donneur: "Mira", title: "Aider Mira", etapes: ["Découvrir qui la menace"] };
    expect(await jouer("« Bonjour Mira ! »")).toMatchObject({ offre: true, faits: [expect.stringContaining("« Aider Mira »")] });
  });

  it("rien n'est offert en combat, ni quand le tour l'interdit, ni sans droit", async () => {
    quetes = [quete({ state: "not_started" })];
    await jouer("« Bonjour Mira ! »", { offrir: false });
    scene = { ...scene!, activeCombatId: "cb" };
    await jouer("« Bonjour Mira ! »");
    mj = false;
    scene = { ...scene, activeCombatId: null };
    await jouer("« Bonjour Mira ! »");
    expect(offres).toEqual([]);
  });

  it("le panneau : aucun ici, puis la prime de la ville, puis une annonce tirée", async () => {
    expect((await jouer("je lis le panneau d'annonces")).faits).toEqual(["Il n'y a pas de panneau d'annonces ici."]);
    blocs = { settlement: [{}] };
    prime = { donneur: null, title: "Prime sur le repaire", etapes: ["Détruire la source"] };
    expect(await jouer("je lis le panneau d'annonces")).toMatchObject({ offre: true, faits: [expect.stringContaining("Prime sur le repaire")] });
    prime = null;
    await jouer("je lis le panneau d'annonces");
    expect(offres.at(-1)).toMatchObject({ kind: "annonce" });
  });
});

describe("cocherALaMain", () => {
  const cocher = (objectiveId: string, plus = {}) => cocherALaMain(supabase, { campaignId: "c", callerId: "u", blockId: BLOC, objectiveId, ...plus });
  beforeEach(() => {
    quetes = [
      quete({
        objectives: [
          { id: "o1", text: "Convaincre la baronne", done: false },
          { id: "o2", text: "Parler à Mira", done: false, check: { kind: "talked_to", entity_id: MIRA } },
          { id: "o3", text: "Partir", done: true },
        ],
      }),
    ];
  });

  it("coche ce que le moteur ne sait pas vérifier, au nom de la personne qui joue", async () => {
    expect(await cocher("o1")).toMatchObject({ ok: true, reussie: false });
    expect(cochees).toEqual([{ ids: ["o1"], actor: "player" }]);
  });

  it("refuse une étape vérifiée par le moteur, déjà faite, d'ailleurs, et toute autre personne", async () => {
    expect(await cocher("o2")).toEqual({ ok: false, raison: "verifiee_par_le_moteur" });
    expect(await cocher("o3")).toEqual({ ok: false, raison: "pas_en_cours" });
    expect(await cocher("o9")).toEqual({ ok: false, raison: "introuvable" });
    expect(await cocher("o1", { blockId: GARIN })).toEqual({ ok: false, raison: "introuvable" });
    expect(await cocher("o1", { callerId: "autre" })).toEqual({ ok: false, raison: "interdit" });
    mj = false;
    expect(await cocher("o1")).toEqual({ ok: false, raison: "interdit" });
    expect(cochees).toEqual([]);
  });
});

describe("quetesDuTour — le tamis du présent (V4-222)", () => {
  const JOUR = 40;
  const incendie: FaitProche = { id: "ev-1", villeId: "place", jour: JOUR - 1, genre: "incendie", gravite: 0.6, sauts: 0, trace: true, phrase: "Un incendie a ravagé plusieurs maisons d'un quartier." };
  const affaire: FaitProche = { id: "intrigue:9", villeId: "place", jour: JOUR - 1, genre: "intrigue", gravite: 0.65, sauts: 0, cache: true, sujets: ["intrigue:9"], personnes: [MIRA], aide: [MIRA], affaire: 9 };
  const avec = (...faits: FaitProche[]) => {
    scene = { ...scene!, time: { ...scene!.time, day: JOUR }, fils: { faits, montres: [] } };
  };

  it("une histoire de la ville se présente une fois dans la scène, et la scène s'en souvient", async () => {
    avec(incendie);
    expect(await jouer("je marche")).toEqual({ faits: ["En ville, cela se remarque encore : Un incendie a ravagé plusieurs maisons d'un quartier."], sceneARelire: false, offre: false });
    expect(scene!.fils!.montres).toEqual([{ id: "ev-1", forme: "detail", jour: JOUR, genre: "incendie", lieu: "place" }]);
    lectures = [];
    expect(await jouer("je marche")).toMatchObject({ faits: [] });
    // Un tour sans fil à montrer ne coûte aucune lecture de plus.
    expect(lectures).toEqual([]);
  });

  it("V4-46 : une nouvelle dite au personnage est une nouvelle qu'il peut porter ailleurs, pas avant", async () => {
    const nouvelle = { id: "ev-1", key: "incendie", cityId: "place", ville: "Hornver", phrase: incendie.phrase!, heure: (JOUR - 1) * 24 };
    avec({ ...incendie, nouvelle });
    expect(scene!.nouvellesSues).toBeUndefined();
    await jouer("je marche");
    expect(scene!.nouvellesSues).toEqual([{ ...nouvelle, dites: [] }]);
  });

  it("qu'une affaire touche une personne présente, et elle vient demander de l'aide d'elle-même", async () => {
    avec(incendie, affaire);
    aide = { donneur: "Mira", title: "Aider Mira", etapes: ["Découvrir qui la menace"] };
    expect(await jouer("je marche")).toMatchObject({ offre: true, faits: [expect.stringContaining("« Aider Mira »")] });
    expect(scene!.fils).toMatchObject({ faits: [{ id: "ev-1" }], montres: [{ id: "intrigue:9", forme: "demande" }] });
  });

  it("qui se méfie du personnage ne vient pas ; un autre fil passe, et le secret ne se dit pas", async () => {
    amitie = -80;
    aide = { donneur: "Mira", title: "Aider Mira", etapes: [] };
    avec(affaire);
    expect(await jouer("je marche")).toMatchObject({ faits: [], offre: false });
    avec(incendie, affaire);
    expect(await jouer("je marche")).toMatchObject({ faits: [expect.stringContaining("Un incendie")], offre: false });
  });

  it("une affaire réglée entre-temps quitte la réserve sans un mot", async () => {
    avec(affaire);
    expect(await jouer("je marche")).toMatchObject({ faits: [], offre: false });
    expect(scene!.fils).toEqual({ faits: [], montres: [] });
  });

  it("rien en combat, ni sur la route, ni quand quelqu'un vient de confier une tâche", async () => {
    avec(incendie);
    scene = { ...scene!, activeCombatId: "cb" };
    expect(await jouer("je marche")).toMatchObject({ faits: [] });
    scene = { ...scene, activeCombatId: null };
    quetes = [quete({ state: "not_started" })];
    expect((await jouer("« Bonjour Mira ! »")).faits).toHaveLength(1);
    expect(scene!.fils!.montres).toEqual([]);
  });
});

describe("V4-353 — le tableau de la guilde", () => {
  const VILLE = "55555555-5555-4555-8555-555555555555";
  const enVille = () => ({ ...emptyScene("lieu"), locationId: VILLE, street: "la place" }) as unknown as SceneState;
  const affiche = (title: string, rang: number, plus = {}) => ({ genre: "threat", rang, fait: `Le fait de ${title}.`, source: title, quete: { title, stakes: "modeste", objectives: [{ text: "Agir" }] }, primeCp: 1_000, echeance: 20, ...plus });
  const inscrit = { id: "i", seq: 1, kind: "world_update", actor: "player", payload: { guild_change: { kind: "enrolled", pc: PJ, house: VILLE, name: "Brumeval" } } };
  const lire = async (forme: string, texte = "Je lis le tableau de la guilde") => {
    scene = enVille();
    maison = { maison: { cityId: VILLE, nom: "Brumeval", forme }, ville: {} };
    return jouer(texte);
  };

  it("s'inscrire coûte une semaine de vie modeste, une seule fois, et pas à un panneau", async () => {
    bourse = 10_000;
    expect((await lire("counter", "Je m'inscris à la guilde")).faits).toEqual([expect.stringContaining("reçoit sa plaque, de rang E")]);
    expect([ecrits, depenses]).toEqual([[{ note: expect.any(String), guild_change: inscrit.payload.guild_change }], [-700]]);
    evenements = [inscrit];
    expect((await lire("counter", "Je m'inscris à la guilde")).faits).toEqual(["Le personnage a déjà sa plaque, de rang E."]);
    evenements = [];
    expect((await lire("board", "Je m'inscris à la guilde")).faits).toEqual(["Il n'y a pas de maison de la guilde ici où s'inscrire."]);
    bourse = 100;
    expect((await lire("counter", "Je m'inscris à la guilde")).faits).toEqual([expect.stringContaining("ne les a pas")]);
    expect(depenses).toHaveLength(1);
  });

  it("sans plaque, le comptoir n'en confie aucune ; il reste une annonce ordinaire", async () => {
    affiches = [affiche("Le loup", 0)];
    const { faits } = await lire("counter");
    expect(faits.slice(0, 2)).toEqual([expect.stringContaining("« Le loup », rang E"), expect.stringContaining("Sans plaque")]);
    expect(affichees).toEqual([]);
    expect(offres).toHaveLength(1);
  });

  it("une quête de rang C n'est pas donnée à une personne de rang E", async () => {
    evenements = [inscrit];
    affiches = [affiche("La source", 2), affiche("Le loup", 0)];
    await lire("counter");
    // V4-355 : la liste s'affiche, et rien ne se pose tant qu'on n'a pas choisi.
    expect(offres).toEqual([]);
    const { affiches: lues, lieu, note } = zVueDuTableau.parse((ecrits[0] as { guild_board: unknown }).guild_board);
    expect([lieu, note, lues.map((a) => [a.rang, a.titre, a.phrase !== null, a.refus !== null])]).toEqual(["Au comptoir de la guilde, à Brumeval", null, [["E", "Le loup", true, false], ["C", "La source", false, true]]]);
    await lire("counter", lues[0]!.phrase!);
    expect(offres.map((o) => (o.quete as { title: string }).title)).toEqual(["Le loup"]);
    expect((await lire("counter", "Je décroche l'affiche « La source »")).faits).toEqual([expect.stringContaining("trop au-dessus de son rang")]);
    expect(offres).toHaveLength(1);
  });

  it("V4-404 — au réglage des objets assemblés, l'affiche promet la même chose au tableau et sur la carte, dans la limite de la prime", async () => {
    evenements = [inscrit];
    affiches = [affiche("Le loup", 0, { primeCp: 6_000 })];
    scene = enVille();
    maison = { maison: { cityId: VILLE, nom: "Brumeval", forme: "counter" }, ville: { ...zSettlementBlockData.parse({ __v: 1, seed: 5, population: 5_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest" }) }, butin: "assembled" };
    await jouer("Je lis le tableau de la guilde");
    const lue = zVueDuTableau.parse((ecrits[0] as { guild_board: unknown }).guild_board).affiches[0]!;
    await jouer(lue.phrase!);
    const offre = affichees[0] as { primePo: number; objet: { name: string }; surLaCarte: string };
    expect(offre.primePo).toBeGreaterThanOrEqual(29);
    expect(offre.primePo).toBeLessThan(60);
    expect(offre.surLaCarte.startsWith(lue.prime)).toBe(true);
    expect(lue.prime.toLowerCase()).toContain(offre.objet.name.toLowerCase());
  });

  it("un appel à tous les rangs se prend sans attendre d'en avoir un", async () => {
    evenements = [inscrit];
    affiches = [affiche("Appel aux armes", 3, { pourTous: true, affaire: { genre: "menace", seed: 7 } })];
    await lire("counter", "Je décroche l'affiche « Appel aux armes »");
    expect(affichees).toEqual([expect.objectContaining({ primePo: 10, guilde: { rank: 3, deposit_cp: 100, house: VILLE, until: 20 } })]);
    // La menace retient la quête qui en est née.
    expect(lies).toEqual([expect.objectContaining({ seed: 7, questBlockId: BLOC })]);
  });

  it("V4-354 — à plusieurs, le comptoir lit le rang et la taille de la compagnie, et qui la mène choisit", async () => {
    evenements = [inscrit];
    affiches = [affiche("La source", 1), affiche("Le loup", 0)];
    const c = accueillir(fonder({ nom: "Les Cent Pas", jour: 1, heure: 24 }), { entityId: MIRA, nom: "Mira", rang: 2, jour: 1, amitie: 0 });
    scene = { ...enVille(), compagnies: { [PJ]: { ...c, mene: MIRA } } };
    maison = { maison: { cityId: VILLE, nom: "Brumeval", forme: "counter", population: 4_000 }, ville: {} };
    const { faits } = await jouer("Je décroche l'affiche « Le loup »");
    expect(faits).toContainEqual(expect.stringContaining("Mira mène la compagnie et choisit"));
    expect(offres).toHaveLength(1);
  });

  it("V4-354 — l'épreuve du rang C envoie quelqu'un observer", async () => {
    const quetesFaites = Array.from({ length: 15 }, (_, i) => [
      { id: `a${i}`, seq: 2 + 2 * i, kind: "world_update", actor: "system", payload: { quest_change: { block_id: `q${i}`, decision: "accepted", to: "in_progress", guild: { rank: 1, deposit_cp: 0, house: VILLE } } } },
      { id: `b${i}`, seq: 3 + 2 * i, kind: "world_update", actor: "system", payload: { quest_change: { block_id: `q${i}`, to: "succeeded" } } },
    ]).flat();
    evenements = [inscrit, ...quetesFaites];
    affiches = [affiche("La source", 2)];
    scene = enVille();
    maison = { maison: { cityId: VILLE, nom: "Brumeval", forme: "counter", population: 4_000 }, ville: {} };
    const { faits } = await jouer("Je décroche l'affiche « La source »");
    expect(affichees).toEqual([expect.objectContaining({ guilde: expect.objectContaining({ observer: expect.any(String) }) })]);
    expect(faits.join()).toContain("envoie quelqu'un observer");
  });

  it("à un panneau, ni plaque, ni caution, ni registre", async () => {
    affiches = [affiche("Le loup", 1)];
    await lire("board", "Je décroche l'affiche « Le loup »");
    expect(affichees).toEqual([expect.objectContaining({ guilde: { rank: 1, deposit_cp: 0, house: VILLE, until: 20, unregistered: true } })]);
  });

  it("V4-355 — les rangs prennent les mots du monde", async () => {
    affiches = [affiche("Le loup", 0)];
    evenements = [inscrit];
    scene = enVille();
    maison = { maison: { cityId: VILLE, nom: "Brumeval", forme: "counter" }, ville: {}, rangs: "metals" };
    await jouer("Je lis le tableau de la guilde");
    expect(ecrits[0]).toMatchObject({ guild_board: { affiches: [{ rang: "Fer" }] } });
  });

  it("V4-355 — là où l'on se loue à qui paie, un panneau sans rang ni registre", async () => {
    affiches = [affiche("Le loup", 2)];
    scene = enVille();
    sansMaison = { genre: "louage", maison: { cityId: VILLE, nom: "Brumeval", forme: "board" }, ville: {} };
    await jouer("Je lis le panneau d'affichage");
    expect(ecrits[0]).toMatchObject({ guild_board: { lieu: "Au panneau, à Brumeval", affiches: [{ rang: null, phrase: expect.any(String) }] } });
    await jouer("Je décroche l'affiche « Le loup »");
    expect(affichees).toEqual([expect.objectContaining({ guilde: expect.objectContaining({ unregistered: true }), surLaCarte: expect.not.stringContaining("rang") })]);
  });

  it("V4-355 — une guilde interdite n'affiche que sous le manteau, là où l'on boit, à qui en est", async () => {
    affiches = [affiche("Le loup", 0)];
    sansMaison = { genre: "cache", maison: { cityId: VILLE, nom: "Brumeval", forme: "board" }, ville: {} };
    const demander = "Je cherche les annonces qui passent sous le manteau";
    const ou = (placeType: string) => ({ ...enVille(), life: { locationId: VILLE, cityId: VILLE, placeType } }) as unknown as SceneState;
    scene = ou("tavern");
    expect((await jouer(demander)).faits).toEqual([expect.stringContaining("ne veut rien dire")]);
    // Le panneau ordinaire ne trahit rien à qui n'en est pas.
    expect((await jouer("Je lis le panneau d'affichage")).faits.join()).not.toContain("interdite");
    evenements = [inscrit];
    scene = ou("market");
    expect((await jouer(demander)).faits).toEqual([expect.stringContaining("là où l'on boit")]);
    scene = ou("tavern");
    ecrits.length = 0;
    await jouer(demander);
    const { affiches: lues, lieu } = zVueDuTableau.parse((ecrits[0] as { guild_board: unknown }).guild_board);
    expect(lieu).toBe("Sous le manteau, à Brumeval");
    affichees.length = 0;
    await jouer(lues[0]!.phrase!);
    expect(affichees).toHaveLength(1);
  });

  it("un tableau vide le dit, et laisse lire les annonces de tout le monde", async () => {
    evenements = [inscrit];
    expect((await lire("hall")).faits[0]).toBe("Il n'y a rien d'affiché à la salle de la guilde.");
    expect(affichees).toEqual([]);
  });
});
