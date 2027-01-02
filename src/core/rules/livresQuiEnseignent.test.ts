import { describe, expect, it } from "vitest";
import { zInventoryBlockData } from "../schemas/blocks/inventory";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { CatalogueDeCompetences } from "./competences";
import { estUnTraite, livreDuTresor, livresDuMois } from "./livresQuiEnseignent";
import { settleTrade } from "./trade";
import { tradeForOffer } from "./tradeIntent";

/** V5-29 — les livres qui enseignent, au marché et dans les trésors. */
const CATALOGUE = [
  { key: "c-forge", name: "Forge", family: "metiers" },
  { key: "c-lame", name: "Lames", family: "armes", book_max: 3 },
  { key: "c-muette", name: "Instinct", family: "corps", book_max: 0 },
  { key: "c-feu", name: "Feu", family: "magie", magic: { kind: "intention", verb: "harm" } },
  { key: "c-vigueur", name: "Vigueur", family: "fond", core: "vigor" },
] as unknown as CatalogueDeCompetences;
const LANGUE = { key: "elf", name: "Elfique" };
const ville = (population: number, languages: unknown = { people: LANGUE }) => ({ seed: 11, population, history_present: { languages } }) as unknown as SettlementBlockData;
const livres = (population: number, jour = 3, plus = {}) => livresDuMois({ catalogue: CATALOGUE, ville: ville(population), lieu: "marche", jour, ...plus });
const MOIS = Array.from({ length: 60 }, (_, i) => i * 40 + 1);

describe("les livres du marché", () => {
  it("rien dans un hameau, ni sans langue connue ; les mêmes tout le mois", () => {
    expect(livres(300)).toEqual([]);
    expect(livresDuMois({ catalogue: CATALOGUE, ville: ville(30_000, null), lieu: "marche", jour: 3 })).toEqual([]);
    expect(livres(30_000)).toEqual(livres(30_000));
    expect(livres(30_000).length).toBeGreaterThan(0);
  });
  it("jamais de magie ni de compétence de fond, jamais plus que la ville ou la compétence ne l'écrivent", () => {
    const tous = MOIS.flatMap((j) => livres(30_000, j));
    expect(new Set(tous.map((l) => l.manual.skill))).toEqual(new Set(["c-forge", "c-lame"]));
    for (const l of tous) {
      expect(l.manual.level).toBeLessThanOrEqual(l.manual.skill === "c-lame" ? 3 : 7);
      expect(l.priceCp).toBe(2_500 * l.manual.level);
    }
    expect(MOIS.flatMap((j) => livres(900, j)).every((l) => l.manual.level <= 3)).toBe(true);
  });
  it("acheté, il quitte l'étal du mois et entre dans le sac avec ce qu'il enseigne", () => {
    const [l] = livres(30_000);
    expect(livres(30_000, 3, { entames: [{ lieu: "marche", mois: 0, pris: [l!.rang] }] }).map((x) => x.rang)).not.toContain(l!.rang);
    const offre = { id: "x", label: "Manuel", terms: ["Manuel"], priceCp: 100, ruleKey: null, livre: { manual: l!.manual, rang: l!.rang } };
    const sac = zInventoryBlockData.parse({ __v: 1, items: [], currency: { pp: 0, gp: 5, ep: 0, sp: 0, cp: 0 }, containers: [] });
    const r = settleTrade(sac, tradeForOffer(offre), () => "neuf");
    expect(r).toMatchObject({ status: "settled", inventory: { items: [{ label: "Manuel", manual: l!.manual, qty: 1 }] } });
  });
});

describe("le livre d'un trésor", () => {
  const tires = Array.from({ length: 800 }, (_, g) => livreDuTresor(CATALOGUE, LANGUE, g));
  it("un trésor sur huit, dans la langue du lieu", () => {
    const trouves = tires.filter((x) => x !== null);
    expect(trouves.length).toBeGreaterThan(60);
    expect(trouves.length).toBeLessThan(140);
    expect(trouves.every((x) => x.manual.language.key === "elf" && x.manual.level >= 1 && x.manual.level <= 9)).toBe(true);
    expect(trouves.some((x) => estUnTraite(x.manual))).toBe(true);
    expect(livreDuTresor(CATALOGUE, null, 0)).toBeNull();
  });
});
