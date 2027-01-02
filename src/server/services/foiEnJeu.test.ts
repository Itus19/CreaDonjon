import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lecteurDeCompetences, type CatalogueDeCompetences } from "@/src/core/rules/competences";
import { foiEnJeu } from "@/src/core/rules/foi";
import { heuresPour, niveauDe } from "@/src/core/rules/pratique";
import type { ReponseDesDieux } from "@/src/core/rules/reponseDesDieux";
import { defaultRuntimeState, type RuntimeState } from "@/src/core/schemas/runtimeState";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "./characterActions";

/** V5-34 — la foi en jeu, la base simulée : le rite qui l'ouvre, les actes qu'elle juge, la prière qu'elle paie. */
vi.mock("server-only", () => ({}));
let etat: RuntimeState;
let page: string;
let jour: string;
let culte: string | null;
let terre: "sacred" | null;
vi.mock("./characterActions", () => ({ resolveCharacterActionContext: async () => null, getOrInitializeRuntimeState: async () => ({ state: etat }), recordRoll: async () => undefined, avecLesNombresDuSort: (c: unknown) => c }));
vi.mock("./runtimeState", () => ({ getEntityRuntimeState: async () => etat, applyRuntimeStateChange: async (_s: unknown, p: { patch: Partial<RuntimeState> }) => void (etat = { ...etat, ...p.patch }) }));
vi.mock("./foiDuPersonnage", () => ({ lireLaFoiDeLaPage: async () => page, listerLesFoisEtLeurDoctrine: async () => [] }));
vi.mock("./lieuxDeMagie", () => ({ foiDuLieuDeCulte: async () => culte, surPlace: async (_s: unknown, c: CharacterActionContext) => ({ ...c, competences: { ...c.competences!, magie: { ...c.competences!.magie!, lieu: terre ? { source: false, terre } : null } } }) }));
vi.mock("./pratique", () => ({ apprentissageDe: async () => ({}), jourDePratique: async () => jour, apprendre: async () => true }));
vi.mock("./permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("./referenceChips", () => ({ resolveRuleNames: async () => new Map() }));
vi.mock("./rules", () => ({ resolveEntryBlocksInRuleset: async () => null, resolveEntryBlocksInRulesetBatch: async () => new Map() }));
vi.mock("./afflictionsEnBase", () => ({ porteursDeLaCampagne: async () => ({ porteurs: [], combatId: null }), jouerLaConsequence: async () => undefined }));
vi.mock("./silenceAuLancer", () => ({ lanceurSousSilence: async () => false }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => ({ locationId: "lieu" }) }));

const { accorderDeLaFaveur, jugerParSaFoi, rendreUnRite, vivreSaFoi } = await import("./foiEnJeu");
const { payerEnPoints, prixPour, refusDePayer } = await import("./magieDuMonde");
const supabase = {} as SupabaseClient<Database>;
const moteur = { appliquer: async () => undefined } as unknown as Parameters<typeof payerEnPoints>[1]["moteur"];

const JEU = [{ key: "c-foi", name: "Ferveur", family: "lien", roles: ["faith"], magic: { kind: "faith", common: ["lueur"], domains: { healing: ["soin"], war: ["fureur"] } } }] as unknown as CatalogueDeCompetences;
/** La fiche, recalculée de l'état comme le fait le serveur : ni Canalisation, ni points de magie. */
function ctx(dieux: ReponseDesDieux = "answer"): CharacterActionContext {
  const lecteur = lecteurDeCompetences(JEU, etat.practice?.hours ?? {});
  const foi = foiEnJeu(JEU, { propres: lecteur.propres, foi: etat.faith, dieux, dons: [], appris: [] })!;
  return { entityId: "pj", campaignId: "camp", entityName: "Ael", worldId: "m", jourDeJeu: 1, rulesetId: "rs", sheet: { resources: [], hitPoints: { max: 20 } }, competences: { catalogue: JEU, lecteur, dons: [], magie: { recettes: {}, lieu: null }, foi } } as unknown as CharacterActionContext;
}
const sort = (cle: string, level: number) => ({ cle, casting: { level } }) as unknown as Parameters<typeof prixPour>[1];
const payer = (c: CharacterActionContext, prix: NonNullable<ReturnType<typeof prixPour>>) => payerEnPoints(supabase, { ctx: c, campaignId: "camp", callerId: "u", nom: "Soin", prix, moteur });

beforeEach(() => {
  etat = { ...defaultRuntimeState(), practice: { hours: { "c-foi": heuresPour(3) } } };
  page = "Aldir, la guérison";
  jour = "scene:1";
  culte = null;
  terre = null;
});

