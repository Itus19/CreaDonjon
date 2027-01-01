import { describe, expect, it } from "vitest";
import type { CatalogueDeCompetences } from "./competences";
import { donsPortes, type DonDuJeu } from "./dons";
import { heuresPour, niveauDe } from "./pratique";
import { ageDeLaVie, facteurDeLAge, regler, vieDansLaPartie, vivreJusqua, type VieQuiPasse } from "./vieillir";

const catalogue: CatalogueDeCompetences = [
  { key: "t-vigueur", name: "Vigueur", family: "fond", core: "vigor", book_max: 3 },
  { key: "t-volonte", name: "Volonté", family: "fond", core: "will", book_max: 3 },
  { key: "t-lame", name: "Lames", family: "armes", weapons: ["longsword"], book_max: 3 },
  { key: "t-passe", name: "Passé", family: "savoirs" },
];
const DONS: DonDuJeu[] = [
  { key: "beau", name: "Beau", kind: "gift", cost: 1, aging: { advantage: true } },
  { key: "tot", name: "Tôt", kind: "flaw", cost: 2, aging: { early: true } },
  { key: "oubli", name: "Oubli", kind: "flaw", cost: 1, aging: { rust: true } },
  { key: "long", name: "Long", kind: "gift", cost: 2, lifespan: 1.25 },
];
const tous = (n: number) => ({ hours: Object.fromEntries(catalogue.map((c) => [c.key, heuresPour(n)])) });
const qui = (o: Partial<VieQuiPasse> = {}, ...dons: string[]): VieQuiPasse => ({ id: "x", graine: 1, vie: 80, catalogue, dons: donsPortes(DONS, dons.map((key) => ({ key }))), ...o });

describe("les âges de la vie", () => {
  it("sont des parts de la longévité", () => {
    expect([5, 20, 40, 60, 81].map((a) => ageDeLaVie(a, 80))).toEqual(["childhood", "prime", "mature", "old", "great"]);
    expect(ageDeLaVie(60, 750)).toBe("childhood");
    expect([10, 30, 5_000].map((a) => ageDeLaVie(a, 10_000, 20))).toEqual(["childhood", "prime", "prime"]);
  });
  it("changent ce qu'on apprend : l'enfance les langues et le corps, la vieillesse le corps", () => {
    expect(facteurDeLAge("childhood", { corps: false, langue: true })).toBe(1.5);
    expect(facteurDeLAge("childhood", { corps: false, langue: false })).toBe(1);
    expect(facteurDeLAge("old", { corps: true, langue: false })).toBe(0.5);
    expect(facteurDeLAge("old", { corps: false, langue: true })).toBe(1);
  });
});

describe("le jet de vieillesse", () => {
  it("un par an pour une humaine de 60 ans, aucun pour un elfe de 60 ans", () => {
    expect(vivreJusqua(tous(5), qui(), 60, 70).jets).toBe(10);
    expect(vivreJusqua(tous(5), qui({ vie: 750 }), 60, 70).jets).toBe(0);
  });
  it("un tous les cinq ans en maturité", () => {
    expect(vivreJusqua(tous(5), qui(), 36, 55).jets).toBe(4);
  });
  it("aucun sur mille ans pour une espèce sans âge", () => {
    const r = vivreJusqua(tous(5), qui({ vie: 10_000 }), 30, 1_030);
    expect([r.jets, r.mort, r.pratique]).toEqual([0, null, tous(5)]);
  });
  it("un échec ne touche jamais un savoir ni la Volonté, et ôte un niveau entier", () => {
    let pertes = 0;
    for (let i = 0; i < 60; i++) {
      const r = vivreJusqua(tous(4), qui({ id: `p${i}` }), 55, 79);
      pertes += r.pertes.length;
      expect(r.pratique.hours["t-passe"]).toBe(heuresPour(4));
      expect(r.pratique.hours["t-volonte"]).toBe(heuresPour(4));
      const perdus = ["t-vigueur", "t-lame"].reduce((s, k) => s + 4 - niveauDe(r.pratique.hours[k] ?? 0), 0);
      expect(perdus).toBe(r.pertes.length);
    }
    expect(pertes).toBeGreaterThan(100);
  });
  it("au grand âge le DD monte de deux par an, et la Vigueur épuisée est la mort", () => {
    const morts = Array.from({ length: 40 }, (_, i) => vivreJusqua(tous(6), qui({ id: `v${i}` }), 80, 160).mort);
    for (const m of morts) expect(m).toBeGreaterThan(80);
    expect(Math.max(...morts.map((m) => m ?? 999))).toBeLessThan(125);
  });
  it("les dons comptent : l'avantage perd moins, une tranche plus tôt perd plus, une longue vie attend", () => {
    const total = (...d: string[]) => Array.from({ length: 60 }, (_, i) => vivreJusqua(tous(5), qui({ id: `d${i}` }, ...d), 56, 76).pertes.length).reduce((a, b) => a + b, 0);
    expect(total("beau")).toBeLessThan(total());
    expect(vivreJusqua(tous(5), qui({}, "tot"), 36, 46).jets).toBe(10);
    expect(vivreJusqua(tous(5), qui({}, "long"), 56, 69).jets).toBe(2);
  });
  it("même personne, même année, même dé", () => {
    expect(vivreJusqua(tous(5), qui(), 60, 75)).toEqual(vivreJusqua(tous(5), qui(), 60, 75));
  });
});

