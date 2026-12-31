import { describe, expect, it } from "vitest";
import { CRANS_DE_CANALISATION, plafondDeMagie, pratiquantsPourMille } from "../worldgen/canalisation";
import { PRATIQUANTS_POUR_MILLE } from "../worldgen/puissances";
import { lecteurDeCompetences } from "./competences";
import { donsPortes, lectureSousDons } from "./dons";
import { JEU_D_ESSAI } from "./naissanceEssai";
import { naitre, type JeuDeNaissance, type Naissance } from "./naitre";
import { tirerNaissance } from "./personnageNe";
import { naitrePnj } from "./pnjSansClasse";
import { heuresPour } from "./pratique";
import { competencesFermees, donsDansCeMonde, jeuDansCeMonde, NAISSANCE_PAR_DEFAUT, zReglagesDeNaissance } from "./reglagesDeNaissance";

/** V5-37 — ce que la partie fixe à sa création pour une entité sans classe. */
const JEU: JeuDeNaissance = {
  ...JEU_D_ESSAI,
  competences: [...JEU_D_ESSAI.competences, { key: "t-canal", name: "Canal", family: "magie", roles: ["channeling"], trades: ["mage"] }],
  dons: [
    ...JEU_D_ESSAI.dons,
    { key: "d-etin", name: "Étin", kind: "gift", cost: 2, opens_channeling: true },
    { key: "t-sourd", name: "Sourd", kind: "flaw", cost: 2, caps: [{ skill: "t-canal", level: 0 }] },
  ],
  origines: [...JEU_D_ESSAI.origines, { key: "o-ecole", name: "École", skills: [{ skill: "t-canal", level: 5 }], needs: ["magic_school"], raised_by: ["institution", "none"] } as unknown as JeuDeNaissance["origines"][number]],
};
const vie = (plus: Partial<Naissance> = {}): Naissance => ({ id: "ada", age: 20, adulte: 18, sang: { species: "human" }, foyers: [{ home: "two_parents", origin: "o-forge", choices: ["t-fer"] }], jeunesse: "t-passe", libres: {}, dons: [], ...plus });
const naissance = (plus: Partial<Naissance>) => naitre(vie(plus), JEU, null);

