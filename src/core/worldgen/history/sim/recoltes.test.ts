import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import type { AbstractWorld } from "../../world";
import { TERMES } from "./etat";
import { idOf } from "./journal";
import { bilanAlimentaire, consommer, pertesDe, recolteDe, SEUIL_FAMINE } from "./recoltes";
import { runSimulation } from "./pas";

const termes = () => new Array<number>(TERMES).fill(0);

/** Le monde d'essai en une seule province : ses famines s'agrègent. */
const PROVINCE: AbstractWorld = {
  ...MONDE_ESSAI,
  regions: [{ id: "p-tout", name: "Tout" }],
  sites: MONDE_ESSAI.sites.map((s) => ({ ...s, regionId: "p-tout" })),
};

describe("la récolte d'une ville (V3.2-187)", () => {
  it("une année ordinaire donne un indice proche de 1, sans perte", () => {
    const out = termes();
    expect(pertesDe(12, 50, false, 0, 0, out)).toBe(0);
    expect(recolteDe(12, 50, false, 0, 0, 0, 0.5, false, out)).toBeCloseTo(1, 5);
  });

  it("une ville froide perd plus qu'une ville tempérée au même coup de froid", () => {
    expect(pertesDe(2, 50, false, -1.5, 0, termes())).toBeGreaterThan(pertesDe(12, 50, false, -1.5, 0, termes()));
  });

  it("une ville sur un fleuve perd moins à la même sécheresse ; le fleuve ne protège pas du froid", () => {
    expect(pertesDe(12, 30, true, 0, -0.4, termes())).toBeLessThan(pertesDe(12, 30, false, 0, -0.4, termes()));
    expect(pertesDe(12, 30, true, -1.5, 0, termes())).toBe(pertesDe(12, 30, false, -1.5, 0, termes()));
  });

  it("une ville aride souffre plus de la sécheresse qu'une ville humide", () => {
    expect(pertesDe(20, 10, false, 0, -0.4, termes())).toBeGreaterThan(pertesDe(20, 60, false, 0, -0.4, termes()));
  });

  it("une éruption proche ne laisse que 40 % de la récolte, et le note comme cause", () => {
    const out = termes();
    const indice = recolteDe(12, 50, false, 0, 0, 0, 0.5, true, out);
    expect(indice).toBeCloseTo(0.4, 5);
    expect(out[3]).toBeCloseTo(0.6, 5);
  });

  it("les greniers s'usent de 5 % par an, et d'un quart de cela en une saison", () => {
    expect(consommer(100, 0, 1)).toBeCloseTo(95, 5);
    expect(consommer(100, 40, 0.25)).toBeCloseTo(100 * Math.pow(0.95, 0.25) - 10, 5);
  });
});

