import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zEffectsBlockData } from "../schemas/rule-blocks/spellBlocks";
import { spellSummary } from "./spellCast";
import { etatsVusPar } from "./reveleALaSource";

/** V4-195 — Épine mentale : la cible qui rate ne peut se cacher du lanceur, et son Invisibilité ne lui sert à rien contre lui. */
const lien = { bearer: "participant:orc", source: "pj", sourceLink: { revealed_to_source: true } };

describe("Épine mentale : la cible révélée à sa source", () => {
  it("le lanceur ne la voit plus Invisible ni Cachée ; les autres, si", () => {
    expect(etatsVusPar(["invisible", "hidden", "prone"], [lien], "participant:orc", ["pj"])).toEqual(["prone"]);
    expect(etatsVusPar(["invisible", "hidden"], [lien], "participant:orc", ["barde"])).toEqual(["invisible", "hidden"]);
  });

  it("un effet porté par une autre créature, ou sans ce lien, ne change rien", () => {
    expect(etatsVusPar(["invisible"], [{ ...lien, bearer: "participant:gob" }], "participant:orc", ["pj"])).toEqual(["invisible"]);
    expect(etatsVusPar(["invisible"], [{ ...lien, sourceLink: { no_harm: true } }], "participant:orc", ["pj"])).toEqual(["invisible"]);
  });

  it("la fiche du sort : JS de Sagesse, 3d8 psychiques (moitié sur une réussite), le lien posé sur un échec", () => {
    const EFFETS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload: unknown }>;
    const bloc = zEffectsBlockData.parse(EFFETS["mind-spike"]!.payload);
    const r = spellSummary(bloc);
    expect(r.genre).toBe("save");
    expect(r.save).toMatchObject({ ability: "wis", half: true });
    expect(r.damageType).toBe("psychic");
    const def = bloc.durable_effects.find((d) => d.id === "mind-spike")!;
    expect(def.source_link).toEqual({ revealed_to_source: true });
    expect(def.concentration).toBe(true);
  });
});

describe("Épine mentale jouable partout", () => {
  it("la fiche ne cite plus de manque", () => {
    const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, unknown>;
    expect(PLAYABLE["mind-spike"]).toBeUndefined();
  });
});
