import { describe, expect, it } from "vitest";
import { jetonsSurUnPiege, passagesSurLesPieges, positionsDesLignes } from "./piegesDuPlan";
import type { PiegeDuPlan } from "./piegesApi";

const fosse: PiegeDuPlan = { id: "fosse-1", locationId: "lieu", lieu: "Crypte", nom: "Fosse cachée", etat: "arme", cases: [{ c: 2, r: 0 }], repere: false };
const ligne = (x: number | null, entity_id: string | null = "brann") => ({ id: "l1", entity_id, pos_x: x, pos_y: x === null ? null : 0.75 });

describe("V4-96 — un jeton entre sur un piège du plan (écran du MJ)", () => {
  it("le glissé qui traverse la fosse armée la signale au serveur", () => {
    const avant = positionsDesLignes([ligne(0.75)]);
    expect(passagesSurLesPieges(avant, [ligne(6.75)], [fosse])).toEqual([{ participantId: "l1", trapId: "fosse-1", locationId: "lieu" }]);
  });

  it("rien au premier affichage, ni sans bouger, ni sur un piège neutralisé ; une créature du MJ sans fiche entre aussi", () => {
    expect(passagesSurLesPieges(new Map(), [ligne(3.75)], [fosse])).toEqual([]);
    expect(passagesSurLesPieges(positionsDesLignes([ligne(3.75)]), [ligne(3.75)], [fosse])).toEqual([]);
    expect(passagesSurLesPieges(positionsDesLignes([ligne(0.75)]), [ligne(6.75)], [{ ...fosse, etat: "neutralise" }])).toEqual([]);
    expect(passagesSurLesPieges(positionsDesLignes([ligne(0.75, null)]), [ligne(6.75, null)], [fosse])).toHaveLength(1);
  });

  it("un jeton posé d'un coup sur la case y entre", () => {
    expect(passagesSurLesPieges(positionsDesLignes([ligne(null)]), [ligne(3.75)], [fosse])).toHaveLength(1);
  });

  it("à l'ouverture, un jeton déjà sur la fosse armée est proposé au MJ", () => {
    const l = { ...ligne(3.75), label: "Brann" };
    expect(jetonsSurUnPiege([l, { ...ligne(0.75), id: "l2", label: "Gobelin" }], [fosse])).toEqual([{ participantId: "l1", trapId: "fosse-1", locationId: "lieu", qui: "Brann", nom: "Fosse cachée" }]);
    expect(jetonsSurUnPiege([l], [{ ...fosse, etat: "inerte" }])).toEqual([]);
  });
});
