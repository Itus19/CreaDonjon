import { describe, expect, it } from "vitest";
import { avecHumeurs, parlerConnu, remarquesSurPnj, texteDeParole } from "./observations";
import type { SceneState } from "./scene";

describe("observations — V3.2-64", () => {
  it("la façon de parler est connue du wiki dès qu'il en a un registre ou un tic", () => {
    expect(parlerConnu({ register: "sec", tics: [] })).toBe(true);
    expect(parlerConnu({ register: " ", tics: ["hein ?"] })).toBe(true);
    expect(parlerConnu({ register: "", tics: [] })).toBe(false);
    expect(parlerConnu(null)).toBe(false);
  });

  it("le texte de la parole : registre puis tics", () => {
    expect(texteDeParole({ register: "sec", tics: ["hein ?", "mon gars"] })).toBe("sec ; tics : « hein ? », « mon gars »");
    expect(texteDeParole({ register: "", tics: [] })).toBeNull();
  });

  it("ce que le personnage a remarqué d'un PNJ, comme fait établi", () => {
    expect(remarquesSurPnj({ objets: ["Chope d'étain", "Dague"], parle: "sec", humeur: "méfiant" })).toBe(
      "humeur : méfiant ; porte en vue : Chope d'étain, Dague ; parle : sec"
    );
    expect(remarquesSurPnj({ objets: [], parle: null, humeur: null })).toBeNull();
  });
});

describe("avecHumeurs — V3.2-64", () => {
  const scene = {
    present: [{ entityId: "mabelle", zone: "near", disposition: "affable" }, { entityId: "pj", zone: "engaged" }],
    sketches: [{ id: "esq-1", name: "Un docker", trait: "trapu", zone: "far", timesSpoken: 0, locationId: "l" }],
  } as unknown as SceneState;

  it("pose l'humeur vue sur un présent et sur une esquisse", () => {
    const apres = avecHumeurs(scene, [{ id: "mabelle", humeur: "méfiante" }, { id: "esq-1", humeur: "las" }]);
    expect(apres.present[0]!.disposition).toBe("méfiante");
    expect(apres.sketches[0]!.disposition).toBe("las");
    expect(apres.present[1]).toBe(scene.present[1]);
  });

  it("rien de neuf : la même scène, rien à écrire", () => {
    expect(avecHumeurs(scene, [{ id: "mabelle", humeur: "affable" }, { id: "absent", humeur: "gai" }])).toBe(scene);
  });
});

describe("la voix (V4-309)", () => {
  it("se dit avec la façon de parler, et suffit à en avoir une", () => {
    expect(texteDeParole({ register: "sec", tics: ["hein ?"], voice: "stutter" })).toBe("sec, en bégayant ; tics : « hein ? »");
    expect(texteDeParole({ register: "", tics: [], voice: "nasal" })).toBe("du nez");
    expect(texteDeParole({ register: "", tics: [], voice: null })).toBeNull();
  });
});
