import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { VIVIER_ESSAI } from "@/src/core/intrigues/vivierEssai";
import { lecteurDeCompetences, type CatalogueDeCompetences } from "@/src/core/rules/competences";
import { pacteEnJeu } from "@/src/core/rules/pacte";
import { heuresPour, niveauDe } from "@/src/core/rules/pratique";
import type { SceneState } from "@/src/core/rules/scene";
import type { HistorySummary } from "@/src/core/schemas/blocks/historySummary";
import { defaultRuntimeState, type RuntimeState } from "@/src/core/schemas/runtimeState";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "./characterActions";

/** V5-35 — le pacte en jeu, la base simulée : signer, emprunter, être réclamé, servir ou rompre. */
vi.mock("server-only", () => ({}));
let etat: RuntimeState;
let jour: number | undefined;
let scene: SceneState;
let quete: { state: string } | null;
const offertes: { titre: string; sansSomme?: boolean }[] = [];
const resume = (presente: boolean) => ({ present: { powers: presente ? [["v1", 0, 1, 1120, "Vorath", ["v2"]]] : [] } }) as unknown as HistorySummary;
let histoire: HistorySummary;
vi.mock("./characterActions", () => ({ resolveCharacterActionContext: async () => ctx(), getOrInitializeRuntimeState: async () => ({ state: etat }), recordRoll: async () => undefined, avecLesNombresDuSort: (c: unknown) => c }));
vi.mock("./runtimeState", () => ({ getEntityRuntimeState: async () => etat, applyRuntimeStateChange: async (_s: unknown, p: { patch: Partial<RuntimeState> }) => void (etat = { ...etat, ...p.patch }) }));
vi.mock("./contreeDeLaScene", () => ({ contreeDeLaScene: () => "v2" }));
vi.mock("./marche", () => ({ marchesDe: async () => ({ history: histoire }) }));
vi.mock("./intrigues", () => ({ lierLIntrigue: async () => undefined }));
vi.mock("./soloQuests", () => ({
  offrirQuete: async (_s: unknown, p: { offre: { quete: { title: string; objectives: { text: string }[] } }; sansSomme?: boolean }) => {
    offertes.push({ titre: p.offre.quete.title, ...(p.sansSomme ? { sansSomme: true } : {}) });
    quete = { state: "not_started" };
    return { ok: true, blockId: "q1", title: p.offre.quete.title, etapes: p.offre.quete.objectives.map((o) => o.text) };
  },
}));
vi.mock("./pratique", () => ({ apprentissageDe: async () => ({}), jourDePratique: async () => "scene:1", apprendre: async () => true }));
vi.mock("./permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("./referenceChips", () => ({ resolveRuleNames: async () => new Map() }));
vi.mock("./rules", () => ({ resolveEntryBlocksInRuleset: async () => null, resolveEntryBlocksInRulesetBatch: async () => new Map() }));
vi.mock("./afflictionsEnBase", () => ({ porteursDeLaCampagne: async () => ({ porteurs: [], combatId: null }), jouerLaConsequence: async () => undefined }));
vi.mock("./lieuxDeMagie", () => ({ surPlace: async (_s: unknown, c: unknown) => c }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [] }));
vi.mock("@/src/server/repos/entities", () => ({ getEntityById: async () => ({ name: "Ael" }), listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: `Nom de ${id}` })) }));
let intrigue: unknown = null;
vi.mock("@/src/server/repos/blocks", () => ({
  getBlockById: async () => (quete ? { data: { __v: 1, state: quete.state, giver: null, objectives: [], rewards: [], prerequisites: [] } } : null),
  listBlocksOfTypeForWorld: async () => (intrigue ? [{ data: intrigue }] : []),
}));

