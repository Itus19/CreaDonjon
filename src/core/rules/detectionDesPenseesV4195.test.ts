import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { instantiateDurableEffect } from "./durableEffects";
import { liberationsDesEffets } from "./zones";

/**
 * V4-195 (Détection des pensées) — « la cible peut consacrer l'action de son tour à effectuer un test
 * d'Intelligence (Arcanes) contre votre DD de sauvegarde des sorts ; en cas de réussite, le sort prend fin ».
 * La cible sondée porte « Esprit sondé » ; s'en libérer met fin aux effets de lecture des pensées du lanceur.
 */
const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation: unknown }>;
const bloc = zActivationBlockData.parse(PLAYABLE["detect-thoughts"]!.activation);

describe("Détection des pensées : la cible sondée chasse l'intrus", () => {
  const def = bloc.durable_effects!.find((d) => d.id === "detect-thoughts-probed")!;

  it("l'échec au sondage pose l'effet sur la cible", () => {
    const sonder = bloc.activations.find((a) => a.id === "detect-thoughts-probe")!;
    const jet = sonder.effects[0]!;
    expect(jet.action === "saving_throw" && jet.on_fail?.some((e) => e.action === "apply_effect" && e.effect === "detect-thoughts-probed")).toBe(true);
  });

  it("une action, Intelligence (Arcanes) contre le DD des sorts ; réussie, elle met fin au sort du lanceur", () => {
    expect(def.unique_per_source).toBe(true);
    const effet = instantiateDurableEffect(def, { bearer: "participant:espion", source: "mage", activationId: "a", round: 1, currentTurn: null, escapeDc: 14 });
    expect(liberationsDesEffets([effet], "participant:espion")).toEqual([
      { zoneId: effet.instanceId, label: effet.label, ability: "int", skill: "arcana", dc: 14, conditions: [], effet: true, finALaSource: { source: "mage", tags: ["thought_reading"] } },
    ]);
  });

  it("sans `ends_source_tags`, rien ne change pour les autres libérations", () => {
    const effet = { instanceId: "e", label: "Frappe piégeuse", bearer: "p", source: "r", conditions: ["restrained"], escape: { ability: "str" as const, dc: 13 } };
    expect(liberationsDesEffets([effet], "p")[0]!.finALaSource).toBeUndefined();
  });
});