describe("la foi en jeu (V5-34)", () => {
  it("rien ne se juge avant le premier rite, qui ouvre la foi de la page", async () => {
    expect(await jugerParSaFoi(supabase, ctx(), ["heal"], "u")).toEqual([]);
    const r = await rendreUnRite(supabase, ctx(), { userId: "u" });
    expect(r).toMatchObject({ ok: true });
    expect(etat.faith).toMatchObject({ of: "Aldir, la guérison", points: 1, acts: { rite: "scene:1" } });
    expect(etat.practice!.hours["c-foi"]).toBe(heuresPour(3) + 1);
    expect(await rendreUnRite(supabase, ctx(), { userId: "u" })).toEqual({ ok: false, refus: "deja_fait" });
  });

  it("qui n'a jamais canalisé lance un soin par la prière, et le paie en Faveur", async () => {
    await rendreUnRite(supabase, ctx(), { userId: "u" });
    await jugerParSaFoi(supabase, ctx(), ["heal"], "u");
    const avant = etat.faith!.points;
    expect(avant).toBeGreaterThanOrEqual(3);
    const c = ctx();
    expect([...c.competences!.foi!.prieres]).toEqual(["lueur", "soin"]);
    const prix = prixPour(c, sort("soin", 1))!;
    expect(prix).toMatchObject({ pret: "foi", points: 2, effort: { geste: "libre" }, skills: ["c-foi"] });
    expect(await refusDePayer(supabase, c, prix)).toBeNull();
    expect(await payer(c, prix)).toMatchObject({ part: true });
    expect(etat.faith!.points).toBe(avant - 2);
    // Au-dessus de sa Ferveur, la prière reste sans réponse ; sans Faveur aussi.
    expect(await refusDePayer(supabase, c, prixPour(c, sort("soin", 5))!)).toBe("beyond_fervor");
    etat = { ...etat, faith: { ...etat.faith!, points: 1 } };
    expect(await refusDePayer(supabase, ctx(), prix)).toBe("no_favor");
  });

  it("des dieux muets ne prêtent rien, des dieux distants n'entendent qu'au bon endroit", async () => {
    await rendreUnRite(supabase, ctx(), { userId: "u" });
    etat = { ...etat, faith: { ...etat.faith!, points: 8 } };
    expect(ctx("silent").competences!.foi!.prieres.size).toBe(0);
    const c = ctx("distant");
    const prix = prixPour(c, sort("soin", 1))!;
    const loin = { ...c, competences: { ...c.competences!, foi: { ...c.competences!.foi!, entendu: false } } };
    expect(await refusDePayer(supabase, loin, prix)).toBe("god_too_far");
    expect(await refusDePayer(supabase, c, prix)).toBeNull();
  });

  it("un rite vaut double dans un lieu de sa foi, et un pèlerinage en terre sacrée une fois l'an", async () => {
    culte = "Aldir, la guérison";
    await rendreUnRite(supabase, ctx(), { userId: "u" });
    expect(etat.faith!.points).toBe(2);
    terre = "sacred";
    jour = "scene:2";
    await rendreUnRite(supabase, ctx(), { userId: "u" });
    expect(etat.faith!.points).toBe(12);
    etat = { ...etat, faith: { ...etat.faith!, points: 0 } };
    jour = "scene:3";
    await rendreUnRite(supabase, ctx(), { userId: "u" });
    expect(etat.faith!.points).toBe(2);
    jour = "scene:400";
    await rendreUnRite(supabase, ctx(), { userId: "u" });
    expect(etat.faith!.points).toBe(12);
  });

  it("changer de foi vide la réserve et laisse la moitié de la Ferveur", async () => {
    await rendreUnRite(supabase, ctx(), { userId: "u" });
    etat = { ...etat, faith: { ...etat.faith!, points: 9 }, practice: { hours: { "c-foi": 100 } } };
    page = "Korn, la guerre";
    const r = await rendreUnRite(supabase, ctx(), { userId: "u" });
    expect(r.ok && r.faits[0]).toContain("change de foi");
    expect(etat.faith).toMatchObject({ of: "Korn, la guerre", points: 1 });
    expect(etat.practice!.hours["c-foi"]).toBe(51);
    expect([...ctx().competences!.foi!.prieres].includes("soin")).toBe(false);
  });

  it("un tour de solo : le rite dit dans la phrase, et ce que la foi pense d'un meurtre", async () => {
    const tour = (texte: string, hautsFaits: Parameters<typeof vivreSaFoi>[2]["hautsFaits"] = []) => vivreSaFoi(supabase, ctx(), { texte, hautsFaits, pratiques: new Set(), userId: "u" });
    expect(await tour("Je prie.")).toHaveLength(1);
    etat = { ...etat, faith: { ...etat.faith!, points: 7 } };
    expect((await tour("Je le frappe.", ["meurtre"]))[0]).toContain("perd toute sa Faveur");
    expect(etat.faith!.points).toBe(0);
    expect(await tour("Je regarde la pluie.")).toEqual([]);
    page = "";
    etat = { ...etat, faith: undefined };
    expect((await tour("Je prie."))[0]).toContain("sans suivre aucune foi");
  });

  it("le MJ accorde de la Faveur, dans la réserve", async () => {
    expect(await accorderDeLaFaveur(supabase, ctx(), { points: 5, userId: "u" })).toEqual({ ok: false, refus: "sans_foi" });
    await rendreUnRite(supabase, ctx(), { userId: "u" });
    expect(await accorderDeLaFaveur(supabase, ctx(), { points: 99, userId: "u" })).toEqual({ ok: true, points: 4 * niveauDe(etat.practice!.hours["c-foi"]!) });
    expect(await accorderDeLaFaveur(supabase, ctx(), { points: -99, userId: "u" })).toEqual({ ok: true, points: 0 });
  });
});
