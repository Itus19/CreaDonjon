import { describe, expect, it } from "vitest";
import { nomDeLAssemblage } from "@/src/i18n/creatureAssembleeFr";
import { SeededRng } from "../dice/rng";
import { actionDeFiche } from "../rules/actionDeCreature";
import { npcSaveActionFromAction } from "../rules/actionsDeSauvegarde";
import { niveauxDeLAge, pieceDAge, vieDeCreature } from "../rules/ageDeCreature";
import { assembler, type CreatureEnBlocs, type FicheDAssemblage } from "../rules/assemblerCreature";
import { attaquesDeLaFiche } from "../rules/multiattaque";
import type { StatBlockBlockData } from "../schemas/rule-blocks";
import type { CreatureTiree } from "../voyage/rencontre";
import { assemblerLaRencontre, basesPossibles, lieuxDe, partAssemblee, poidsIci, type TerreDeNaissance } from "./naissance";

/** V5-46 — les fiches d'essai ne sont pas celles du ruleset. */
const bloc = (b: Partial<StatBlockBlockData>): StatBlockBlockData => ({
  size: "Medium", creature_type: "Beast", armor_class: 12, hit_points: 11, hit_dice: "2d8 + 2", speed: { walk: { value: 12, unit: "m" } },
  abilities: { str: 14, dex: 15, con: 12, int: 3, wis: 12, cha: 6 }, challenge_rating: 0.25, proficiency_bonus: 2, xp: 50, ...b,
});
const loup: CreatureEnBlocs = { bloc: bloc({}), actions: { actions: [{ name: "Morsure", description: "Corps à corps : +4, allonge 1,50 m. Touché : 5 (1d6 + 2) dégâts perforants." }] } };
const dragon: CreatureEnBlocs = {
  bloc: bloc({ creature_type: "Dragon", hit_points: 256, hit_dice: "19d12 + 133", challenge_rating: 17, proficiency_bonus: 6, xp: 18000 }),
  actions: { actions: [
    { name: "Déchirure", description: "Corps à corps : +14, allonge 3 m. Touché : 13 (1d10 + 8) dégâts tranchants." },
    { name: "Souffle de feu (Recharge 5–6)", description: "Dexterity Saving Throw: DC 21, each creature in a 60-foot Cone. Failure: 59 (17d6) Fire damage. Success: Half damage." },
  ] },
};
const piece = (p: Partial<FicheDAssemblage> & Pick<FicheDAssemblage, "key">): FicheDAssemblage => ({ kind: "elite", name: p.key, epithet: { m: p.key, f: p.key }, weight: 5, challenge_steps: 1, ...p });
const sacre = piece({ key: "sacre", kind: "template", born: { often: ["sacred", "light"], never: ["cursed", "death"] } });
const corrompu = piece({ key: "corrompu", kind: "template", born: { only: ["cursed", "death"] } });
const balafre = piece({ key: "balafre", kind: "template" });
const givre = piece({ key: "givre", born: { only: ["cold", "frozen"], never: ["hot"] } });
const veloce = piece({ key: "veloce", challenge_steps: 0 });
const fiches = [sacre, corrompu, balafre, givre, veloce];
const C = (key: string, xp: number, nom: string, label = nom): CreatureTiree => ({ key, xp, nom, label });
const nommer = (nom: string, p: readonly FicheDAssemblage[]) => nomDeLAssemblage(nom, p.map((x) => x.epithet));
const naitre = (terre: TerreDeNaissance, graine: number, plus: Partial<Parameters<typeof assemblerLaRencontre>[0]> = {}) =>
  assemblerLaRencontre({ tirage: [C("wolf", 50, "Loup", "Loup 1"), C("wolf", 50, "Loup", "Loup 2"), C("wolf", 50, "Loup", "Loup 3")], bases: [{ creature: C("wolf", 50, "Loup"), blocs: loup }], fiches, terre, rng: new SeededRng(graine), nommer, ...plus });

describe("les années d'une créature (§9)", () => {
  const souffleDe = (c: CreatureEnBlocs) => npcSaveActionFromAction(actionDeFiche(c.actions!.actions[1]!))!;
  it("un dragon de 800 ans souffle plus fort que le bloc de base", () => {
    const vieux = assembler(dragon, [pieceDAge("age-800", "adult-red-dragon", dragon)!]);
    const [avant, apres] = [souffleDe(dragon), souffleDe(vieux)];
    expect(apres.dc).toBeGreaterThan(avant.dc);
    expect(apres.failDamage!.count).toBeGreaterThan(avant.failDamage!.count);
    expect(apres.halfOnSuccess).toBe(true);
    // Le texte dit les mêmes nombres que le moteur.
    expect(vieux.actions!.actions[1]!.description).toContain(`DC ${apres.dc}`);
    expect(vieux.actions!.actions[1]!.description).toContain(`(${apres.failDamage!.count}d6)`);
    expect(attaquesDeLaFiche(vieux.actions!.actions.map(actionDeFiche)).attaques[0]!.attackBonus).toBeGreaterThan(14);
    expect(vieux.bloc.hit_points).toBeGreaterThan(256);
    expect(vieux.traits!.traits[0]!.description).toContain("800 ans");
  });
  it("l'âge du bloc ne change rien, plus d'années donnent plus, et le corps d'une bête s'arrête d'apprendre", () => {
    expect(pieceDAge("age-300", "adult-red-dragon", dragon)).toBeNull();
    const v = vieDeCreature("adult-red-dragon", "Dragon")!;
    expect(niveauxDeLAge(2000, v)).toBeGreaterThan(niveauxDeLAge(800, v));
    const bete = vieDeCreature("wolf", "Beast")!;
    expect(niveauxDeLAge(400, bete)).toBe(niveauxDeLAge(18, bete));
    expect(vieDeCreature("bandit", "Humanoid")).toBeNull();
    expect(vieDeCreature("swarm-of-bats", "Swarm of Tiny Beasts")).toBeNull();
    expect(vieDeCreature("ghoul", "Mort-vivant")).toEqual(vieDeCreature("ghoul", "Undead"));
  });
});

