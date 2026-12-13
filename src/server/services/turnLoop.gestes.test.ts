import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ResolvedTurnRecord } from "@/src/server/services/turnIntent";

/**
 * V4-64 (ADR 0151) — en combat, le tour du personnage solo est une suite de
 * gestes : les PNJ ne jouent qu'à sa fin. Tout ce qui touche la base est
 * simulé ; le compte du tour (`turn_usage.budget`) vit dans `compte`, dépensé
 * par le vrai noyau (`tourSolo.ts`, `turnBudget.ts`).
 */

vi.mock("server-only", () => ({}));

const { compteur, fiche, executeIntent, takeLongRest, takeShortRest, resolveIntentRequest, resumeIntentRequest, sceneLue } = vi.hoisted(() => {
  const fiche = {
    entityId: "pj",
    entityName: "Elisawen",
    worldId: "monde",
    campaignId: "partie",
    rulesetId: "regles",
    characterData: { classes: [{ class: { kind: "rule", key: "fighter" }, level: 1 }], choices: {} },
    spellcastingData: undefined,
    hitDiceTotals: { d10: 1 },
    inventoryData: {
      items: [
        { id: "dague", ref: { kind: "rule", key: "dagger" }, equipped: true, qty: 1 },
        { id: "dague2", ref: { kind: "rule", key: "dagger" }, equipped: true, qty: 1 },
        { id: "epee", ref: { kind: "rule", key: "longsword" }, equipped: true, qty: 1 },
      ],
    },
    weaponByKey: { dagger: { properties: ["light", "finesse"] }, longsword: { properties: ["versatile"] } } as Record<string, { properties: string[] }>,
    activeEffects: [],
    sheet: {
      speed: { value: 30 },
      size: { value: "medium", sources: [] },
      attacksPerAction: 1,
      features: [],
      bonusActionOptions: [] as string[],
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
    resumeIntentRequest: vi.fn(),
    sceneLue: { valeur: null as SceneState | null },
  };
});

vi.mock("@/src/server/services/characterActions", () => ({
  armeDuPersonnage: () => ({ error: "item_not_found" }),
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
  resumeIntentRequest,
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
    tombes: [],
  })),
  fireActorTriggers: vi.fn(async () => []),
}));
vi.mock("@/src/server/repos/combats", () => ({ listCombatParticipants: vi.fn(async () => []), listCombatsForCampaign: vi.fn(async () => []) }));
const { jouerTourDesPnj, compte, lignes } = vi.hoisted(() => ({
  jouerTourDesPnj: vi.fn(async () => ["Le gobelin attaque."]),
  compte: { budget: undefined as import("@/src/core/rules/turnBudget").TurnBudget | undefined, stamp: "1:0" },
  lignes: [
    { id: "l-pj", entity_id: "pj", is_ally: true, hp_current: 12 },
    { id: "l-gob", entity_id: "gob", is_ally: false, hp_current: 7 },
  ],
}));
vi.mock("@/src/server/services/soloNpcTurns", () => ({ jouerTourDesPnj }));
vi.mock("@/src/server/services/turnBudgetWrite", async () => {
  const { budgetForTurn } = await import("@/src/core/rules/turnBudget");
  const { depenserGeste, suiteDuTour } = await import("@/src/core/rules/tourSolo");
  const lire = () => ({ combatId: "combat", ligne: lignes[0], lignes, usage: { reaction_at: null, once: {} }, budget: budgetForTurn(compte.budget, compte.stamp), stamp: compte.stamp });
  return {
    lireTourDuPj: vi.fn(async () => lire()),
    depenserGesteSolo: vi.fn(async (_s: unknown, p: { cout: import("@/src/core/rules/tourSolo").CoutDuGeste; attacksPerAction: number }) => {
      const lu = lire();
      const neuf = !suiteDuTour(lu.budget, lu.stamp);
      const r = depenserGeste(lu.budget, p.cout, p.attacksPerAction);
      compte.budget = r.budget;
      return { ...r, neuf, lu: { ...lu, budget: r.budget } };
    }),
  };
});
vi.mock("@/src/server/services/rules", () => ({ resolveEntryBlocksInRulesetBatch: vi.fn(async () => new Map()) }));
vi.mock("@/src/server/services/spellActivations", () => ({ loadSpellActivations: vi.fn(async () => ({})) }));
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

const { playTurn, playEncashedTurn, playResumedSoloTurn } = await import("@/src/server/services/turnLoop");

const supabase = {} as Parameters<typeof playTurn>[0];
const base = { entityId: "pj", campaignId: "partie", callerId: "joueur", world: { id: "monde", slug: "monde" }, locale: "fr" as const, corrected: false };
const actionLibre: ResolvedTurnRecord = { kind: "player_action", facts: ["Elisawen : je regarde autour de moi"], eventId: "evt", detail: { intent: { text: "je regarde autour de moi", kind: "free" } }, effects: [] };
const encaisser = () => playEncashedTurn(supabase, { entityId: "pj", campaignId: "partie", callerId: "joueur", locale: "fr", natural: 12, origin: "volet" });
/** Une attaque d'arme encaissée, ratée (aucun dégât chaîné). */
const attaque = (arme: string, enPlus = false) =>
  resolveIntentRequest.mockResolvedValueOnce({
    record: { kind: "roll", facts: ["Elisawen attaque le gobelin."], eventId: "evt", effects: [], detail: { intent: { text: "j'attaque", kind: "weapon_attack", action_id: arme, ...(enPlus ? { light_extra: true } : {}) } } },
    chained: null,
    ctx: fiche as unknown as CharacterActionContext,
  });