const { demanderDavantage, detteDuTour, pacteVu, rendreLeService, vivreSonPacte } = await import("./pacteEnJeu");
const { dettePourCetteSemaine, ecrireLaDette } = await import("./detteDePacte");
const { payerEnPoints, prixPour, refusDePayer } = await import("./magieDuMonde");
const supabase = {} as SupabaseClient<Database>;
const moteur = { appliquer: async () => undefined } as unknown as Parameters<typeof payerEnPoints>[1]["moteur"];
const JEU = [{ key: "c-pacte", name: "Lien de Pacte", family: "lien", roles: ["pact"], magic: { kind: "pact", common: ["lueur"], natures: { fire: ["feu"], death: ["glas"] } } }] as unknown as CatalogueDeCompetences;

function ctx(): CharacterActionContext {
  const lecteur = lecteurDeCompetences(JEU, etat.practice?.hours ?? {});
  const pacte = pacteEnJeu(JEU, { propres: lecteur.propres, pacte: etat.pact, siens: [] })!;
  return { entityId: "pj", campaignId: "camp", entityName: "Ael", worldId: "m", ...(jour === undefined ? {} : { jourDeJeu: jour }), rulesetId: "rs", sheet: { resources: [], hitPoints: { max: 20 } }, competences: { catalogue: JEU, lecteur, dons: [], magie: { recettes: {}, lieu: null }, pacte } } as unknown as CharacterActionContext;
}
const dire = (texte: string) => vivreSonPacte(supabase, ctx(), { texte, userId: "u" });
const sort = (cle: string, level: number) => ({ cle, casting: { level } }) as unknown as Parameters<typeof prixPour>[1];
const VILLE = { ...VIVIER_ESSAI, people: [...VIVIER_ESSAI.people.map((p) => ({ ...p, isPlayer: false })), { id: "pj", siteId: VIVIER_ESSAI.siteId, motive: null, archetype: null, poles: {}, isPlayer: true }] };
const semaine = async () => {
  const dette = await dettePourCetteSemaine(supabase, { campaignId: "camp", playerEntityId: "pj", pool: VILLE, scene, semaine: Math.floor(scene.time.day / 7), resume: histoire });
  return dette && { dette, faits: await ecrireLaDette(supabase, { campaignId: "camp", callerId: "u", playerEntityId: "pj", dette }) };
};
const tour = (plus: Partial<Parameters<typeof detteDuTour>[1]> = {}) => detteDuTour(supabase, { worldId: "m", campaignId: "camp", sessionId: "s", eventId: "e", callerId: "u", entityId: "pj", locale: "fr", offrir: true, ...plus });

beforeEach(() => {
  etat = defaultRuntimeState();
  jour = 10;
  scene = { locationId: "lieu", time: { day: 10, hour: 9, minute: 0 }, faitsQuiPesent: [], activeCombatId: null } as unknown as SceneState;
  histoire = resume(true);
  quete = null;
  intrigue = null;
  offertes.length = 0;
});

