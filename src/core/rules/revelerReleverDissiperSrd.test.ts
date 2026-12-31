import { estUneDetection } from "./reveler";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { zEffectsBlockData as zEffectPayload } from "../schemas/rule-blocks/blocks";
import { runEffectList } from "./effectList";
import { spellSummary } from "./spellCast";
import { dissiper } from "./dissiper";
import { verdictDeRelevee, type RaiseSpec } from "./relever";
import { reveler } from "./reveler";
import type { ResolvedEffect } from "./triggers";

/**
 * V4-112 — les sorts du SRD 5.2.1 saisis dans `data/srd/spell-effects-2024.json`
 * avec les briques C16, C17, C20 : chaque charge se valide, se résout par
 * l'exécuteur unique (`runEffectList`, avec les nombres que le lancer donne :
 * `slot.level`, `spell_mod`) et se tranche par le noyau.
 */

const DATA = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload?: unknown }>;
const charge = (cle: string) => zEffectPayload.parse(DATA[cle]?.payload);
const rng = { nextInt: (max: number) => Math.min(max - 1, 11) }; // un d20 qui fait 12

function jouer(cle: string, numbers: Record<string, number> = {}): ResolvedEffect[] {
  const c = charge(cle);
  const r = runEffectList({
    effects: c.effects,
    durableEffects: c.durable_effects,
    actorId: "lanceur",
    targetIds: ["cible"],
    ctx: { actors: { lanceur: { conditions: [], features: [], numbers }, cible: { conditions: [], features: [], numbers: {} } } },
    originId: `spell:${cle}`,
    currentTurn: null,
    round: null,
    rng,
  });
  if (!r.ok) throw new Error(`${cle} : ${r.reason}`);
  return r.effects;
}

describe("V4-112 — les charges du SRD", () => {
  it("chaque sort saisi a le genre de sa brique", () => {
    const genres = Object.fromEntries(
      ["detect-evil-and-good", "detect-poison-and-disease", "revivify", "raise-dead", "resurrection", "true-resurrection", "dispel-magic", "remove-curse", "greater-restoration", "lesser-restoration"].map((k) => [k, spellSummary(charge(k)).genre]),
    );
    expect(genres).toEqual({
      "detect-evil-and-good": "detect",
      "detect-poison-and-disease": "detect",
      revivify: "raise",
      "raise-dead": "raise",
      resurrection: "raise",
      "true-resurrection": "raise",
      "dispel-magic": "end_effect",
      "remove-curse": "end_effect",
      "greater-restoration": "end_effect",
      "lesser-restoration": "end_effect",
    });
  });

  it("Retour à la vie : morte depuis moins d'une minute, revient avec 1 PV", () => {
    const [e] = jouer("revivify");
    expect(e).toMatchObject({ action: "raise_dead", who: "cible", hp: 1, within: { amount: 1, unit: "minute" } });
    if (e?.action !== "raise_dead") throw new Error("pas un retour à la vie");
    const spec: RaiseSpec = e;
    expect(verdictDeRelevee(spec, { dead: true, diedMinutesAgo: 0.5, hpMax: 30 })).toEqual({ ok: true, hp: 1, penalty: 0 });
    expect(verdictDeRelevee(spec, { dead: true, diedMinutesAgo: 2, hpMax: 30 })).toEqual({ ok: false, reason: "too_late" });
  });

  it("Résurrection : tous ses PV, et le malus", () => {
    const [e] = jouer("resurrection");
    expect(e).toMatchObject({ action: "raise_dead", hp: "max", penalty: 4, restores_body: true, not_undead: true });
  });

  it("Dissipation de la magie au 3e niveau : le niveau d'emplacement et le modificateur d'incantation, lus chez le lanceur", () => {
    const [e] = jouer("dispel-magic", { "slot.level": 3, spell_mod: 4 });
    expect(e).toEqual({ action: "end_effect", who: "cible", spells: { max_level: 3, check_bonus: 4 }, which: "all" });
    if (e?.action !== "end_effect") throw new Error("pas une fin d'effet");
    const r = dissiper(e, [
      { instanceId: "lenteur", label: "Lenteur", spellLevel: 3, tags: [], conditions: [] },
      { instanceId: "metamorphose", label: "Métamorphose", spellLevel: 4, tags: [], conditions: [] },
    ], [], rng);
    // 12 + 4 = 16 contre DD 14.
    expect(r.ended.map((x) => [x.instanceId, x.how])).toEqual([["lenteur", "level"], ["metamorphose", "check"]]);
  });

  it("Restauration suprême : un effet au choix, Charmé ou Pétrifié ou une malédiction", () => {
    const [e] = jouer("greater-restoration");
    expect(e).toEqual({ action: "end_effect", who: "cible", conditions: ["charmed", "petrified"], tags: ["curse"], which: "one" });
  });

  it("Détection du mal et du bien : les six types, à 9 m", () => {
    const [e] = jouer("detect-evil-and-good");
    if (e?.action !== "reveal") throw new Error("pas une révélation");
    const what = e.what;
    if (!estUneDetection(what)) throw new Error("pas une détection");
    const r = reveler({ ...e, what }, [
      { id: "goule", label: "Goule", known: true, distance_m: 6, barrier: null, kind: "creature", creature_type: "undead" },
      { id: "garde", label: "Garde", known: true, distance_m: 3, barrier: null, kind: "creature", creature_type: "humanoid" },
    ]);
    expect(r.map((x) => x.id)).toEqual(["goule"]);
  });
});
