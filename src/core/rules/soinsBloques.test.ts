import { describe, expect, it } from "vitest";
import { rollDeathSave } from "./deathSaves";
import { regenerationDesTraits, regenererAuDebutDuTour } from "./legendaires";
import { bloqueLesSoinsALaTouche, marqueDeSoinsBloques, marquesDeSoinsEteintes, sansSoinsBloques } from "./soinsBloques";
import { emptyScene } from "./scene";
import { applyEffects } from "./turn";

const marque = marqueDeSoinsBloques("slaad");
const acteur = (conditions: string[]) => ({ hp: { current: 5, max: 20, temp: 0 }, conditions, resources: {}, budget: { action: 1, bonus: 1, reaction: 1, movement: 9, free: 1 } });
const soigner = (conditions: string[]) => applyEffects({ scene: emptyScene("salle"), actors: { pj: acteur(conditions) } }, [{ action: "heal", who: "pj", amount: 8 }]);

describe("V4-247, V4-248 — les soins bloqués", () => {
  it("lit la touche qui bloque les soins, en français comme en anglais", () => {
    expect(bloqueLesSoinsALaTouche("Touché : 1d10 + 3 dégâts perforants, et la cible ne peut pas regagner de points de vie avant le début du prochain tour de l'esprit.")).toBe(true);
    expect(bloqueLesSoinsALaTouche("the target can't regain Hit Points until the start of the spirit's next turn")).toBe(true);
    expect(bloqueLesSoinsALaTouche("Touché : 1d10 dégâts perforants.")).toBe(false);
  });

  it("marqué, le soin ne prend pas et le dit ; sans la marque, il prend", () => {
    const bloque = soigner([marque]);
    expect(bloque.state.actors.pj!.hp.current).toBe(5);
    expect(bloque.changes).toEqual([{ kind: "heal_blocked", who: "pj" }]);
    expect(soigner([]).state.actors.pj!.hp.current).toBe(13);
  });

  it("les dégâts et les PV temporaires passent quand même", () => {
    const r = applyEffects({ scene: emptyScene("salle"), actors: { pj: acteur([marque]) } }, [{ action: "deal_damage", who: "pj", amount: 2 }, { action: "temp_hp", who: "pj", amount: 4 }]);
    expect(r.state.actors.pj!.hp).toEqual({ current: 3, max: 20, temp: 4 });
  });

  it("la marque tombe au tour de sa source, ou quand sa source n'est plus en jeu", () => {
    const autre = marqueDeSoinsBloques("autre");
    const etats = [marque, autre, "prone"];
    expect(marquesDeSoinsEteintes(etats, { entrant: "slaad", enJeu: () => true })).toEqual([marque]);
    expect(marquesDeSoinsEteintes(etats, { entrant: "pj", enJeu: (id) => id !== "autre" })).toEqual([autre]);
    expect(marquesDeSoinsEteintes(etats, { entrant: "pj", enJeu: () => true })).toEqual([]);
    expect(sansSoinsBloques(etats)).toEqual(["prone"]);
  });

  it("un 20 contre la mort ne rend pas de PV : il reste une réussite", () => {
    const mourant = (conditions: string[]) => ({ hp: { current: 0, max: 20, temp: 0 }, conditions, deathSaves: { success: 0, fail: 1 } });
    expect(rollDeathSave(mourant(["unconscious", marque]), 20)).toMatchObject({ hp: { current: 0 }, deathSaves: { success: 1, fail: 1 } });
    expect(rollDeathSave(mourant(["unconscious"]), 20).hp.current).toBe(1);
  });

  it("la Régénération n'agit pas ; le troll à 0 PV en meurt", () => {
    const r = regenerationDesTraits([{ name: "Regeneration", text: "The troll regains 15 Hit Points at the start of each of its turns. If the troll takes Acid or Fire damage, this trait doesn't function on the troll's next turn. The troll dies only if it starts its turn with 0 Hit Points and doesn't regenerate." }])!;
    expect(regenererAuDebutDuTour(r, { qui: "Le troll", pv: 40, pvMax: 84, subis: [], soinsBloques: true })).toMatchObject({ soin: 0, meurt: false });
    expect(regenererAuDebutDuTour(r, { qui: "Le troll", pv: 0, pvMax: 84, subis: [], soinsBloques: true })).toMatchObject({ soin: 0, meurt: true });
  });
});