describe("le bilan alimentaire (V3.2-187)", () => {
  const voisins = [[1], [0]];
  const besoin = [100, 100];
  const tout = [1, 1];

  it("une mauvaise récolte n'affame pas une ville qui a des greniers", () => {
    const stock = [100, 100];
    const manque = [0, 0];
    bilanAlimentaire(stock, [50, 115], besoin, voisins, tout, manque);
    expect(manque).toEqual([0, 0]);
  });

  it("une ville sans greniers est secourue par une voisine qui a des surplus", () => {
    const stock = [0, 150];
    const manque = [0, 0];
    bilanAlimentaire(stock, [60, 115], besoin, voisins, tout, manque);
    expect(manque[0]).toBe(0);
    expect(stock[1]).toBeLessThan(150 * 0.95 + 15);
  });

  it("la famine naît seulement quand les greniers et le secours manquent", () => {
    const stock = [0, 0];
    const manque = [0, 0];
    bilanAlimentaire(stock, [40, 115], besoin, voisins, tout, manque);
    expect(manque[0]).toBeGreaterThan(SEUIL_FAMINE);
    expect(manque[1]).toBe(0);
    expect(stock[0]).toBe(0);
  });

  it("une voisine non fondée ne secourt personne, et ne mange pas", () => {
    const stock = [0, 150];
    const manque = [0, 0];
    bilanAlimentaire(stock, [40, 0], besoin, voisins, [1, 0], manque);
    expect(manque[0]).toBeGreaterThan(SEUIL_FAMINE);
    expect(stock[1]).toBe(150);
  });

  it("les greniers ne gardent pas plus de deux ans de besoin", () => {
    const stock = [150, 150];
    bilanAlimentaire(stock, [300, 300], besoin, voisins, tout, [0, 0]);
    expect(stock).toEqual([200, 200]);
  });

  it("V4-232 : ce qu'une grosse voisine à court ne donne pas, une petite voisine aux greniers pleins le donne", () => {
    // Presque tout le commerce passe par la ville 1, qui n'a rien ; la ville 2 a deux ans d'avance.
    const etoile = [[1, 2], [0], [0]];
    const commerce = { debut: Int32Array.from([0, 2, 3, 4]), volume: Float64Array.from([100, 1, 100, 1]) };
    const stock = [0, 25, 200];
    const manque = [0, 0, 0];
    bilanAlimentaire(stock, [40, 100, 100], [100, 100, 100], etoile, [1, 1, 1], manque, commerce);
    expect(manque[0]).toBe(0);
    // Un lien fermé ne secourt toujours personne.
    const ferme = [0, 25, 200];
    bilanAlimentaire(ferme, [40, 100, 100], [100, 100, 100], etoile, [1, 1, 1], manque, { ...commerce, volume: Float64Array.from([100, 0, 100, 0]) });
    expect(manque[0]).toBeGreaterThan(SEUIL_FAMINE);
  });
});

describe("les famines au fil des siècles (V3.2-187)", () => {
  it("le monde d'essai, sans climat importé, a des famines, une par épisode et par région", () => {
    const { journal } = runSimulation(PROVINCE, { years: 2000 });
    const famines = journal.filter((e) => e.kind === "famine");
    expect(famines.length).toBeGreaterThan(5);
    expect(famines.some((f) => f.kind === "famine" && f.endYear !== null && f.endYear - f.year >= 2)).toBe(true);
    // Une famine de trois ans est un seul événement : deux famines d'une région ne se chevauchent jamais.
    const periodes = famines.flatMap((f) => (f.kind === "famine" ? [[f.year, f.endYear ?? Infinity] as const] : [])).sort((a, b) => a[0] - b[0]);
    for (let k = 1; k < periodes.length; k++) expect(periodes[k][0]).toBeGreaterThan(periodes[k - 1][1]);
  });

  it("chaque famine porte sa cause, et ses « parce que » sont des événements du journal", () => {
    const { journal } = runSimulation(PROVINCE, { years: 2000 });
    const ids = new Set(journal.map(idOf));
    const famines = journal.filter((e) => e.kind === "famine");
    for (const f of famines) {
      expect(f.cause).toBeDefined();
      if (!f.cause || !("part" in f.cause)) continue;
      expect(["secheresse", "eruption", "froid", "pluies", "terre"]).toContain(f.cause.kind);
      expect(f.cause.part).toBeGreaterThan(0);
      for (const id of f.cause.because) expect(ids.has(id)).toBe(true);
    }
    expect(famines.some((f) => f.cause && "because" in f.cause && f.cause.because.some((id) => id.startsWith("drought:")))).toBe(true);
  });

  it("une famine ne frappe que des villes fondées", () => {
    const { journal } = runSimulation(PROVINCE, { years: 2000 });
    const fondation = new Map(journal.flatMap((e) => (e.kind === "founding" ? [[e.siteId, e.year] as const] : [])));
    for (const f of journal) if (f.kind === "famine") for (const id of f.siteIds) expect(fondation.get(id) ?? Infinity).toBeLessThanOrEqual(f.endYear ?? PROVINCE.presentYear);
  });
});
