import { describe, expect, it } from "vitest";
import { clignoteALaFinDuTour, horsDAtteinteEthere, MARQUE_ETHERE, ONCE_RETOUR_ETHERE, offrirLeRetour, phraseDuClignotement, placeDuRetour, retourLibre } from "./clignotement";
import { conditionLabel } from "./weaponMastery";
import { effectFromRow, effectToRow, instantiateDurableEffect } from "./durableEffects";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";

const de = (v: number) => ({ nextInt: () => v - 1 });
const def: DurableEffect = { id: "blink", label: { fr: "Clignotement" }, conditions: [], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: false, ends_on: [], token: null, blink: true };

describe("Clignotement : le d6 de fin de tour (V4-195)", () => {
  const pose = instantiateDurableEffect(def, { activationId: "spell:blink", bearer: "pj", source: "pj", locale: "fr", round: 1, currentTurn: "pj" });

  it("l'effet posé clignote, et sa ligne en base le garde", () => {
    expect(pose.clignote).toBe(true);
    const l = effectToRow(pose, "blink");
    expect(effectFromRow({ id: "e1", label: l.label, source_key: "blink", modifiers: l.modifiers, duration: l.duration, payload: l.payload }, "pj")?.clignote).toBe(true);
  });

  it("4 à 6 : sur le Plan Éthéré ; 1 à 3 : il reste", () => {
    expect(clignoteALaFinDuTour([pose], "pj", de(4))?.ethere).toBe(true);
    expect(clignoteALaFinDuTour([pose], "pj", de(6))?.ethere).toBe(true);
    expect(clignoteALaFinDuTour([pose], "pj", de(3))?.ethere).toBe(false);
    expect(clignoteALaFinDuTour([pose], "autre", de(6))).toBeNull();
  });

  it("la phrase dit le dé et le passage", () => {
    expect(phraseDuClignotement({ effet: pose, de: 5, ethere: true }, "Ysolde")).toContain("Plan Éthéré");
    expect(phraseDuClignotement({ effet: pose, de: 2, ethere: false }, "Ysolde")).toContain("reste sur ce plan");
  });

  it("à la table, la marque met la ligne hors d'atteinte des autres, pas d'elle-même", () => {
    const cible = { id: "l1", conditions: [MARQUE_ETHERE] };
    expect(horsDAtteinteEthere(cible, "l2")).toBe(true);
    expect(horsDAtteinteEthere(cible, "l1")).toBe(false);
    expect(horsDAtteinteEthere({ id: "l1", conditions: [] }, "l2")).toBe(false);
    expect(conditionLabel(MARQUE_ETHERE)).toBe("Sur le Plan Éthéré");
  });
});

describe("V4-195 — Clignotement : le retour du Plan Éthéré", () => {
  it("sa place est libre : il y revient (rien ne bouge)", () => {
    expect(placeDuRetour({ x: 3, y: 3 }, [{ x: 6, y: 3 }])).toBeNull();
  });

  it("sa place est prise : l'espace libre le plus proche, à 1,5 m", () => {
    const p = placeDuRetour({ x: 3, y: 3 }, [{ x: 3, y: 3 }]);
    expect(p).not.toBeNull();
    expect(Math.hypot(p!.x - 3, p!.y - 3)).toBeCloseTo(1.5);
  });

  it("tout est pris à 3 m : l'espace libre le plus proche, plus loin", () => {
    const pris = [];
    for (let dx = -3; dx <= 3; dx += 1.5) for (let dy = -3; dy <= 3; dy += 1.5) pris.push({ x: 3 + dx, y: 3 + dy });
    const p = placeDuRetour({ x: 3, y: 3 }, pris)!;
    expect(Math.max(Math.abs(p.x - 3), Math.abs(p.y - 3))).toBeCloseTo(4.5);
  });
});

describe("V4-195 — Clignotement : réapparaître à 3 m au choix, à la table", () => {
  const once = offrirLeRetour({}, "r2t1");
  it("le retour s'offre pour ce tour, d'un seul pas", () => {
    expect(once[ONCE_RETOUR_ETHERE]).toBe("r2t1");
  });
  it("le premier pas de 3 m au plus, avant tout mouvement, est la réapparition : il ne se compte pas", () => {
    expect(retourLibre(once, "r2t1", 0, 3)).toBe(true);
    expect(retourLibre(once, "r2t1", 0, 2.1)).toBe(true);
  });
  it("plus loin, après un pas, à un autre tour ou sans retour : un pas ordinaire", () => {
    expect(retourLibre(once, "r2t1", 0, 3.5)).toBe(false);
    expect(retourLibre(once, "r2t1", 1.5, 1.5)).toBe(false);
    expect(retourLibre(once, "r3t1", 0, 1.5)).toBe(false);
    expect(retourLibre({}, "r2t1", 0, 1.5)).toBe(false);
  });
});
