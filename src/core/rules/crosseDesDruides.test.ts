import { instantiateDurableEffect } from "./durableEffects";
import { describe, expect, it } from "vitest";
import { choisitLaForce, frappeSousLaCrosse, sousLaCrosse } from "./crosseDesDruides";
import { weaponAttackAbility } from "./action";
import { evaluate } from "../formula/evaluate";
import { parseFormula } from "../formula";
import type { WeaponData } from "./srdMapping";
import type { Rng } from "../dice/rng";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { zEffectsBlockData } from "../schemas/rule-blocks/spellBlocks";
import { varianteDansLaPhrase } from "./varianteDansLaPhrase";

/** V4-195 — Crosse des druides : le gourdin ou le bâton tenu frappe par la caractéristique d'incantation, au dé du sort. */
const baton: WeaponData = { damageDice: "1d6", damageType: "bludgeoning", versatileDamageDice: "1d8", properties: ["versatile"], isRanged: false, masteryKey: "topple" };
const sansDe: Rng = { nextInt: () => 0 };

describe("V4-195 — Crosse des druides", () => {
  it("le bâton prend le dé du sort, à une main comme à deux, et la Sagesse ; une épée reste telle quelle", () => {
    const sous = sousLaCrosse(baton, "quarterstaff", { count: 1, faces: 8 }, "wis");
    expect(sous).toMatchObject({ damageDice: "1d8", versatileDamageDice: "1d8" });
    expect(sous.properties).toContain("ability:wis");
    expect(sousLaCrosse(baton, "longsword", { count: 1, faces: 8 }, "wis")).toBe(baton);
    expect(sousLaCrosse(baton, "quarterstaff", undefined, "wis")).toBe(baton);
  });

  it("l'attaque prend la Sagesse quand elle vaut mieux que la Force, la Force sinon", () => {
    const sous = sousLaCrosse(baton, "quarterstaff", { count: 1, faces: 8 }, "wis");
    expect(weaponAttackAbility(sous.properties, false, 0, 2, -1, { str: 0, dex: 2, con: 1, int: 0, wis: 3, cha: -1 })).toBe("wis");
    expect(weaponAttackAbility(sous.properties, false, 4, 2, -1, { str: 4, dex: 2, con: 1, int: 0, wis: 3, cha: -1 })).toBe("str");
    expect(weaponAttackAbility(sous.properties, false, 0, 2, -1)).toBe("str");
  });

  it("le dé du sort monte avec le niveau : d8, d10 au 5, d12 au 11, 2d6 au 17", () => {
    const faces = parseFormula("8 + 2 * min(2, floor(({level} + 1) / 6)) - 6 * floor(({level} + 1) / 18)");
    const nombre = parseFormula("1 + floor(({level} + 1) / 18)");
    const a = (level: number) => `${evaluate(nombre, { level }, sansDe, "average").value}d${evaluate(faces, { level }, sansDe, "average").value}`;
    expect([1, 4, 5, 10, 11, 16, 17, 20].map(a)).toEqual(["1d8", "1d8", "1d10", "1d10", "1d12", "1d12", "2d6", "2d6"]);
  });
});

describe("V4-195 — Crosse des druides : les dégâts de force au choix", () => {
  const EFFETS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload: unknown }>;
  const bloc = zEffectsBlockData.parse(EFFETS["shillelagh"]!.payload);

  it("posé avec la variante de force, le bâton frappe en force ; sinon il garde son type", () => {
    expect(sousLaCrosse(baton, "quarterstaff", { count: 1, faces: 8, damageType: "force" }, "wis").damageType).toBe("force");
    expect(sousLaCrosse(baton, "quarterstaff", { count: 1, faces: 8 }, "wis").damageType).toBe("bludgeoning");
  });

  it("le sort offre deux variantes ; la force pose la cible `spell_weapon.force`", () => {
    expect(bloc.variants?.map((v) => v.id)).toEqual(["force", "arme"]);
    const force = bloc.durable_effects.find((d) => d.id === "shillelagh-force")!;
    expect(force.modifiers.some((m) => m.target === "spell_weapon.force")).toBe(true);
    expect(varianteDansLaPhrase(bloc, "je lance Crosse des druides sur mon bâton, dégâts de force")).toBe("force");
  });

  it("les deux effets se lient au gourdin ou au bâton tenu, et tombent quand il quitte la main", () => {
    for (const d of bloc.durable_effects) expect(d.held_weapon).toEqual(["club", "quarterstaff"]);
    const effet = instantiateDurableEffect(bloc.durable_effects[0]!, { bearer: "pj", source: "pj", activationId: "cast:shillelagh", round: null, currentTurn: null });
    expect(effet.armesTenues).toEqual(["club", "quarterstaff"]);
  });
});


describe("Crosse des druides : la force à chaque coup (V4-195)", () => {
  const crosse = { count: 1, faces: 8 };
  it("seul un gourdin ou un bâton sous le sort peut frapper en force", () => {
    expect(frappeSousLaCrosse("club", crosse)).toBe(true);
    expect(frappeSousLaCrosse("dagger", crosse)).toBe(false);
    expect(frappeSousLaCrosse("club", undefined)).toBe(false);
  });
  it("la phrase choisit la force", () => {
    expect(choisitLaForce("je frappe le loup de mon bâton, en dégâts de force")).toBe(true);
    expect(choisitLaForce("je frappe de toutes mes forces")).toBe(false);
    expect(choisitLaForce("je le frappe")).toBe(false);
  });
});
