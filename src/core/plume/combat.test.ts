import { describe, expect, it } from "vitest";
import { TOURNURES_DU_COMBAT } from "@/src/i18n/plume";
import { ARMES_DU_COMBAT, CREATURES_DU_COMBAT } from "@/src/i18n/plume/lexiqueDuCombatFr";
import { LEXIQUE } from "@/src/i18n/plume/lexiqueFr";
import { jouerLesCombats } from "./combatDEssai";
import { direLeCombat, nomDeLArme, type CombatADire } from "./combat";
import { fait, ref, type FaitADire, type FaitNarrable, type Ref } from "./fait";
import { SYMBOLES_DU_COMBAT } from "./symboles";
import { verifierLesTournures } from "./verifier";

const AUBE = ref("participant:pj", "Aube", { genre: "f", estLePersonnage: true });
const BRAN = ref("participant:b", "Bran");
const LOUP = ref("participant:l", "Loup");
const LOUP2 = ref("participant:l2", "Loup 2");

const faits = (...fs: FaitADire[]): FaitNarrable[] => {
  const types: FaitNarrable[] = [];
  for (const f of fs) fait(types, f);
  return types;
};
const coup = (acteur: Ref, cible: Ref, total: number, ca: number, plus: Partial<FaitADire> = {}): FaitADire => ({
  sorte: "coup", acteur, cible, moyen: { cle: "slashing", nom: "Hache" }, issue: total >= ca ? "reussite" : "echec", texte: "…", ...plus,
  mesures: { total, dd: ca, ...plus.mesures },
});
const dire = (fs: FaitNarrable[], plus: Partial<CombatADire> = {}) => direLeCombat({ graine: 7, tour: "t1", personne: "tu", crue: false, faits: fs, ...plus });
/** Tous les textes qu'une situation peut rendre, à graine variable. */
const tous = (fs: FaitNarrable[], plus: Partial<CombatADire> = {}) => new Set(Array.from({ length: 200 }, (_, i) => dire(fs, { ...plus, tour: `t${i}` })?.texte ?? "-"));

describe("Les tournures du combat", () => {
  it("passent le vérificateur", () => {
    expect(verifierLesTournures(TOURNURES_DU_COMBAT, SYMBOLES_DU_COMBAT)).toEqual([]);
  });
  it("ne chiffrent rien et ne nomment aucune partie du corps : rien dans la table ne la donne", () => {
    const CORPS = /(?<!\p{L})(?:bras|jambes?|cuisses?|épaules?|gorge|cou|tête|visage|yeux|œil|ventre|flancs?|côtes?|dos|poitrine|mains?|genoux?|pieds?|talons?|peau|os|cœur)(?!\p{L})/iu;
    for (const t of TOURNURES_DU_COMBAT.flatMap((l) => l.textes)) {
      expect(t).not.toMatch(CORPS);
      expect(t).not.toMatch(/\d/);
    }
  });
  it("le lexique reste sous les cinq cents mots (ADR 0198)", () => {
    const n = [LEXIQUE.noms, LEXIQUE.adjectifs, LEXIQUE.verbes, ARMES_DU_COMBAT, CREATURES_DU_COMBAT].reduce((s, x) => s + Object.keys(x).length, 0);
    expect(n).toBeLessThan(500);
  });
});