describe("qui canalise", () => {
  it("magie réservée : seule une personne qui a le don a une Canalisation", () => {
    const lu = (dons: string[]) => {
      const portes = donsDansCeMonde(JEU.competences, donsPortes(JEU.dons, dons.map((key) => ({ key }))), "reserved");
      return lecteurDeCompetences(JEU.competences, { "t-canal": heuresPour(6) }, lectureSousDons(portes)).propres["t-canal"] ?? 0;
    };
    expect(lu([])).toBe(0);
    expect(lu(["d-etin"])).toBe(6);
    expect(competencesFermees(JEU.competences, donsPortes(JEU.dons, [{ key: "d-etin" }]), "none")).toEqual(["t-canal"]);
    for (const cran of ["learned", "common"] as const) expect(donsDansCeMonde(JEU.competences, [], cran)).toEqual([]);
  });
  it("à la naissance, la Canalisation se refuse à qui n'a pas le don", () => {
    expect(naissance({ libres: { "t-canal": 100 }, canalisation: "reserved" })).toEqual({ refus: ["Dans ce monde, canaliser demande un don."] });
    expect(naissance({ libres: { "t-canal": 100 }, canalisation: "none", dons: [{ key: "d-etin" }] })).toEqual({ refus: ["Personne ne canalise dans ce monde."] });
    expect(naissance({ libres: { "t-canal": 100 }, canalisation: "reserved", dons: [{ key: "d-etin" }] })).toHaveProperty("ne");
    expect(naissance({ libres: { "t-canal": 100 } })).toHaveProperty("ne");
  });
  it("la tare qui ferme la magie ne rend rien là où le monde l'a déjà fermée", () => {
    expect(naissance({ dons: [{ key: "t-sourd" }], canalisation: "reserved" })).toEqual({ refus: [expect.stringContaining("ne rend rien ici")] });
    expect(naissance({ dons: [{ key: "t-sourd" }] })).toHaveProperty("ne");
  });
  it("une école de magie ne se tire qu'avec le don, ou pas du tout", () => {
    const tirer = (channeling: (typeof CRANS_DE_CANALISATION)[number]) => Array.from({ length: 30 }, (_, i) => tirerNaissance(JEU, [], 7, "o-ecole", i, { ...NAISSANCE_PAR_DEFAUT, channeling }));
    expect(tirer("none").every((p) => p === null)).toBe(true);
    for (const p of tirer("reserved")) {
      expect(p!.ne.gifts).toContainEqual({ key: "d-etin" });
      expect(p!.ne.practice.hours["t-canal"]).toBeGreaterThan(0);
    }
    expect(tirer("learned").some((p) => p!.ne.gifts.some((g) => g.key === "d-etin"))).toBe(false);
  });
  it("un PNJ mage : le don là où la magie est réservée, aucune magie là où elle n'existe pas", () => {
    const fiche = { ac: { value: 10 }, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, actions: [], based_on: { source: "srd-2024" as const, key: "commoner" } };
    const pnj = (canalisation: "none" | "reserved", metier: string, graine = 3) => naitrePnj({ graine, metier, fiche, canalisation }, JEU)!;
    expect(pnj("reserved", "mage").gifts).toContainEqual({ key: "d-etin" });
    expect(pnj("reserved", "mage").practice.hours["t-canal"]).toBeGreaterThan(0);
    for (let g = 0; g < 20; g++) expect(pnj("none", "mage", g).practice.hours["t-canal"]).toBeUndefined();
  });
  it("les règles offertes ne changent pas sans réglage, hors du don qui n'ouvre rien", () => {
    expect(jeuDansCeMonde(JEU_D_ESSAI, "learned")).toEqual(JEU_D_ESSAI);
  });
});

describe("la magie des villes", () => {
  it("le cran d'aujourd'hui ne change rien ; les autres vont de personne à une personne sur cinq", () => {
    for (const place of Object.keys(PRATIQUANTS_POUR_MILLE) as (keyof typeof PRATIQUANTS_POUR_MILLE)[]) {
      expect(pratiquantsPourMille(place)).toBe(PRATIQUANTS_POUR_MILLE[place]);
      expect(pratiquantsPourMille(place, "none")).toBe(0);
      expect(pratiquantsPourMille(place, "common")).toBeLessThanOrEqual(200);
    }
    expect(plafondDeMagie(undefined)).toBe(1);
    expect(plafondDeMagie("none")).toBe(0);
  });
});

describe("le budget et les heures de départ", () => {
  it("un budget nul ne tire aucun don payé ; un total fixé remplace celui de l'âge", () => {
    const reglages = zReglagesDeNaissance.parse({ gift_budget: 0, starting_hours: 9_000 });
    const tires = Array.from({ length: 30 }, (_, i) => tirerNaissance(JEU, [], 7, "o-forge", i, reglages)!);
    for (const p of tires) {
      const solde = p.ne.gifts.reduce((n, g) => n + (JEU.dons.find((d) => d.key === g.key && !d.drawn)?.cost ?? 0) * (JEU.dons.find((d) => d.key === g.key)?.kind === "flaw" ? -1 : 1), 0);
      expect(solde).toBeLessThanOrEqual(0);
    }
    const heures = (starting_hours: number | null) => tirerNaissance(JEU, [], 7, "o-forge", 1, { ...reglages, starting_hours })!.ne.practice.hours;
    expect(Object.values(heures(90_000)).reduce((a, b) => a + b, 0)).toBeGreaterThan(Object.values(heures(900)).reduce((a, b) => a + b, 0));
  });
  it("les bornes sont tenues", () => {
    for (const faux of [{ gift_budget: 7 }, { gift_budget: -1 }, { channeling: "tous" }, { starting_hours: -5 }]) expect(zReglagesDeNaissance.safeParse(faux).success).toBe(false);
  });
});