describe("régler les années passées", () => {
  const temps = (jour: number, ageConnu: number | null = 60) => ({ jour, ageConnu, joursParAn: 365 });
  it("note l'âge la première fois, attend une année pleine, puis la compte une seule fois", () => {
    const debut = regler(tous(5), qui(), temps(1))!;
    expect(debut.pratique.aged).toEqual({ age: 60, day: 1 });
    expect(regler(debut.pratique, qui(), temps(300))).toBeNull();
    const an = regler(debut.pratique, qui(), temps(400))!;
    expect([an.jets, an.pratique.aged]).toEqual([1, { age: 61, day: 366 }]);
    expect(regler(an.pratique, qui(), temps(400))).toBeNull();
  });
  it("sans âge connu, rien ; pétrifié, le temps passe sans user ; une horloge ramenée en arrière ne rajeunit pas", () => {
    expect(regler(tous(5), qui(), temps(1, null))).toBeNull();
    const p = { ...tous(5), aged: { age: 60, day: 1 } };
    const fige = regler(p, qui(), { ...temps(1 + 3_650), suspendu: true })!;
    expect([fige.jets, fige.pratique.aged]).toEqual([0, { age: 60, day: 3_651 }]);
    expect(regler({ ...p, aged: { age: 60, day: 500 } }, qui(), temps(200))!.pratique.aged).toEqual({ age: 60, day: 200 });
  });
  it("une partie sans vieillesse : aucun jet sur mille ans, même avec un don qui raccourcit la vie ; l'âge se compte", () => {
    const p = { ...tous(5), aged: { age: 60, day: 0 } };
    const courte = { ...qui({ vie: vieDansLaPartie(80, false) }), dons: [{ don: { key: "t-breve", name: "Vie brève", kind: "flaw" as const, cost: -1, lifespan: 0.5 } }] };
    const r = regler(p, courte, temps(365_000))!;
    expect([r.jets, r.pertes, r.mort, r.pratique.aged?.age]).toEqual([0, [], null, 1060]);
    expect(vieDansLaPartie(80)).toBe(80);
  });
  it("Mémoire courte : ce qu'on n'a pas pratiqué de l'année perd un niveau", () => {
    const jeune = qui({}, "oubli");
    const an1 = regler({ ...tous(5), aged: { age: 20, day: 0 } }, jeune, temps(365, 20))!;
    expect(an1.pertes).toEqual([]);
    const pratiquee = { ...an1.pratique, hours: { ...an1.pratique.hours, "t-lame": heuresPour(5) + 1 } };
    const an2 = regler(pratiquee, jeune, temps(730, 20))!;
    expect(an2.pertes.map((x) => [x.key, x.level, x.rust])).toEqual([["t-vigueur", 4, true], ["t-volonte", 4, true], ["t-passe", 4, true]]);
  });
});