describe("Le tour de combat raconté", () => {
  it("un coup manqué de un et un coup manqué de dix ne se lisent jamais de la même façon", () => {
    const peu = tous(faits(coup(BRAN, AUBE, 14, 15)));
    const loin = tous(faits(coup(BRAN, AUBE, 5, 15)));
    const communes = [...peu].filter((t) => loin.has(t));
    // Seules les trois tournures sans marge peuvent servir aux deux.
    expect(communes.length).toBeLessThanOrEqual(3);
    expect(peu.size).toBeGreaterThanOrEqual(6);
    expect(loin.size).toBeGreaterThanOrEqual(6);
  });

  it("dit la gravité d'après la part des points de vie", () => {
    const leger = tous(faits(coup(BRAN, AUBE, 17, 15, { mesures: { total: 17, dd: 15, degats: 1, part_pv: 0.03 } })));
    const terrible = tous(faits(coup(BRAN, AUBE, 17, 15, { mesures: { total: 17, dd: 15, degats: 25, part_pv: 0.8 } })));
    expect([...leger].join(" ")).not.toMatch(/terrible|ravages/);
    expect([...terrible].join(" ")).not.toMatch(/éraflure|effleurer/);
  });

  it("nomme l'arme et la créature quand il sait les accorder, sinon s'en passe", () => {
    expect([...tous(faits(coup(AUBE, LOUP, 17, 12)))].join(" ")).toMatch(/[Ll]a hache/);
    const inconnue = [...tous(faits(coup(AUBE, LOUP, 17, 12, { moyen: { cle: "slashing", nom: "Zweihänder" } })))].join(" ");
    expect(inconnue).not.toMatch(/Zweihänder|\{/);
    expect(inconnue).toMatch(/le loup/);
    expect(nomDeLArme("Griffes")).toMatchObject({ texte: "griffe", genre: "f", nombre: "s" });
    // « Loup 2 » : un parmi d'autres.
    expect([...tous(faits(coup(AUBE, LOUP2, 17, 12)))].join(" ")).toMatch(/un loup/);
  });

  it("raconte la chute que le coup provoque, dans la même phrase, sans dire deux fois la gravité", () => {
    const t = dire(faits(coup(AUBE, LOUP, 17, 12), { sorte: "pv", cible: LOUP, mesures: { degats: 9, part_pv: 0.9 }, circonstances: ["a_zero"], texte: "Loup : 9 → 0" }))!;
    expect(t.phrases).toHaveLength(1);
    expect(t.texte).toMatch(/tombe|effondre|écroule|debout/);
  });

  it("la chute d'un compagnon et celle du personnage se disent toujours, même dans la mêlée", () => {
    const autres = Array.from({ length: 6 }, (_, i) => coup(ref(`p${i}`, `Gobelin ${i + 1}`), AUBE, 16, 15, { mesures: { total: 16, dd: 15, degats: 6, part_pv: 0.3 } }));
    const tombe = (cible: Ref, circonstances: FaitADire["circonstances"]): FaitADire => ({ sorte: "pv", cible, mesures: { degats: 8, part_pv: 0.8 }, circonstances, texte: "x" });
    const t = dire(faits(...autres, tombe(BRAN, ["a_zero", "allie"]), tombe(AUBE, ["a_zero"])))!;
    expect(t.tournures.some((x) => x.startsWith("allie-tombe"))).toBe(true);
    expect(t.tournures.some((x) => x.startsWith("pc-tombe"))).toBe(true);
  });

  it("le tour d'une troupe se résume : trois phrases, et les coups manqués se comptent", () => {
    const troupe = Array.from({ length: 6 }, (_, i) => coup(ref(`p${i}`, `Gobelin ${i + 1}`), i % 2 ? AUBE : BRAN, 8, 15));
    const t = dire(faits(coup(AUBE, LOUP, 20, 12), ...troupe))!;
    expect(t.phrases).toHaveLength(4);
    expect(t.texte).toMatch(/quatre/i);
    expect(t.tournures[0]).toMatch(/^pc-touche/);
  });

  it("une suite de coups manqués du même se dit d'un trait", () => {
    const t = dire(faits(coup(LOUP, AUBE, 8, 15), coup(LOUP, AUBE, 9, 15), coup(LOUP, AUBE, 3, 15)))!;
    expect(t.tournures[0]).toMatch(/^pc-serie-ratee/);
    expect(t.texte).toMatch(/trois/i);
  });

  it("l'armure et le bouclier n'arrêtent un coup que si le moteur le dit", () => {
    expect([...tous(faits(coup(LOUP, AUBE, 14, 15)))].join(" ")).not.toMatch(/bouclier|armure/);
    expect([...tous(faits(coup(LOUP, AUBE, 14, 15, { circonstances: ["bouclier"] })))].join(" ")).toMatch(/bouclier/);
  });

  it("le sang ne se montre qu'au réglage de violence crue, et sur une créature qui saigne", () => {
    const f = (saigne: boolean) => faits(coup(BRAN, AUBE, 20, 15, { circonstances: saigne ? ["saigne"] : [], mesures: { total: 20, dd: 15, degats: 20, part_pv: 0.6 } }));
    expect([...tous(f(true))].join(" ")).not.toMatch(/sang|saigne/);
    expect([...tous(f(false), { crue: true })].join(" ")).not.toMatch(/sang|saigne/);
    expect([...tous(f(true), { crue: true })].join(" ")).toMatch(/sang|saigne/);
  });

  it("se dit aux trois personnes, sans crochet ni accolade", () => {
    for (const personne of ["tu", "vous", "il"] as const) {
      const lus = [...tous(faits(coup(BRAN, AUBE, 14, 15), coup(AUBE, LOUP, 14, 12, { mesures: { total: 14, dd: 12, part_pv: 0.3 } })), { personne })].join(" ");
      expect(lus).not.toMatch(/[[\]{}|]|undefined/);
      if (personne !== "tu") expect(lus).not.toMatch(/(?<!\p{L})(?:tu|ta|ton)(?!\p{L})/iu);
      if (personne === "il") expect(lus).toMatch(/Aube/);
    }
  });

  it("une créature au pluriel ou un tour sans rien de lisible se tait", () => {
    expect(dire([])).toBeNull();
    expect(dire(faits(coup(ref("n", "Rats", { nombre: "p" }), AUBE, 17, 15)))).toBeNull();
    expect(dire(faits({ sorte: "pv", cible: AUBE, mesures: { degats: 3 }, texte: "x" }))).toBeNull();
  });

  it("dix rounds : aucune phrase ne se répète tant qu'une autre convient", () => {
    for (let graine = 1; graine <= 20; graine++) {
      const lues = jouerLesCombats(graine, 1).flatMap((t) => t.phrases.map((x) => x.texte));
      expect(lues.length).toBeGreaterThan(15);
      expect(lues.filter((x, i) => lues.indexOf(x) < i), `graine ${graine}`).toEqual([]);
    }
  });
});
