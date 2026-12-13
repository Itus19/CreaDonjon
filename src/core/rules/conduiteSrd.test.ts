import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { zEffectsBlockData as zEffectPayload } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { chargeDuSort } from "./chargeDuSort";
import { conduiteDuTour, ordreDansLaPhrase } from "./conduite";
import { runEffectList } from "./effectList";
import { spellSummary } from "./spellCast";
import type { EffectNode } from "./triggers";

/**
 * V4-114 — les règles du SRD 5.2.1 saisies avec les briques C18 (conduite
 * imposée) et G4 (table tirée) : Injonction, Suggestion, Confusion (sorts),
 * Sac à malices (objet). Chaque charge se valide, se résout par l'exécuteur
 * unique, et pose sur la cible ratée l'effet qui porte l'ordre.
 */

const SORTS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload?: unknown }>;
const OBJETS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const charge = (cle: string) => zEffectPayload.parse(SORTS[cle]?.payload);

/** Un dé truqué : chaque appel rend la face suivante (le d20 de sauvegarde d'abord). */
function des(...faces: number[]) {
  let i = 0;
  return { nextInt: (max: number) => Math.min(max - 1, (faces[i++] ?? 1) - 1) };
}

function lancer(cle: string, variante: string | null, faces: number[]) {
  const c = chargeDuSort({ effects: charge(cle), scaling: undefined, level: 1, damageType: variante });
  const r = runEffectList({
    effects: c.effects,
    durableEffects: c.durable_effects,
    actorId: "lanceur",
    targetIds: ["garde"],
    ctx: { actors: { lanceur: { conditions: [], features: [], numbers: { spell_save_dc: 13, "slot.level": 1 } }, garde: { conditions: [], features: [], numbers: { "save.wis": 0 } } } },
    originId: `spell:${cle}`,
    currentTurn: null,
    round: 1,
    rng: des(...faces),
  });
  if (!r.ok) throw new Error(`${cle} : ${r.reason}`);
  return r;
}

describe("V4-114 — Injonction", () => {
  it("offre ses cinq ordres, et lit celui que la phrase nomme", () => {
    const resume = spellSummary(charge("command"));
    expect(resume.genre).toBe("save");
    const offerts = resume.orders.filter((o) => o.variant !== null).map((o) => o.order);
    expect(offerts).toEqual(["approach", "drop", "flee", "grovel", "halt"]);
    expect(ordreDansLaPhrase("Je lance Injonction sur le garde : « Fuis ! »", offerts)).toBe("flee");
  });

  it("« Fuis » : la sauvegarde ratée pose l'ordre jusqu'à la fin du prochain tour du garde", () => {
    const r = lancer("command", "flee", [3]);
    expect(r.effects.find((e) => e.action === "saving_throw")).toMatchObject({ passed: false });
    expect(r.applied).toHaveLength(1);
    expect(r.applied[0]).toMatchObject({ bearer: "garde", conduct: { order: "flee" }, untilTurnEnd: { actor: "garde", left: 1 } });
    expect(conduiteDuTour(r.applied[0]!.conduct!, des(), { aPortee: [] }).geste).toEqual({ kind: "flee" });
  });

  it("une sauvegarde réussie ne pose rien", () => {
    expect(lancer("command", "flee", [18]).applied).toHaveLength(0);
  });
});

describe("V4-114 — Suggestion", () => {
  it("Charmé, cesse le combat, jusqu'à subir des dégâts de la lanceuse ou de ses alliés", () => {
    const r = lancer("suggestion", null, [2]);
    expect(r.applied[0]).toMatchObject({ conditions: ["charmed"], conduct: { order: "no_attack" }, concentration: true });
    expect(r.applied[0]!.endsOn).toContainEqual({ event: "damage_taken", subject: "bearer", by: "source_side" });
  });
});

describe("V4-114 — Confusion", () => {
  it("pose la table du d10, la sauvegarde répétée et ses restrictions", () => {
    const r = lancer("confusion", null, [5]);
    const e = r.applied[0]!;
    expect(e.repeatSave).toEqual({ ability: "wis", dc: 13 });
    expect(e.restrictions).toEqual(["no_bonus_action", "no_reaction"]);
    // Au début de son tour, le serveur tire : 7, puis la créature au contact frappée au hasard.
    expect(conduiteDuTour(e.conduct!, des(7, 1), { aPortee: ["mira", "brug"] })).toEqual({ order: "attack_random", roll: 7, die: 10, geste: { kind: "attack_random", targetId: "mira" } });
    expect(conduiteDuTour(e.conduct!, des(3), { aPortee: ["mira"] }).geste).toEqual({ kind: "halt" });
  });
});

describe("V4-114 (G4) — Sac à malices", () => {
  const bloc = zActivationBlockData.parse(OBJETS["bag-of-tricks"]?.activation);
  const tirer = (effects: EffectNode[], face: number) => {
    const r = runEffectList({ effects, durableEffects: [], actorId: "pj", targetIds: ["pj"], ctx: { actors: { pj: { conditions: [], features: [], numbers: {} } } }, originId: "item:sac", currentTurn: null, round: null, rng: des(face) });
    if (!r.ok) throw new Error(r.reason);
    return r.effects;
  };

  it("le sac gris : le d8 tiré par le serveur fait sortir la créature de sa ligne", () => {
    const [act] = bloc.activations;
    const r = tirer(act!.effects, 7);
    expect(r[0]).toEqual({ action: "roll_table", label: "Sac à malices gris", die: 8, roll: 7, entry: "Loup sanguinaire" });
    expect(r[1]).toMatchObject({ action: "summon", creature: "dire-wolf" });
  });

  it("le sac fauve, sa propre table", () => {
    const fauve = bloc.activations[0]!.variants!.find((v) => v.id === "tan")!;
    expect(tirer(fauve.effects, 8)[1]).toMatchObject({ action: "summon", creature: "tiger" });
  });
});

describe("V4-114 — Suggestion ne tombe que sur les dégâts du camp de la lanceuse", () => {
  it("ses deux effets portent la fin « source_side »", () => {
    const durables = charge("suggestion").durable_effects ?? [];
    expect(durables.length).toBeGreaterThan(0);
    for (const d of durables) expect(d.ends_on).toEqual([{ event: "damage_taken", subject: "bearer", by: "source_side" }]);
  });
});

describe("V4-114 — Domination (bête, personne, monstre)", () => {
  it.each([
    ["dominate-beast", ["beast"]],
    ["dominate-person", ["humanoid"]],
    ["dominate-monster", undefined],
  ])("%s : Charmée, l'ordre « Sers », JS refait aux dégâts, filtre de cible", (cle, types) => {
    const c = charge(cle);
    expect(c.targets?.filter?.creature_types).toEqual(types);
    expect(spellSummary(c).orders).toEqual([{ variant: null, order: "serve" }]);
    const r = lancer(cle, null, [2]);
    expect(r.ok && r.applied[0]).toMatchObject({ bearer: "garde", conditions: ["charmed"], conduct: { order: "serve" }, repeatSave: { ability: "wis", dc: 13, on: "damage_taken" }, concentration: true });
  });
});
