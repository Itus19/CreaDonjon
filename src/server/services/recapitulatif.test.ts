import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneView } from "@/lib/solo/types";
import type { LigneVecue } from "@/src/server/repos/sessions";
import { fait, rangerLesFaits, type FaitADire, type FaitNarrable } from "@/src/core/plume/fait";
import { compterLesPhrases } from "@/src/core/plume/recapitulatif";

let lignes: LigneVecue[] = [];
let ecritLe = "2026-12-01T10:00:00.000Z";
let reglages: unknown = {};
const lectures = vi.fn();
const rencontres = vi.fn(async () => [{ id: "bran", nom: "Bran", decouverteLe: "2026-12-01T09:00:01.500Z" }]);
vi.mock("@/src/server/repos/sessions", () => ({
  dernierEvenementDeLaPartie: async () => (lignes.length > 0 ? { sessionId: "s", ecritLe } : null),
  listEvenementsVecus: async (_: unknown, __: string, p: { avant: number | null; limit: number }) => {
    lectures(p);
    return [...lignes].sort((a, b) => b.seq - a.seq).filter((l) => p.avant === null || l.seq < p.avant).slice(0, p.limit);
  },
}));
vi.mock("@/src/server/repos/pcDeeds", () => ({ listPcDeeds: async () => [] }));
vi.mock("@/src/server/repos/entityDiscoveries", () => ({ listRencontresDepuis: () => rencontres() }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_: unknown, ids: string[]) => ids.map((id) => ({ id, name: { fanal: "Le Fanal", quais: "Les quais", pj: "Aube" }[id] ?? id })) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [{ data: { gender: "feminine" } }] }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => reglages }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => ({ time: { day: 40, hour: 9, minute: 0 } }) }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async (_: unknown, p: { userId: string }) => (p.userId === "autre" ? { refus: "interdit" } : { entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => null }));
vi.mock("@/src/core/calendar/sceneDateLabel", () => ({ sceneDateLabel: () => null }));

const { lireLeRappel, lireLeCarnet } = await import("./recapitulatif");
const supabase = {} as SupabaseClient<Database>;

const types = (...fs: FaitADire[]) => {
  const lus: FaitNarrable[] = [];
  const phrases = fs.map((f) => fait(lus, f));
  return rangerLesFaits(lus, phrases);
};
const quete = (sorte: "quete_acceptee" | "quete_reussie", nom = "Le chat"): FaitADire => ({ sorte, moyen: { cle: "", nom } });
const ligne = (seq: number, jour: number, plus: Partial<LigneVecue> = {}): LigneVecue => ({
  id: `e${seq}`, seq, created_at: new Date(Date.parse("2026-12-01T09:00:00.000Z") + seq * 1000).toISOString(), temps: { day: jour, hour: 9, minute: 0 }, lieu: "fanal", combat: null, presents: [{ entityId: "bran" }], bourse: null, types: null, annule: null, ...plus,
});
const scene = { locationId: "fanal", locationName: "Le Fanal", roomName: null, time: { day: 40, hour: 9, minute: 0 }, inCombat: false, present: [{ entityId: "pj", name: "Aube" }, { entityId: "bran", name: "Bran" }], sketches: [] } as unknown as SceneView;
const demander = (plus: Partial<Parameters<typeof lireLeRappel>[1]> = {}) =>
  lireLeRappel(supabase, { campaignId: "c", userId: "u", pc: { id: "pj", nom: "Aube", gender: null }, personne: "tu", graine: 5, scene, quetes: [], maintenant: Date.parse("2026-12-03T10:00:00.000Z"), ...plus });

beforeEach(() => {
  lectures.mockClear();
  ecritLe = "2026-12-01T10:00:00.000Z";
  reglages = {};
  lignes = Array.from({ length: 100 }, (_, i) => ligne(i + 1, 1 + Math.floor(i / 2.5), i === 97 ? { types: types(quete("quete_acceptee")) } : {}));
});

describe("le rappel d'ouverture (V4-322)", () => {
  it("cent tours rouverts après deux jours : de trois à six phrases, sans modèle, avec la quête du journal", async () => {
    const texte = (await demander({ quetes: [{ id: "q0", title: "Autre chose", objectives: [{ text: "Marcher", done: false }] }, { id: "q", title: "Le chat", objectives: [{ text: "Trouver le chat", done: false }] }] as never }))!;
    expect(compterLesPhrases(texte)).toBeGreaterThanOrEqual(3);
    expect(compterLesPhrases(texte)).toBeLessThanOrEqual(6);
    expect(texte).toContain("Trouver le chat");
    expect(texte).toContain("Bran");
    expect(texte).not.toMatch(/Aube|Autre chose/);
  });
  it("une partie jouée il y a moins d'une heure ne se rappelle pas, et le journal n'est pas lu", async () => {
    expect(await demander({ maintenant: Date.parse("2026-12-01T10:30:00.000Z") })).toBeNull();
    lignes = [];
    expect(await demander()).toBeNull();
    expect(lectures).not.toHaveBeenCalled();
  });
  it("un tour annulé n'a pas eu lieu", async () => {
    lignes.push(ligne(101, 40, { temps: null, lieu: null, presents: null, annule: ["e98"] }));
    expect(await demander()).not.toContain("Le chat");
  });
});

describe("le carnet des journées (V4-322)", () => {
  it("se lit page après page, chaque journée finie une seule fois, la plus récente d'abord", async () => {
    lignes = Array.from({ length: 800 }, (_, i) => ligne(i + 1, 1 + Math.floor(i / 20)));
    const jours: number[] = [];
    let avant: number | null = null;
    for (let n = 0; n < 10; n++) {
      const page = await lireLeCarnet(supabase, { campaignId: "c", userId: "u", avant });
      if ("refus" in page) throw new Error(page.refus);
      jours.push(...page.journees.map((j) => j.jour));
      avant = page.avant;
      if (avant === null) break;
    }
    // La journée 40 est en cours : elle n'a pas encore sa page.
    expect(jours).toEqual(Array.from({ length: 39 }, (_, i) => 39 - i));
  });
  it("une journée plus longue qu'une page n'est pas coupée en deux", async () => {
    lignes = Array.from({ length: 700 }, (_, i) => ligne(i + 1, i < 20 ? 1 : i < 690 ? 2 : 40));
    const page = await lireLeCarnet(supabase, { campaignId: "c", userId: "u", avant: null });
    expect(page).toMatchObject({ journees: [{ jour: 2 }, { jour: 1 }], avant: null });
  });
  it("nomme le personnage à la troisième personne, et se refuse à qui ne le joue pas", async () => {
    reglages = { recit: { personne: "il" } };
    const page = await lireLeCarnet(supabase, { campaignId: "c", userId: "u", avant: null });
    if ("refus" in page) throw new Error(page.refus);
    expect(page.journees.map((j) => j.texte).join(" ")).toContain("Aube");
    expect(await lireLeCarnet(supabase, { campaignId: "c", userId: "autre", avant: null })).toEqual({ refus: "interdit" });
  });
});
