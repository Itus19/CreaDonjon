import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ResolvedTurnRecord } from "@/src/server/services/turnIntent";

/**
 * V3.2-274 — un geste ne calcule la fiche (ruleset assemblé, fiche dérivée)
 * qu'une fois. Mesuré par V3.2-246 : un tour libre la calculait deux fois
 * (`executeIntent` puis `applyResolvedTurn`, 76 des 131 requêtes), un repos
 * pris dans le récit une troisième. Ces tests comptent les appels à
 * `resolveCharacterActionContext` : tout ce qui touche la base est simulé, le
 * noyau (`src/core`) tourne pour de vrai.
 */

vi.mock("server-only", () => ({}));

const { compteur, fiche, executeIntent, takeLongRest, takeShortRest, resolveIntentRequest, sceneLue } = vi.hoisted(() => {
  const fiche = {
    entityId: "pj",
    entityName: "Elisawen",
    worldId: "monde",
    campaignId: "partie",
    rulesetId: "regles",
    characterData: { classes: [{ class: { kind: "rule", key: "fighter" }, level: 1 }], choices: {} },
    spellcastingData: undefined,
    hitDiceTotals: { d10: 1 },
    sheet: {
      speed: { value: 30 },
      size: { value: "medium", sources: [] },
      hitPoints: { max: 12 },
      savingThrows: { con: { mod: 2 } },
      abilities: { con: { mod: 2 }, wis: { mod: 0 } },
      skills: {},
      passives: { perception: { value: 10 } },
      senses: {},
      light: null,
    },
  };
  return {
    compteur: { appels: 0 },
    fiche,
    executeIntent: vi.fn(),
    takeLongRest: vi.fn(async () => ({ ok: true })),
    takeShortRest: vi.fn(async () => ({ hpHealed: 0, hitDiceSpent: {} })),
    resolveIntentRequest: vi.fn(),
    sceneLue: { valeur: null as SceneState | null },
  };
});

vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: vi.fn(async () => {
    compteur.appels += 1;
    return fiche;
  }),
  takeLongRest,
  takeShortRest,
}));
vi.mock("@/src/server/services/turnIntent", () => ({
  executeIntent,
  resolveIntentRequest,
  resolveIntentRequestFromRoll: vi.fn(),
  resumeIntentRequest: vi.fn(),
}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: vi.fn(async () => sceneLue.valeur),
  putSceneState: vi.fn(async () => undefined),
}));
vi.mock("@/src/server/services/targetedRoll", () => ({
  // L'application des effets rend la scène telle quelle, avec un budget pour le personnage.
  applyResolvedEffects: vi.fn(async (_s: unknown, p: { scene: SceneState | null }) => ({
    applied: { changes: [], state: { scene: p.scene, actors: { pj: { budget: { action: true, bonus: true, reaction: true, movement: 30 } } } } },
    changes: [],
    hints: [],
    ignored: [],
    applicationEventId: null,
  })),
  fireActorTriggers: vi.fn(async () => []),
}));
vi.mock("@/src/server/repos/combats", () => ({ listCombatParticipants: vi.fn(async () => []), listCombatsForCampaign: vi.fn(async () => []) }));
vi.mock("@/src/server/services/soloNpcTurns", () => ({ jouerTourDesPnj: vi.fn(async () => []) }));
vi.mock("@/src/server/services/runtimeState", () => ({
  applyRuntimeStateChange: vi.fn(async () => undefined),
  getEntityRuntimeState: vi.fn(async () => ({ hp: { current: 12, max: 12, temp: 0 }, hit_dice: {}, exhaustion: 0, choices_to_refresh: [], concentration: null })),
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: vi.fn(async () => "session") }));
vi.mock("@/src/server/repos/sessions", () => ({ getSessionEventById: vi.fn(async () => null) }));
vi.mock("@/src/server/services/voyage", () => ({ preparerLaRoute: vi.fn(async () => null), jetDeCompetenceDuServeur: () => () => 10 }));
vi.mock("@/src/server/services/sommeil", () => ({ nuitDuSommeil: vi.fn(async () => null) }));
vi.mock("@/src/server/services/survival", () => ({
  ecrireSurvie: vi.fn(async () => undefined),
  jetDeConstitution: () => () => 10,
  repasDuTour: vi.fn(),
  repasEcrit: () => null,
  survieActive: vi.fn(async () => false),
  reglagesDeVie: vi.fn(async () => ({ survie: false, trainDeVie: null })),
}));
vi.mock("@/src/server/services/pickpocket", () => ({ volsDuTour: vi.fn(async (_s: unknown, p: { scene: SceneState }) => ({ scene: p.scene, faits: [] })) }));
vi.mock("@/src/server/services/scenePlan", () => ({
  motsDeLaPiece: () => [],
  planDeLaPiece: vi.fn(async () => null),
  placerDansLePlan: vi.fn(async (_s: unknown, scene: SceneState) => ({ scene, faits: [], remarques: [] })),
}));
vi.mock("@/src/server/services/checkClues", () => ({ estUneFouille: () => false }));
vi.mock("@/src/server/services/ruesDeLaScene", () => ({ flanerDansLaScene: vi.fn() }));
vi.mock("@/src/server/services/spellDetection", () => ({ aurasMagiquesAPortee: vi.fn(async () => []) }));
vi.mock("@/src/server/services/soloFamilier", () => ({ appelerFamilier: vi.fn(), eclairerParLeFamilier: vi.fn() }));
vi.mock("@/src/server/services/intrigues", async (importOriginal) => ({ ...(await importOriginal<object>()), faireVivreLesIntrigues: vi.fn(async (_s: unknown, p: { scene: SceneState }) => p.scene) }));
vi.mock("@/src/server/services/mondeApresLePresent", () => ({ faireVivreLAnneeDeJeu: vi.fn(async () => undefined) }));
vi.mock("@/src/server/services/rattrapageDeLaVille", () => ({ rattraperLaVilleDeLaScene: vi.fn(async (_s: unknown, p: { scene: SceneState }) => p.scene) }));
vi.mock("@/src/server/services/embuscade", () => ({ faireSurgirLaRencontre: vi.fn() }));
vi.mock("@/src/server/services/racket", () => ({ repondreAuRacket: vi.fn() }));
vi.mock("@/src/server/services/soloScene", () => ({ setScene: vi.fn() }));
vi.mock("@/src/server/services/hautsFaits", () => ({ releverLesCoups: vi.fn(async () => undefined) }));
vi.mock("@/src/server/services/aptitudeParLaPhraseSolo", () => ({ aptitudeParLaPhraseSolo: vi.fn(async () => null) }));