const test = (kind: string) =>
  resolveIntentRequest.mockResolvedValueOnce({
    record: { kind: "roll", facts: ["Elisawen tente sa chance."], eventId: "evt", effects: [], detail: { intent: { text: "je tente", kind } } },
    chained: null,
    ctx: fiche as unknown as CharacterActionContext,
  });
const changements = (t: Awaited<ReturnType<typeof encaisser>>) => ("changes" in t ? t.changes : []);

describe("V4-64 — le tour solo en plusieurs gestes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    compte.budget = undefined;
    fiche.sheet.attacksPerAction = 1;
    fiche.sheet.bonusActionOptions = [];
    sceneLue.valeur = { ...emptyScene("auberge"), activeCombatId: "combat" };
    executeIntent.mockResolvedValue(actionLibre);
  });

  it("un guerrier de niveau 5 attaque deux fois dans le même tour ; les PNJ jouent après la seconde", async () => {
    fiche.sheet.attacksPerAction = 2;
    attaque("epee");
    await encaisser();
    expect(jouerTourDesPnj).not.toHaveBeenCalled();
    expect(compte.budget).toMatchObject({ attacks: 1, gestures: 1 });
    attaque("epee");
    const deux = await encaisser();
    expect(jouerTourDesPnj).toHaveBeenCalledTimes(1);
    expect("changes" in deux && deux.changes).toContain("Le gobelin attaque.");
  });

  it("une attaque puis l'attaque en plus (arme Légère) se font dans le même tour", async () => {
    attaque("dague");
    await encaisser();
    expect(jouerTourDesPnj).not.toHaveBeenCalled();
    attaque("dague2", true);
    const enPlus = await encaisser();
    expect(changements(enPlus).join(" ")).not.toContain("hors budget");
    expect(jouerTourDesPnj).toHaveBeenCalledTimes(1);
  });

  it("sans seconde arme Légère, une attaque à la dague finit le tour", async () => {
    attaque("epee");
    await encaisser();
    expect(jouerTourDesPnj).toHaveBeenCalledTimes(1);
  });

  it("une activation en action bonus (bouton de la fiche) et une action dans le même tour ; une seconde action est signalée", async () => {
    // Le bouton de la fiche (Second souffle) paie l'action bonus sur le même compte, sans compter de geste.
    compte.budget = { at: compte.stamp, action: 1, bonus: 0, attacks: 0, extraNotMagic: 0 };
    test("skill_check");
    await encaisser();
    expect(jouerTourDesPnj).toHaveBeenCalledTimes(1);
    test("skill_check");
    const encore = await encaisser();
    expect(changements(encore).join(" ")).toContain("hors budget");
  });

  it("une action, puis une action bonus utile qui reste : le tour attend ; « je finis mon tour » le ferme", async () => {
    fiche.sheet.bonusActionOptions = ["disengage"];
    test("skill_check");
    await encaisser();
    expect(jouerTourDesPnj).not.toHaveBeenCalled();
    executeIntent.mockResolvedValueOnce({ ...actionLibre, detail: { intent: { text: "je finis mon tour", kind: "free" } } });
    await playTurn(supabase, { ...base, text: "je finis mon tour", choice: { kind: "free" } });
    expect(jouerTourDesPnj).toHaveBeenCalledTimes(1);
  });

  it("plus aucun adversaire debout : le tour finit tout de suite", async () => {
    fiche.sheet.attacksPerAction = 2;
    lignes[1]!.hp_current = 0;
    try {
      attaque("epee");
      await encaisser();
      expect(jouerTourDesPnj).toHaveBeenCalledTimes(1);
    } finally {
      lignes[1]!.hp_current = 7;
    }
  });

  it("un geste hors combat reste un tour, comme avant", async () => {
    sceneLue.valeur = emptyScene("auberge");
    await playTurn(supabase, { ...base, text: "je regarde autour de moi", choice: { kind: "free" } });
    expect(jouerTourDesPnj).toHaveBeenCalledTimes(1);
    expect(compte.budget).toBeUndefined();
  });
  it("V4-137 : la reprise après la fenêtre dit ce que la réaction enchaînée a fait (Frappe occulte : À terre)", async () => {
    resumeIntentRequest.mockResolvedValueOnce({
      record: { kind: "roll", facts: ["Elisawen frappe le gobelin."], eventId: "evt", effects: [], detail: { intent: { text: "j'attaque", kind: "weapon_damage", action_id: "epee" } } },
      chained: null,
      ctx: fiche as unknown as CharacterActionContext,
    });
    const tour = await playResumedSoloTurn(supabase, {
      entityId: "pj",
      campaignId: "partie",
      callerId: "joueur",
      locale: "fr",
      origin: "volet",
      preset: { natural: 6, total: 9 },
      reactors: [],
      faits: ["Le gobelin est À terre."],
    });
    expect(changements(tour)).toContain("Le gobelin est À terre.");
  });
});
