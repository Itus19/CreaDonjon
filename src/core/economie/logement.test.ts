import { describe, expect, it } from "vitest";
import { SERVICES_SRD } from "../rules/servicesSrd";
import { finirLesJoursDeVie, logementPaye, trainDeVieDuJour } from "../rules/trainDeVie";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { conditionDe, conditionVisible, pression } from "../worldgen/condition";
import { grandMonde } from "../worldgen/history/grandMondeEssai";
import { simulateHistory } from "../worldgen/history/simulate";
import { villeAuPresent } from "../worldgen/toWorldExport";
import type { WardKind } from "../worldgen/ville/quartiers";
import { gitePaye, landlordDe, landlordDeLaPage, LANDLORDS, loyerDe, marcheDuDessous, PALIER_DU_QUARTIER, payerLeLogis, prixDUneMaison, sInstaller, toitDe, TOITS, zLogis, type GenreDeToit, type Logis, type PersonneALoger, type VilleDuLogement } from "./logement";
import { BORNES_DU_SERVICE, type VilleDesServices } from "./services";

const BRUMEVAL: VilleDesServices = { taille: "ville", richesse: 1.3, vivres: 1, passages: new Set(), epidemie: false, travail: { journee: 1.1, qualifie: 1.1 } };
const PORT_CENDRE: VilleDesServices = { ...BRUMEVAL, taille: "bourgade", richesse: 0.8, vivres: 1.96 };
const QUARTIERS = Object.keys(PALIER_DU_QUARTIER) as WardKind[];
const page = (services?: Record<string, unknown>, plus: Record<string, unknown> = {}) =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland",
    history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, ...(services ? { services: { wealth: 1, food: 1, labour: 1, skilled: 1, ...services } } : {}) },
    ...plus,
  });

describe("à qui sont les murs", () => {
  const SIMPLE: VilleDuLogement = { forme: "orders", residence: "his", terreCommune: false, tenue: false, possedants: 0.1, population: 2_000 };
  it("la première ligne vraie de la table l'emporte", () => {
    expect(landlordDe(SIMPLE)).toBe("self");
    expect(landlordDe({ ...SIMPLE, population: 5_001 })).toBe("houses");
    expect(landlordDe({ ...SIMPLE, possedants: 0.4 })).toBe("houses");
    expect(landlordDe({ ...SIMPLE, population: 9_000, forme: "temple" })).toBe("temple");
    expect(landlordDe({ ...SIMPLE, forme: "temple", tenue: true })).toBe("crown");
    expect(landlordDe({ ...SIMPLE, tenue: true, terreCommune: true })).toBe("commons");
    expect(landlordDe({ ...SIMPLE, terreCommune: true, residence: "longhouse" })).toBe("kin");
    expect(landlordDe({ ...SIMPLE, forme: "lineages" })).toBe("kin");
  });

  it("une page le dit ; au réglage simple, elle n'en dit rien", () => {
    expect(landlordDeLaPage(page())).toBeNull();
    expect(landlordDeLaPage(page({}))).toBe("self");
    expect(landlordDeLaPage(page({ walls: "commons" }))).toBe("commons");
    expect(landlordDeLaPage(page({ walls: "crown" }))).toBe("crown");
    expect(landlordDeLaPage(page({}, { population: 8_000 }))).toBe("houses");
  });
});

describe("le loyer", () => {
  it("au marché, environ 14 po à Brumeval et 8 po à Port-Cendre (§10.7) : le prix du pain n'y compte pas", () => {
    expect(loyerDe({ ville: BRUMEVAL, quartier: "market" })).toBe(1_430);
    expect(loyerDe({ ville: PORT_CENDRE, quartier: "market" })).toBe(800);
    expect(loyerDe({ ville: { ...PORT_CENDRE, vivres: 1 }, quartier: "market" })).toBe(800);
    expect(loyerDe({ ville: PORT_CENDRE, quartier: "market", toit: "lodger" })).toBe(600);
  });

  it("chaque quartier a le sien, dans les bornes d'un service", () => {
    for (const ville of [BRUMEVAL, PORT_CENDRE, { ...BRUMEVAL, richesse: 9 }, { ...BRUMEVAL, richesse: 0 }])
      for (const quartier of QUARTIERS) {
        const regles = (SERVICES_SRD.trainDeVieCp[PALIER_DU_QUARTIER[quartier]] * 30) / 3;
        const l = loyerDe({ ville, quartier });
        expect(l, quartier).toBeGreaterThanOrEqual(Math.floor(regles * BORNES_DU_SERVICE[0]));
        expect(l, quartier).toBeLessThanOrEqual(Math.ceil(regles * BORNES_DU_SERVICE[1]));
      }
  });

  it("une maison vaut quinze ans de loyer, et rien ne se vend là où les murs ne sont à personne en particulier", () => {
    expect(prixDUneMaison({ ville: BRUMEVAL, landlord: "houses", quartier: "market" })).toBe(1_430 * 180);
    expect(LANDLORDS.filter((landlord) => prixDUneMaison({ ville: BRUMEVAL, landlord, quartier: "market" }) === null)).toEqual(["kin", "commons", "crown", "temple"]);
  });
});