describe("ce qui naît où", () => {
  it("une terre maudite ne fait jamais naître un gabarit sacré ; une terre sacrée, si", () => {
    const vus = (terre: TerreDeNaissance) => new Set(Array.from({ length: 300 }, (_, g) => naitre(terre, g)?.pieces.map((p) => p.key) ?? []).flat());
    const maudite = vus({ sacree: false });
    expect(maudite.has("sacre")).toBe(false);
    expect(maudite.has("corrompu")).toBe(true);
    // Un lieu maudit peut n'être su que par la menace qui y rôde.
    expect(vus({ menace: "cursed_place" }).has("sacre")).toBe(false);
    const sainte = vus({ sacree: true });
    expect(sainte.has("sacre")).toBe(true);
    expect(sainte.has("corrompu")).toBe(false);
  });
  it("le froid naît où il fait froid, ou là où la magie en a laissé, jamais au désert", () => {
    expect(poidsIci(givre, lieuxDe({ biome: "tundra" }))).toBeGreaterThan(givre.weight);
    expect(poidsIci(givre, lieuxDe({ empreinte: { niveau: "marked", teinte: "cold" } }))).toBeGreaterThan(0);
    expect(poidsIci(givre, lieuxDe({ empreinte: { niveau: "faint", teinte: "cold" } }))).toBe(0);
    expect(poidsIci(givre, lieuxDe({ biome: "hot_desert", empreinte: { niveau: "strong", teinte: "cold" } }))).toBe(0);
    expect(poidsIci(balafre, lieuxDe({}))).toBe(balafre.weight);
  });
  it("la magie d'une terre rend les assemblées plus communes", () => {
    const part = (niveau: "none" | "marked" | "strong") => partAssemblee({ empreinte: { niveau, teinte: "fire" } });
    expect(part("none")).toBeLessThan(part("marked"));
    expect(part("marked")).toBeLessThan(part("strong"));
  });
  it("la rencontre ne coûte jamais plus de PX qu'avant, et la même graine la refait", () => {
    for (let g = 0; g < 200; g++) {
      const n = naitre({ sacree: false }, g);
      if (!n) continue;
      expect(n.tirage.reduce((s, c) => s + c.xp, 0)).toBeLessThanOrEqual(150);
      expect(n.tirage[0]!.espece).toBe("wolf");
      expect(n.tirage[0]!.key).toBe(`wolf--${n.pieces.map((p) => p.key).join("--")}`);
      expect(naitre({ sacree: false }, g)).toEqual(n);
    }
    const unCran = naitre({}, 0, { fiches: [balafre] })!;
    expect(unCran.tirage.map((c) => c.label)).toEqual(["Loup balafre", "Loup"]);
  });
  it("seule et trop forte, elle laisse sa place à une plus faible de la même liste", () => {
    const seule = { tirage: [C("wolf", 50, "Loup")], fiches: [balafre] };
    expect(naitre({}, 0, seule)).toBeNull();
    const rat: CreatureEnBlocs = { ...loup, bloc: bloc({ challenge_rating: 0.125, xp: 25 }) };
    expect(naitre({}, 0, { ...seule, bases: [{ creature: C("wolf", 50, "Loup"), blocs: loup }, { creature: C("giant-rat", 25, "Rat géant"), blocs: rat }] })!.tirage[0]).toMatchObject({ key: "giant-rat--balafre", xp: 50, espece: "giant-rat" });
    const bases = basesPossibles([C("wolf", 50, "Loup")], [C("bear", 450, "Ours"), C("giant-rat", 25, "Rat géant"), { ...C("rat", 10, "Rat"), alteree: "luit" }], new SeededRng(1));
    expect(bases.map((b) => b.key)).toEqual(["wolf", "giant-rat"]);
    expect(basesPossibles([{ ...C("wolf", 50, "Loup"), alteree: "luit" }], [], new SeededRng(1))).toEqual([]);
  });
  it("la puissance d'un donjon garde son nom et porte son âge ; hors de la mesure de qui entre, elle dépasse le budget", () => {
    const p = { tirage: [C("adult-red-dragon", 18000, "Dragon rouge adulte", "Vorath")], bases: [{ creature: C("adult-red-dragon", 18000, "Dragon rouge adulte"), blocs: dragon }], agee: true as const };
    expect(naitre({ depuis: 500 }, 3, p)).toBeNull();
    const elle = naitre({ depuis: 500 }, 3, { ...p, sansBorne: true })!;
    expect(elle.tirage).toMatchObject([{ key: "adult-red-dragon--age-800", label: "Vorath" }]);
    expect(elle.tirage[0]!.xp).toBeGreaterThan(18000);
  });
});
