import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { planActivation } from "@/src/core/rules/activation";
import { effectFromRow, effectToRow } from "@/src/core/rules/durableEffects";
import { zonesPosees, type ZonePosee } from "@/src/core/rules/zones";
import type { Taille } from "@/src/core/rules/tailles";

/**
 * V4-186 — le Mur de vent à la table : un pas en vol (allure « vol » ou jeton en l'air) d'une créature
 * de taille P ou moins le heurte ; à pied, ou Moyenne, elle passe. Le MJ le voit au journal.
 */

const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const MAGE = "mage";
function murDeVent(): ZonePosee[] {
  const r = planActivation({
    actorId: MAGE,
    resources: [],
    used: {},
    budget: null,
    currentTurn: MAGE,
    round: 1,
    locale: "fr",
    block: zActivationBlockData.parse(PLAYABLE["wind-wall"]?.activation),
    activationId: "wind-wall",
    targetIds: [MAGE],
    ctx: { actors: { [MAGE]: { conditions: [], features: [], numbers: { level: 9, proficiency: 4, spell_save_dc: 16, spell_attack_bonus: 8 } } } },
    slotLevel: 3,
    rng: { nextInt: () => 0 },
  });
  if (!r.ok) throw new Error(r.reason);
  const relus = r.plan.applied.map((e) => effectFromRow({ id: `row-${e.instanceId}`, ...effectToRow(e, e.instanceId) }, MAGE)!);
  // Le mur se dresse le long de y = 10 ; le jeton va de y = 8 à y = 12.
  return zonesPosees(relus, () => ({ x: 10, y: 10 }));
}

const journal = vi.fn();
let fiche: { sheet: unknown } | null = { sheet: {} };
let etatsDeLaLigne: string[] = [];
let tailleDuBestiaire: Taille | null = null;
const ligne = () => ({ id: "p1", combat_id: "c1", entity_id: "e1", label: "Pip", pos_x: 10, pos_y: 8, conditions: etatsDeLaLigne, turn_usage: { reaction_at: null, once: {}, budget: null }, source_kind: "entity", spell_object: false });

vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", campaign_id: "camp", status: "running", round: 2, turn_index: 0 }),
  getCombatParticipantById: async () => ligne(),
  updateCombatParticipant: async () => ({}),
  listCombatParticipants: async () => [ligne()],
  listPlayerCombatViewRows: async () => [],
  setOwnPosition: async () => null,
}));
vi.mock("@/src/server/services/combats", () => ({ checkCombatAccess: async () => "ok", journalCombatEvent: async (...a: unknown[]) => journal(...a) }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => fiche }));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  spendMovementFor: async (_s: unknown, p: { metres: number }) => ({ moved: p.metres, over: false, budget: {} }),
  spendSpellObjectMovement: async () => null,
}));
vi.mock("@/src/server/services/obstaclesDuCombat", () => ({ lireObstacles: async () => [], terrainDifficilePeint: () => undefined }));
vi.mock("@/src/server/repos/saveRequests", () => ({ insertSaveRequest: async () => undefined }));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ worldId: "w" }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [], getClaimedCharacterEntityId: async () => null, getCampaignById: async () => null }));
vi.mock("@/src/server/services/opportunitesTable", () => ({ proposerOpportunitesALaTable: async () => [] }));
vi.mock("@/src/server/services/peurEtApproche", () => ({ approcheDeSaPeur: async () => [] }));
vi.mock("@/src/server/services/combatPerception", () => ({ recomputeMasking: async () => undefined }));
vi.mock("@/src/server/services/zonesALaTable", () => ({ zonesAuPas: async () => [] }));
vi.mock("@/src/server/services/porteParLeVent", () => ({ emporterAvecLeMoine: async () => null }));
vi.mock("@/src/server/services/combatAuras", () => ({ immunitesDesLignesAvecEtats: async () => ({}), vitesseDesAurasPour: async () => ({ depart: 0, arrivee: 0 }) }));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async () => undefined, cleDesJetons: () => "k", readCombatParticipantsSigned: async () => [] }));
vi.mock("@/src/server/services/jetonsDeDeplacement", () => ({ lirePlacement: () => null }));
vi.mock("@/src/server/services/deplacementSolo", () => ({ facteurDesZonesPour: () => undefined }));
vi.mock("@/src/server/services/lanterneAuPas", () => ({ lanterneSuitLePas: async () => null }));
vi.mock("@/src/server/services/selleALaTable", () => ({
  lePartenaireSuit: async () => null,
  selleApresUnePoussee: async () => null,
  profilDeLaLigne: async () => ({ taille: tailleDuBestiaire, vitesseM: null }),
}));
vi.mock("@/src/server/services/zonesLecture", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  lireLesZones: async () => ({ effets: [], zones: murDeVent(), campDe: () => null }),
}));

const { moveParticipant } = await import("./combatPositions");
const bouger = (extra: Record<string, unknown>) =>
  moveParticipant({} as never, { campaignId: "camp", combatId: "c1", userId: "u", participantId: "p1", position: { x: 10, y: 12 }, locale: "fr", ...extra });
const noteDuJournal = () => String(journal.mock.calls.at(-1)?.[2]?.note);
const ficheDe = (taille: Taille) => ({ sheet: { speed: { value: 30 }, speeds: { fly: { value: 30 } }, size: { value: taille, sources: [] }, jump: { long: 15, high: 5 }, features: [] } });

beforeEach(() => {
  journal.mockReset();
  etatsDeLaLigne = [];
  tailleDuBestiaire = null;
});

describe("V4-186 — le Mur de vent à la table", () => {
  it("un PJ Petit qui vole (pastille « Voler ») le heurte : le journal le dit", async () => {
    fiche = ficheDe("small");
    expect((await bouger({ allure: "vol" })).ok).toBe(true);
    expect(noteDuJournal()).toContain("Traverse Mur de vent, ce que le mur interdit");
  });

  it("le même PJ à pied passe ; un PJ Moyen en vol aussi", async () => {
    fiche = ficheDe("small");
    await bouger({});
    expect(noteDuJournal()).not.toContain("Mur de vent");
    fiche = ficheDe("medium");
    await bouger({ allure: "vol" });
    expect(noteDuJournal()).not.toContain("Mur de vent");
  });

  it("un jeton en l'air (marque en_vol) vole sans pastille ; sans fiche, la taille vient du bestiaire", async () => {
    etatsDeLaLigne = ["en_vol:3"];
    fiche = null;
    tailleDuBestiaire = "tiny";
    // Une créature sans fiche de personnage (un monstre) : le pas vole quand même (marque en_vol).
    await bouger({});
    expect(noteDuJournal()).toContain("Traverse Mur de vent");
  });
});