describe("le toit d'un PNJ", () => {
  const P: PersonneALoger = { seed: 1, archetype: "artisan", adulte: true, rang: 2, institution: false, tenue: false, ruinee: false };
  const graines = Array.from({ length: 400 }, (_, k) => k + 1);

  it("se déduit : même personne, même ville, même toit ; et chacun en a un, partout", () => {
    for (const landlord of LANDLORDS)
      for (const seed of graines.slice(0, 40))
        for (let rang = 0; rang < 5; rang++) {
          const t = toitDe({ ...P, seed, rang }, { landlord, porte: false });
          expect(TOITS).toContain(t);
          expect(toitDe({ ...P, seed, rang }, { landlord, porte: false })).toBe(t);
        }
  });

  it("la ruine fait descendre d'une marche, jamais remonter ; une porte du secours évite la rue", () => {
    let descendus = 0;
    for (const seed of graines)
      for (const rang of [0, 1, 2]) {
        const de = (ruinee: boolean, porte: boolean) => toitDe({ ...P, seed, rang, ruinee }, { landlord: "houses", porte });
        expect(TOITS.indexOf(de(true, false))).toBeGreaterThanOrEqual(TOITS.indexOf(de(false, false)));
        if (de(true, false) !== de(false, false)) descendus++;
        if (de(false, false) === "rent") expect(de(true, false)).toBe("lodger");
      }
    expect(descendus).toBeGreaterThan(400);
    const misere = (porte: boolean) => graines.map((seed) => toitDe({ ...P, seed, rang: 0 }, { landlord: "houses", porte }));
    expect(misere(false)).toContain("street");
    expect(misere(true)).not.toContain("street");
    expect(misere(true)).toContain("hall");
  });

  it("un enfant est chez les siens, un garde à la caserne, qui passe à l'auberge ; chez les siens, personne ne dort dehors", () => {
    const ici = { landlord: "houses" as const, porte: false };
    expect(toitDe({ ...P, adulte: false }, ici)).toBe("kin");
    expect(toitDe({ ...P, archetype: "garde" }, ici)).toBe("hall");
    expect(toitDe({ ...P, archetype: "voyageur" }, ici)).toBe("inn");
    expect(graines.map((seed) => toitDe({ ...P, seed, rang: 0, ruinee: true }, { landlord: "kin", porte: false })).every((t) => t === "kin")).toBe(true);
  });

  it("sa condition le porte ; à la rue, le besoin monte de quinze et cela se voit ; au réglage simple, rien ne change", () => {
    const riche = page({}, { population: 8_000 });
    const lus = graines.map((seed) => conditionDe({ seed, archetype: "journalier" }, riche));
    const dehors = lus.find((c) => c.toit === "street")!;
    expect(pression(dehors) - pression({ ...dehors, toit: "lodger" })).toBe(15);
    expect(conditionVisible(dehors)).toContain("dort dehors");
    for (const seed of graines.slice(0, 50)) expect(conditionDe({ seed, archetype: "journalier" }, page())).not.toHaveProperty("toit");
  });
});

