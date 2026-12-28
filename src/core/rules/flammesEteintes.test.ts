import { describe, expect, it } from "vitest";
import { feuxEteintsParLesZones } from "./flammesEteintes";
import type { ZonePosee } from "./zones";

const tempete = { instanceId: "z", label: "Tempête de neige", centre: { x: 0, y: 0 }, zone: { area: { shape: "cylinder", size: 6, height: 12, origin: "point" }, scene: { douses_flames: true } } } as unknown as ZonePosee;

describe("Tempête de neige : les flammes exposées s'éteignent (V4-195)", () => {
  const effets = [
    { instanceId: "f1", bearer: "participant:a", ruleKey: "alchemists-fire", effectId: "burning", label: "En feu" },
    { instanceId: "f2", bearer: "participant:a", ruleKey: "bless", effectId: "bless", label: "Bénédiction" },
    { instanceId: "t1", bearer: "participant:a", ruleKey: "torch", effectId: "lumiere", label: "Torche allumée", tags: ["open_flame"] },
    { instanceId: "l1", bearer: "participant:a", ruleKey: "lantern-hooded", effectId: "lumiere", label: "Lanterne à capuchon allumée" },
  ];
  it("dans la zone, l'effet En feu du porteur s'éteint", () => {
    expect(feuxEteintsParLesZones(effets, "participant:a", [tempete], { x: 1, y: 1 })).toEqual({ instanceIds: ["f1", "t1"], zone: "Tempête de neige" });
  });
  it("hors de la zone, ou sans position, rien", () => {
    expect(feuxEteintsParLesZones(effets, "participant:a", [tempete], { x: 20, y: 0 })).toBeNull();
    expect(feuxEteintsParLesZones(effets, "participant:a", [tempete], null)).toBeNull();
  });
});