describe("le pacte en jeu (V5-35)", () => {
  it("se signe avec qui tient ces terres, et prête aussitôt", async () => {
    expect(await dire("Je signe un pacte avec les bandits.")).toEqual([expect.stringContaining("Vorath")]);
    expect(etat.pact).toBeUndefined();
    await dire("Je signe un pacte avec Vorath.");
    expect(etat.pact).toMatchObject({ power: { kind: "dragon", name: "Vorath", source: "power_rise:1120:v1:dragon" }, points: 12, debt: { weight: 1 } });
    expect(niveauDe(etat.practice!.hours["c-pacte"]!)).toBe(3);
    expect([...ctx().competences!.pacte!.prets]).toEqual(["lueur", "feu"]);
  });

  it("aucune puissance ici : rien ne se signe", async () => {
    histoire = resume(false);
    expect(await dire("Je signe un pacte.")).toHaveLength(1);
    expect(etat.pact).toBeUndefined();
  });

  it("un sort prêté se paie en crédit, jamais au-delà du Lien ; on peut demander davantage", async () => {
    await dire("Je signe un pacte avec Vorath.");
    const prix = prixPour(ctx(), sort("feu", 1))!;
    expect(prix).toMatchObject({ pret: "pacte", skills: ["c-pacte"] });
    expect(await payerEnPoints(supabase, { ctx: ctx(), campaignId: "camp", callerId: "u", nom: "Feu", prix, moteur })).toMatchObject({ part: true });
    expect(etat.pact!.points).toBe(12 - prix.points);
    expect(await refusDePayer(supabase, ctx(), prixPour(ctx(), sort("feu", 5))!)).toBe("beyond_pact");
    etat = { ...etat, pact: { ...etat.pact!, points: 0 } };
    expect(await refusDePayer(supabase, ctx(), prix)).toBe("no_credit");
    await demanderDavantage(supabase, ctx(), { userId: "u" });
    expect(etat.pact).toMatchObject({ points: 12, debt: { weight: 2 } });
  });

  it("la dette se réclame une fois dans l'année, puis s'offre en quête sans argent ; rendue, elle tombe", async () => {
    await dire("Je signe un pacte avec Vorath.");
    expect(await semaine()).toBeNull();
    scene = { ...scene, time: { ...scene.time, day: 10 + 365 } };
    const nee = await semaine();
    expect(nee!.dette.reclame!.state.roles.debiteur).toBe("pj");
    expect(nee!.faits[0]).toContain("Vorath");
    expect(await semaine()).toBeNull();
    intrigue = nee!.dette.reclame!.state;

    expect(await tour({ offrir: false })).toEqual({ faits: [], offre: false });
    expect(await tour()).toMatchObject({ offre: true });
    expect(offertes).toEqual([{ titre: "Ce que Vorath réclame", sansSomme: true }]);
    expect(await tour()).toEqual({ faits: [], offre: false });
    etat = { ...etat, pact: { ...etat.pact!, points: 1 } };
    quete = { state: "succeeded" };
    await tour();
    expect(etat.pact).toMatchObject({ debt: null, served: 1, points: 12 });
    expect(etat.practice!.hours["c-pacte"]).toBeGreaterThan(heuresPour(3));
  });

  it("refuser le service rompt le pacte, et la puissance ne signera plus", async () => {
    await dire("Je signe un pacte avec Vorath.");
    etat = { ...etat, pact: { ...etat.pact!, debt: { weight: 1, due: 10, seed: 5, quest: "q1" } } };
    quete = { state: "not_started" };
    expect((await tour()).faits).toEqual([]);
    expect((await tour({ refusee: { blockId: "q1" } })).faits).toHaveLength(1);
    expect(etat.pact).toMatchObject({ ended: "refused", points: 0 });
    expect(ctx().competences!.pacte!.prets.size).toBe(0);
    await dire("Je signe un pacte avec Vorath.");
    expect(etat.pact!.ended).toBe("refused");
  });

  it("une puissance disparue de l'histoire, ou vaincue en jeu, ferme le pacte sans dette", async () => {
    await dire("Je signe un pacte avec Vorath.");
    const signe = etat.pact!;
    histoire = resume(false);
    expect((await semaine())!.dette).toMatchObject({ pact: { ended: "gone", debt: null, points: 0 }, reclame: null });
    etat = { ...etat, pact: signe };
    histoire = resume(true);
    scene = { ...scene, faitsQuiPesent: [{ puissance: signe.power.source }] } as unknown as SceneState;
    await semaine();
    expect(etat.pact!.ended).toBe("gone");
  });

  it("à la table, rien ne se réclame seul : le MJ tient le service pour rendu", async () => {
    jour = undefined;
    await dire("Je signe un pacte avec Vorath.");
    expect(etat.pact!.debt).toEqual({ weight: 1, due: null });
    expect(await rendreLeService(supabase, ctx(), { userId: "mj", actor: "gm" })).toMatchObject({ ok: true });
    expect(etat.pact!.debt).toBeNull();
  });

  it("l'écran ne montre ni la source ni la graine de la dette", async () => {
    await dire("Je signe un pacte avec Vorath.");
    const vu = await pacteVu(supabase, { entityId: "pj", campaignId: "camp", userId: "u", locale: "fr" });
    expect(vu).toMatchObject({ pacte: { puissance: "Vorath", credit: 12, dette: { poids: 1, reclamee: false } }, max: 12, puissances: [] });
    expect(JSON.stringify(vu!.pacte)).not.toContain("power_rise");
  });
});