describe("le toit du personnage", () => {
  const loge = (toit: GenreDeToit = "rent"): Logis => sInstaller({ cityId: "v", toit, quartier: "market", ville: null, jour: 10 });
  const mois = (l: Logis, jour: number, bourseCp: number, porte = false) => payerLeLogis(l, { jour, cityId: "v", bourseCp, porte });

  it("paie à chaque terme, et rien entre deux", () => {
    const l = loge();
    expect(zLogis.parse(JSON.parse(JSON.stringify(l)))).toEqual(l);
    expect(mois(l, 39, 9_999)).toEqual({ logis: l, payeCp: 0, faits: [] });
    const r = mois(l, 40, 9_999);
    expect(r).toMatchObject({ payeCp: 1_000, logis: { prochaine: 70, impayes: 0 } });
    expect(mois(l, 100, 9_999).payeCp).toBe(3_000);
  });

  it("un mois dû se réclame, le suivant met dehors, une marche à la fois jusqu'à la rue", () => {
    const un = mois(loge(), 40, 0);
    expect(un.logis).toMatchObject({ toit: "rent", impayes: 1, arriereCp: 0 });
    expect(un.faits[0]).toMatchObject({ issue: "partielle" });
    const deux = mois(un.logis, 70, 500);
    expect(deux).toMatchObject({ payeCp: 0, logis: { toit: "lodger", impayes: 0, parMoisCp: 750, arriereCp: 2_000 } });
    expect(deux.faits[0]).toMatchObject({ issue: "echec" });
    expect(mois(deux.logis, 130, 0).logis).toMatchObject({ toit: "street", parMoisCp: 0, arriereCp: 3_500 });
    expect(mois(deux.logis, 130, 0, true).logis.toit).toBe("hall");
    expect(mois(mois(deux.logis, 130, 0).logis, 400, 9_999)).toMatchObject({ payeCp: 0, faits: [] });
  });

  it("qui rattrape son mois garde son toit ; loin de la ville, le terme court sans se payer", () => {
    const un = mois(loge(), 40, 0).logis;
    expect(mois(un, 70, 2_000)).toMatchObject({ payeCp: 2_000, logis: { toit: "rent", impayes: 0 } });
    expect(mois(un, 70, 1_500)).toMatchObject({ payeCp: 1_000, logis: { toit: "rent", impayes: 1 } });
    expect(payerLeLogis(loge(), { jour: 40, cityId: null, bourseCp: 9_999, porte: false })).toMatchObject({ payeCp: 0, logis: { impayes: 1 } });
  });

  it("la même marche pour tous", () => {
    expect(marcheDuDessous("rent", true)).toBe("lodger");
    expect(marcheDuDessous("lodger", true)).toBe("hall");
    expect(marcheDuDessous("lodger", false)).toBe("street");
    expect(marcheDuDessous("hall", true)).toBe("street");
  });

  it("le train de vie n'est jamais payé deux fois : trente jours modestes et un loyer font trente jours modestes", () => {
    const l = loge();
    const giteCp = gitePaye(l, { cityId: "v", ville: null });
    const vie = finirLesJoursDeVie({ etat: trainDeVieDuJour(10, "modeste"), jour: 40, palier: "modeste", bourseCp: 99_999, giteCp });
    const total = vie.payeCp + vie.etat.dusCp + mois(l, 40, 99_999).payeCp;
    expect(Math.abs(total - 3_000)).toBeLessThanOrEqual(15);
    // Une nuit d'auberge payée en plus ne retire pas le gîte une seconde fois.
    const une = (etat: ReturnType<typeof trainDeVieDuJour>) => finirLesJoursDeVie({ etat, jour: 11, palier: "modeste", bourseCp: 999, giteCp }).etat.dusCp;
    expect(une(logementPaye(trainDeVieDuJour(10, "modeste"), 20))).toBe(une(trainDeVieDuJour(10, "modeste")));
    expect(gitePaye(l, { cityId: "ailleurs", ville: null })).toBe(0);
    expect(gitePaye({ ...l, toit: "street", parMoisCp: 0 }, { cityId: "v", ville: null })).toBe(0);
  });
});

describe("dans un monde simulé", () => {
  it("chaque ville a ses murs, et les gens leurs toits", { timeout: 60_000 }, () => {
    const w = { ...grandMonde(), services: "alive" as const };
    const resume = simulateHistory(w, { years: 300 }).summary!;
    const villes = w.sites.map((s) => villeAuPresent(s, resume, w.cultures)).filter((v) => v.history_present?.services);
    expect(villes.length).toBeGreaterThan(0);
    expect(villes.every((v) => landlordDeLaPage(v) !== null)).toBe(true);
  });
});