const { playTurn, playEncashedTurn } = await import("@/src/server/services/turnLoop");

const supabase = {} as Parameters<typeof playTurn>[0];
const base = { entityId: "pj", campaignId: "partie", callerId: "joueur", world: { id: "monde", slug: "monde" }, locale: "fr" as const, corrected: false };
const actionLibre: ResolvedTurnRecord = { kind: "player_action", facts: ["Elisawen : je regarde autour de moi"], eventId: "evt", detail: { intent: { text: "je regarde autour de moi", kind: "free" } }, effects: [] };

describe("V3.2-274 — la fiche du personnage, une fois par geste", () => {
  beforeEach(() => {
    compteur.appels = 0;
    vi.clearAllMocks();
    sceneLue.valeur = emptyScene("auberge");
    executeIntent.mockResolvedValue(actionLibre);
  });

  it("un tour libre ne calcule la fiche qu'une fois, et la passe à la résolution", async () => {
    const tour = await playTurn(supabase, { ...base, text: "je regarde autour de moi", choice: { kind: "free" } });
    expect("error" in tour).toBe(false);
    expect(compteur.appels).toBe(1);
    expect(executeIntent).toHaveBeenCalledWith(supabase, expect.objectContaining({ ctx: fiche }));
  });

  it("un sommeil pris dans le récit ne recalcule pas la fiche pour le repos long", async () => {
    // Le dernier repos long remonte à plus de 16 h : le moteur accorde celui-ci.
    executeIntent.mockResolvedValue({ ...actionLibre, detail: { intent: { text: "je dors huit heures", kind: "free" } } });
    const tour = await playTurn(supabase, { ...base, text: "je dors huit heures", choice: { kind: "free" } });
    expect("error" in tour).toBe(false);
    expect(takeLongRest).toHaveBeenCalledTimes(1);
    expect(takeLongRest).toHaveBeenCalledWith(supabase, expect.objectContaining({ ctx: fiche, advanceClock: false }));
    expect(compteur.appels).toBe(1);
  });

  it("un repos court pris dans le récit non plus", async () => {
    const tour = await playTurn(supabase, { ...base, text: "je me repose une heure", choice: { kind: "free" } });
    expect("error" in tour).toBe(false);
    expect(takeShortRest).toHaveBeenCalledTimes(1);
    expect(takeShortRest).toHaveBeenCalledWith(supabase, expect.objectContaining({ ctx: fiche }));
    expect(compteur.appels).toBe(1);
  });

  it("un échange relit la fiche après coup : le sac a changé", async () => {
    await playTurn(supabase, { ...base, text: "j'achète une corde", choice: { kind: "trade", direction: "buy", entryId: "corde", targetId: null } as never });
    expect(compteur.appels).toBe(2);
  });

  it("un encaissement applique le tour avec la fiche lue par la résolution", async () => {
    resolveIntentRequest.mockResolvedValue({
      record: { ...actionLibre, kind: "roll", detail: { intent: { text: "je fouille", kind: "skill_check" } } },
      chained: null,
      ctx: fiche as unknown as CharacterActionContext,
    });
    const tour = await playEncashedTurn(supabase, { entityId: "pj", campaignId: "partie", callerId: "joueur", locale: "fr", natural: 12, origin: "volet" });
    expect("error" in tour).toBe(false);
    // La résolution simulée a « lu » la fiche ; l'application n'en relit aucune.
    expect(compteur.appels).toBe(0);
  });
});
