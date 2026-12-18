import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { zEffectsBlockData as zEffectPayload } from "../schemas/rule-blocks/blocks";
import { zModifier } from "../schemas/rule-blocks/primitives";
import { runEffectList } from "./effectList";
import { spellSummary } from "./spellCast";
import { appliquerSurObjet, objetDeLaScene, ouvertureSansMagie } from "./objetDuMonde";
import { ceQuePercoit, examinerIllusion, type Illusion } from "./illusion";
import { resoudreTeleportation } from "./voyageLointain";
import { contenanceDesModificateurs, poidsPorteAvecContenants } from "./encumbrance";
import type { ResolvedEffect } from "./triggers";

/**
 * V4-116 — les sorts et l'objet du SRD 5.2.1 saisis avec les briques G1, G2,
 * G3 : chaque charge se valide, se résout par l'exécuteur unique
 * (`runEffectList`, avec le DD des sorts du lanceur) et se joue par le noyau.
 */

const SORTS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload?: unknown }>;
const OBJETS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2024.json"), "utf-8")) as Record<string, { modifiers?: { modifiers: unknown[] } }>;
const charge = (cle: string) => zEffectPayload.parse(SORTS[cle]?.payload);

function jouer(cle: string, numbers: Record<string, number> = {}): ResolvedEffect[] {
  const c = charge(cle);
  const r = runEffectList({
    effects: c.effects,
    durableEffects: c.durable_effects,
    actorId: "lanceur",
    targetIds: ["lanceur"],
    ctx: { actors: { lanceur: { conditions: [], features: [], numbers } } },
    originId: `spell:${cle}`,
    currentTurn: null,
    round: null,
    rng: { nextInt: () => 0 },
  });
  if (!r.ok) throw new Error(`${cle} : ${r.reason}`);
  return r.effects;
}

describe("V4-116 — les charges du SRD", () => {
  it("chaque sort saisi est du genre « le monde répond »", () => {
    for (const k of ["knock", "arcane-lock", "mending", "minor-illusion", "silent-image", "major-image", "teleport", "plane-shift", "word-of-recall", "teleportation-circle", "transport-via-plants", "hallucinatory-terrain"]) {
      expect(spellSummary(charge(k)).genre, k).toBe("world");
    }
  });

  it("Déblocage ouvre une porte verrouillée de la scène", () => {
    const [e] = jouer("knock");
    if (e?.action !== "object_effect") throw new Error("object_effect attendu");
    const porte = objetDeLaScene(undefined, { locationId: "geole", piece: null, nom: "porte" }, true);
    expect(ouvertureSansMagie(porte, "pj", 0)).toBe("fermee");
    const r = appliquerSurObjet(porte, e, { lanceurId: "pj", maintenant: 0 });
    expect(r.issue).toBe("deverrouille");
    expect(ouvertureSansMagie(r.objet, "pj", 0)).toBe("libre");
  });

  it("Image silencieuse : le DD des sorts du lanceur ; elle trompe un PNJ jusqu'à son test réussi", () => {
    const [e] = jouer("silent-image", { spell_save_dc: 14 });
    if (e?.action !== "create_illusion") throw new Error("create_illusion attendu");
    expect(e).toMatchObject({ sense: "image", size_m: 4.5, dc: 14, see_through: true });
    const image: Illusion = { id: "i", lanceurId: "pj", sortCle: "silent-image", sortNom: "Image silencieuse", apparence: "un éboulis", sens: e.sense === "image_or_sound" ? "image" : e.sense, tailleM: e.size_m, dd: e.dc, locationId: "l", piece: null, jusquA: 10, concentration: true, transparenteUneFoisPercee: e.see_through === true, percee: [], examinee: [] };
    expect(ceQuePercoit(image, "garde").illusion).toBe(false);
    expect(ceQuePercoit(examinerIllusion(image, "garde", 13).illusion, "garde").illusion).toBe(false);
    expect(ceQuePercoit(examinerIllusion(image, "garde", 14).illusion, "garde")).toMatchObject({ illusion: true, voitAuTravers: true });
  });

  it("Téléportation : neuf voyageurs, la table de familiarité ; le risque d'erreur se tire", () => {
    const [e] = jouer("teleport");
    expect(e).toEqual({ action: "travel_far", who: "lanceur", to: "known_place", travelers: 9, familiarity: true });
    // d100 = 1 sur un lieu jamais vu : incident (3d10 = 3), puis d100 = 1 encore… jusqu'à la fin bornée.
    const r = resoudreTeleportation("viewed_once", { nextInt: () => 0 });
    expect(r.etapes[0]).toEqual({ d100: 1, issue: "mishap", degats: 3 });
    expect(r.issue).toBe("on_target");
  });

  it("Sac sans fond : 500 lb sans poids, le sac pèse les siennes", () => {
    const mods = (OBJETS["bag-of-holding"]?.modifiers?.modifiers ?? []).map((m) => zModifier.parse(m));
    const contenance = contenanceDesModificateurs(mods);
    expect(contenance).toBe(500);
    const items = [
      { id: "sac", qty: 1, ref: { kind: "rule" as const, key: "bag-of-holding" } },
      { id: "or", qty: 1, label: "Coffret d'or", weight: { value: 70, unit: "lb" } },
    ];
    expect(poidsPorteAvecContenants(items, { "bag-of-holding": 15 }, [{ id: "sac", contains: ["or"] }], { sac: contenance! }).total).toBe(15);
  });
});
