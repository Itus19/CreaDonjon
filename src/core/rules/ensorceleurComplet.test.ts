import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { METAMAGIES } from "./ensorceleur";

/**
 * V4-134 — l'ensorceleur complet : les règles saisies à la main se lisent comme
 * le moteur les lira après l'import (`ingest-srd.ts`), et font ce que dit le SRD 5.2.1.
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const MODIFIERS = lire("modifiers-2024.json");
const CHOICES = lire("choices-2024.json");
const GRANTED = lire("granted-spells-2024.json");

const activation = (cle: string) => zActivationBlockData.parse((PLAYABLE[cle] as { activation: unknown }).activation);

describe("les fiches de règle de l'ensorceleur se lisent", () => {
  it("Sorcellerie innée : action Bonus, deux usages au repos long, 1 minute, avantage aux attaques de sort et DD +1", () => {
    const b = activation("sorcerer-innate-sorcery");
    expect(b.activations[0]!.cost.action).toBe("bonus");
    expect(b.durable_effects[0]!.modifiers).toEqual([{ target: "attack.spell", op: "advantage" }, { target: "spell_dc", op: "add", value: 1 }]);
    expect(b.durable_effects[0]!.duration).toEqual({ unit: "minute", amount: 1 });
    expect((validateBlockData("resources", (PLAYABLE["sorcerer-innate-sorcery"] as { resources: unknown }).resources) as { resources: { recharge: string }[] }).resources[0]!.recharge).toBe("long_rest");
  });

  it("Sorcellerie incarnée : le même effet pour 2 points de sorcellerie", () => {
    const b = activation("sorcerer-sorcery-incarnate");
    expect(b.activations[0]!.cost.resources).toEqual([{ key: "sorcery-points", amount: { op: "num", value: 2 } }]);
    expect(b.durable_effects[0]!.id).toBe("innate-sorcery");
  });

  it("Ailes draconiques : vol de 18 m pendant 1 heure ; 3 points rendent l'usage, sans action", () => {
    const b = activation("draconic-sorcery-dragon-wings");
    expect(b.durable_effects[0]!.modifiers).toEqual([{ target: "speed.fly", op: "max", value: 60 }]);
    expect(b.activations[1]!.cost).toMatchObject({ action: "none", resources: [{ key: "sorcery-points" }] });
    expect(b.activations[1]!.effects).toEqual([{ action: "restore_resource", who: "self", key: "dragon-wings", all: true }]);
  });

  it("Source de magie et Métamagie n'ont plus de lacune déclarée", () => {
    expect(PLAYABLE["sorcerer-font-of-magic"]!.coverage).toBeUndefined();
    expect(PLAYABLE["sorcerer-metamagic"]!.coverage).toBeUndefined();
  });

  it("Métamagie : 2 options, puis 2 de plus aux niveaux 10 et 17, parmi les dix du catalogue", () => {
    const bloc = validateBlockData("choices", { grants: CHOICES["sorcerer-metamagic"]!.grants }) as { grants: { count?: number; at_level?: number; from: { options?: { id: string }[] } }[] };
    expect(bloc.grants.map((g) => [g.count, g.at_level])).toEqual([[2, undefined], [2, 10], [2, 17]]);
    expect(bloc.grants[0]!.from.options!.map((o) => o.id)).toEqual(METAMAGIES.map((m) => m.id));
  });

  it("Résistance draconique : PV au niveau d'ensorceleur, CA sans armure 10 + Dex + Cha", () => {
    const bloc = validateBlockData("modifiers", { modifiers: MODIFIERS["draconic-sorcery-draconic-resilience"]!.modifiers }) as { modifiers: { target: string }[] };
    expect(bloc.modifiers.map((m) => m.target)).toEqual(["hp.max", "ac.unarmored"]);
  });

  it("Compagnon draconique : Convocation de dragon une fois sans emplacement par repos long", () => {
    expect(GRANTED["draconic-sorcery-dragon-companion"]!.spells).toEqual([{ key: "summon-dragon", at_level: 18, always_prepared: true, free_cast: { uses: 1, refresh: "long_rest" } }]);
  });
});
