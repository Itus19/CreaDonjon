import { describe, expect, it } from "vitest";
import { npcTemperamentText, playerStateText } from "./sceneCharacters";

const etat = { hpCurrent: 12, hpMax: 12, hpTemp: 0, conditions: [] as string[], exhaustion: 0, deathSaves: { success: 0, fail: 0 } };

describe("V3.2-100 — l'état du personnage joué, en une ligne", () => {
  it("indemne : les PV et le mot qui les résume, rien d'autre", () => {
    expect(playerStateText(etat)).toBe("PV 12/12, en pleine forme");
  });

  it("le mot suit la part de PV qui reste", () => {
    expect(playerStateText({ ...etat, hpCurrent: 9 })).toContain("quelques blessures légères");
    expect(playerStateText({ ...etat, hpCurrent: 5 })).toContain("blessures sérieuses");
    expect(playerStateText({ ...etat, hpCurrent: 2 })).toContain("au bord de l'effondrement");
  });

  it("à 0 PV : hors de combat, avec les jets contre la mort", () => {
    const ligne = playerStateText({ ...etat, hpCurrent: 0, deathSaves: { success: 1, fail: 2 } });
    expect(ligne).toContain("PV 0/12, hors de combat");
    expect(ligne).toContain("jets contre la mort : 1 réussite, 2 échecs");
  });

  it("les états en français, les PV temporaires et l'épuisement", () => {
    const ligne = playerStateText({ ...etat, hpTemp: 3, conditions: ["Poisoned", "Prone"], exhaustion: 2 });
    expect(ligne).toBe("PV 12/12, en pleine forme ; 3 PV temporaires ; états : Empoisonné, À terre ; épuisement 2");
  });

  it("un état inconnu de la table reste tel qu'écrit", () => {
    expect(playerStateText({ ...etat, conditions: ["Béni"] })).toContain("états : Béni");
  });

  it("sans PV max connu, les PV seuls, sans mot inventé", () => {
    expect(playerStateText({ ...etat, hpMax: null, hpCurrent: 7 })).toBe("PV 7");
  });
});

describe("V3.2-100 — le tempérament d'un PNJ, en quelques mots", () => {
  const data = {
    poles: [
      { key: "curiosity_caution" as const, value: 5 },
      { key: "empathy_hardness" as const, value: -50 },
      { key: "impulse_prudence" as const, value: 80 },
      { key: "altruism_selfishness" as const, value: 20 },
    ],
    speech: { register: "sec, phrases courtes", tics: ["« Bon. »", "se gratte la barbe", "soupire"] },
  };

  it("les deux pôles les plus marqués, puis la façon de parler et deux tics au plus", () => {
    expect(npcTemperamentText(data)).toBe("tempérament : Impulsivité extrême, Dureté forte ; parle : sec, phrases courtes ; tics : « Bon. », se gratte la barbe");
  });

  it("un pôle neutre n'est jamais cité", () => {
    expect(npcTemperamentText({ poles: [{ key: "curiosity_caution", value: 5 }], speech: { register: "", tics: [] } })).toBeNull();
  });

  it("rien de marqué ni de façon de parler : null, pour ne rien écrire", () => {
    expect(npcTemperamentText({ poles: [], speech: { register: "", tics: [] } })).toBeNull();
  });

  it("la façon de parler seule suffit", () => {
    expect(npcTemperamentText({ poles: [], speech: { register: "chantant", tics: [] } })).toBe("parle : chantant");
  });
});
