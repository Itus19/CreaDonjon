import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { deathSaveRules } from "./deathSaves";
import { applyPatches } from "./patches";
import { resolveDeclaredModifiers, type DeclaredModifier, type ResolvedFeature } from "./sheet";
import { runTriggers, zTrigger, type TriggerActorState } from "./triggers";

/**
 * V4-70 — le guerrier complet : les règles saisies à la main pour les
 * niveaux 5 à 19 et le Champion se lisent comme le moteur les lira après
 * l'import (`ingest-srd.ts`), et font ce que dit le SRD 5.2.1.
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const TRIGGERS = lire("triggers-2024.json");
const MODIFIERS = lire("modifiers-2024.json");
const PLAYABLE = lire("playable-2024.json");
const CHOICES = lire("choices-2024.json");
const SUBCLASSES = lire("subclasses-2024.json");

const des: Rng = { nextInt: () => 0 };
const champion = (numbers: Record<string, number>): TriggerActorState => ({ conditions: [], features: [], numbers });
const declencheurs = (cle: string) => (TRIGGERS[cle]!.triggers as unknown[]).map((t) => zTrigger.parse(t));
const debutDeTour = (cle: string, numbers: Record<string, number>) =>
  runTriggers({ event: { event: "turn_start", subject: "edran" }, triggers: declencheurs(cle), ctx: { actors: { edran: champion(numbers) } }, rng: des, self: "edran" }).effects;

describe("Héros du champ d'honneur (Champion 10)", () => {
  it("au début de son tour, le Champion reçoit l'Inspiration héroïque (le service ne l'accorde qu'à qui n'en a pas)", () => {
    expect(debutDeTour("champion-heroic-warrior", {})).toEqual([{ action: "grant_inspiration", who: "edran" }]);
  });
});

describe("Survivant (Champion 18)", () => {
  const base = { "hp.max": 180, "ability.con": 3 };
  it("Ralliement héroïque : en sang et debout, 5 + Constitution PV au début du tour", () => {
    expect(debutDeTour("champion-survivor", { ...base, "hp.current": 90 })).toEqual([{ action: "heal", who: "edran", amount: 8 }]);
    expect(debutDeTour("champion-survivor", { ...base, "hp.current": 1 })).toEqual([{ action: "heal", who: "edran", amount: 8 }]);
  });

  it("ni au-dessus de la moitié de ses PV, ni à 0 PV", () => {
    expect(debutDeTour("champion-survivor", { ...base, "hp.current": 91 })).toEqual([]);
    expect(debutDeTour("champion-survivor", { ...base, "hp.current": 0 })).toEqual([]);
  });

  it("Défier la mort : avantage aux jets contre la mort, et un 18 vaut un 20", () => {
    const declares = (MODIFIERS["champion-survivor"]!.modifiers as DeclaredModifier[]) ?? [];
    expect(deathSaveRules(resolveDeclaredModifiers(declares, "champion-survivor", "Survivant", 3))).toEqual({ advantage: true, critFrom: 18 });
  });
});

describe("Critique supérieur (Champion 15) et Style de combat supplémentaire (Champion 7)", () => {
  const features = (SUBCLASSES.champion!.features ?? {}) as Record<string, { modifiers?: unknown[]; grants?: unknown[] }>;
  it("critique sur 18-20 à l'arme, sur la fiche de règle comme sur la sous-classe", () => {
    expect(features["Superior Critical"]?.modifiers).toEqual([{ target: "crit_range.weapon", op: "set", value: 18 }]);
    expect(validateBlockData("modifiers", { modifiers: MODIFIERS["champion-superior-critical"]!.modifiers })).toBeTruthy();
  });

  it("un deuxième don de Style de combat, ouvert par la sous-classe ; la fiche de règle le dit jouable", () => {
    expect(features["Additional Fighting Style"]?.grants).toEqual([expect.objectContaining({ from: { kind: "feat", category: "fighting-style" } })]);
    expect(validateBlockData("choices", { grants: CHOICES["champion-additional-fighting-style"]!.grants })).toBeTruthy();
  });
});

describe("Faveur épique (Guerrier 19)", () => {
  it("le choix d'un don de Faveur épique", () => {
    expect(validateBlockData("choices", { grants: CHOICES["fighter-epic-boon"]!.grants })).toMatchObject({ grants: [{ from: { kind: "feat", category: "epic-boon" } }] });
  });
});

describe("Décalage tactique (Guerrier 5)", () => {
  it("Second souffle accorde aussi la moitié de la Vitesse en mouvement", () => {
    const souffle = zActivationBlockData.parse((PLAYABLE["fighter-second-wind"] as { activation: unknown }).activation);
    const bloc = validateBlockData("modifiers", { modifiers: [], patches: MODIFIERS["fighter-tactical-shift"]!.patches }) as { patches: ResolvedFeature["patches"] };
    const apres = applyPatches([
      { key: "fighter-second-wind", label: "Second souffle", source: "class:fighter", modifiers: [], activation: souffle },
      { key: "fighter-tactical-shift", label: "Décalage tactique", source: "class:fighter", modifiers: [], patches: bloc.patches },
    ]);
    const effets = apres[0]!.activation!.activations.find((a) => a.id === "second-wind")!.effects;
    expect(effets.map((e) => e.action)).toEqual(["heal", "grant_budget"]);
    expect(effets[1]).toMatchObject({ kind: "movement" });
  });
});

describe("Botte tactique (Guerrier 9)", () => {
  it("trois choix sans coût, à son attaque qui touche, chacun remplaçant la botte par Sape, Poussée ou Ralentissement", () => {
    const bloc = zActivationBlockData.parse((PLAYABLE["fighter-tactical-master"] as { activation: unknown }).activation);
    expect(bloc.activations.map((a) => a.roll_operations)).toEqual([[{ op: "replace_mastery", mastery: "sap" }], [{ op: "replace_mastery", mastery: "push" }], [{ op: "replace_mastery", mastery: "slow" }]]);
    for (const a of bloc.activations) expect(a.trigger).toEqual({ on: "roll", roll: "attack", subject: "self", when: "hit" });
  });
});
