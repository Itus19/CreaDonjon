import { describe, expect, it } from "vitest";
import { engager } from "../rules/gages";
import { SERVICES_SRD } from "../rules/servicesSrd";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { conditionDe } from "../worldgen/condition";
import { grandMonde } from "../worldgen/history/grandMondeEssai";
import { runSimulation } from "../worldgen/history/sim/pas";
import { simulateHistory } from "../worldgen/history/simulate";
import { villeAuPresent } from "../worldgen/toWorldExport";
import { GENRES_DE_PASSAGE } from "../worldgen/passages";
import { BORNES_DU_GAGE, BORNES_DU_SERVICE, cranDuRapport, DU_QUARTIER, facteurDesServices, gageDuJour, prixDuService, rapportDeVie, SERVICES, villeDesServices, type VilleDesServices } from "./services";
import type { WardKind } from "../worldgen/ville/quartiers";

const BRUMEVAL: VilleDesServices = { taille: "ville", richesse: 1.3, vivres: 1, passages: new Set(["foire"]), epidemie: false, travail: { journee: 1.1, qualifie: 1.1 } };
/** Ses vivres valent presque le double de l'ordinaire : amortis, 1,4. */
const PORT_CENDRE: VilleDesServices = { taille: "bourgade", richesse: 0.8, vivres: 1.96, passages: new Set(), epidemie: false, travail: { journee: 0.8, qualifie: 0.8 } };
const VIE_PAUVRE = SERVICES_SRD.trainDeVieCp.pauvre;

describe("les deux villes du §10.7", () => {
  it("la nuitée, le repas, la journée de manœuvre et la journée de vie pauvre y ont les prix de la spec", () => {
    const prix = (v: VilleDesServices, q: WardKind) => [prixDuService({ reglesCp: 50, ville: v, service: "lodging", quartier: q }), prixDuService({ reglesCp: 30, ville: v, service: "meal", quartier: q }), gageDuJour(v, false), prixDuService({ reglesCp: VIE_PAUVRE, ville: v, service: "lifestyle" })];
    expect(prix(BRUMEVAL, "merchant")).toEqual([100, 60, 29, 29]);
    expect(prix(PORT_CENDRE, "gate")).toEqual([30, 24, 13, 22]);
  });

  it("à Brumeval on tient ; à Port-Cendre une journée de travail ne paie plus une journée de vie", () => {
    expect(rapportDeVie(BRUMEVAL)).toBeCloseTo(1, 1);
    expect(rapportDeVie(PORT_CENDRE)).toBeCloseTo(0.6, 1);
    expect([BRUMEVAL, PORT_CENDRE].map((v) => cranDuRapport(rapportDeVie(v)))).toEqual([0, -1]);
  });
});

describe("les bornes", () => {
  it("sur mille villes tirées, aucun prix ni aucun gage n'en sort", () => {
    let g = 7;
    const de = () => ((g = (Math.imul(g, 1103515245) + 12345) >>> 0) % 1000) / 1000;
    for (let k = 0; k < 1000; k++) {
      const v: VilleDesServices = {
        taille: (["village", "bourgade", "ville"] as const)[Math.floor(de() * 3)]!,
        richesse: de() * 6, vivres: de() * 5, grain: de() * 5, epidemie: de() < 0.2,
        passages: new Set(GENRES_DE_PASSAGE.filter(() => de() < 0.3)),
        travail: { journee: de() * 3, qualifie: de() * 3 },
      };
      for (const s of SERVICES) for (const q of [null, ...(Object.keys(DU_QUARTIER) as WardKind[])]) {
        const f = facteurDesServices(v, s, q);
        expect(f).toBeGreaterThanOrEqual(BORNES_DU_SERVICE[0]);
        expect(f).toBeLessThanOrEqual(BORNES_DU_SERVICE[1]);
      }
      for (const qualifie of [true, false]) {
        const f = gageDuJour(v, qualifie, { ...SERVICES_SRD, gagesCp: { qualifie: 10_000, sansFormation: 10_000 } }) / 10_000;
        expect(f).toBeGreaterThanOrEqual(BORNES_DU_GAGE[0]);
        expect(f).toBeLessThanOrEqual(BORNES_DU_GAGE[1]);
      }
    }
  });

  it("une épidémie vide les auberges, même un jour de foire", () => {
    expect(facteurDesServices({ ...BRUMEVAL, epidemie: true }, "lodging")).toBeCloseTo(1.43, 5);
  });

  it("le prix écrit par le MJ l'emporte, sans facteur", () => {
    expect(prixDuService({ reglesCp: 50, ecritCp: 37, ville: BRUMEVAL, service: "lodging", quartier: "castle" })).toBe(37);
    expect(prixDuService({ reglesCp: 50, ecritCp: 0, ville: BRUMEVAL, service: "lodging" })).toBe(0);
  });
});

const page = (services?: { wealth: number; food: number; labour: number; skilled: number }, wealth: SettlementBlockData["wealth"] = "correcte"): SettlementBlockData =>
  zSettlementBlockData.parse({ __v: 1, seed: 1, population: 3_000, zone: "bourg", wealth, biome: "grassland", history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, ...(services ? { services } : {}) } });
const DURE = { wealth: 0.8, food: 1.96, labour: 0.8, skilled: 0.8 };

describe("un seul gage, lu partout", () => {
  it("au réglage simple, tout est au prix de la table", () => {
    const v = villeDesServices(page());
    expect(v).toBeNull();
    for (const s of SERVICES) expect(facteurDesServices(v, s, "castle")).toBe(1);
    expect([gageDuJour(v, false), gageDuJour(v, true)]).toEqual([SERVICES_SRD.gagesCp.sansFormation, SERVICES_SRD.gagesCp.qualifie]);
    expect(rapportDeVie(v)).toBe(1);
  });

  it("la personne qu'on engage demande le gage d'ici", () => {
    const e = (ville: VilleDesServices | null, archetype: string) => {
      const r = engager({ entityId: "a", nom: "Odran", archetype, amitie: null, jour: 1, engages: [], ville });
      return r.ok ? r.engagement.parJourCp : null;
    };
    expect([e(null, "journalier"), e(BRUMEVAL, "journalier"), e(PORT_CENDRE, "journalier")]).toEqual([20, 29, 13]);
    expect(e(BRUMEVAL, "garde")).toBe(gageDuJour(BRUMEVAL, true));
  });

  it("là où le travail ne paie plus la vie, qui vit de ses bras descend d'un cran ; les autres n'en sont pas touchés", () => {
    const crans = ["destitute", "poor", "enough", "comfortable", "wealthy"];
    for (let seed = 1; seed <= 200; seed++) {
      const de = (archetype: string, s?: typeof DURE) => crans.indexOf(conditionDe({ seed, archetype }, page(s)).aisance);
      expect(de("journalier", DURE)).toBe(Math.max(0, de("journalier") - 1));
      expect(de("noble", DURE)).toBe(de("noble"));
      const bon = { wealth: 1.3, food: 0.5, labour: 1.3, skilled: 1.3 };
      expect(de("journalier", bon)).toBe(de("journalier") < 2 ? de("journalier") + 1 : de("journalier"));
    }
  });
});

describe("dans un monde simulé", () => {
  const nu = grandMonde();
  it("le réglage ne change rien à l'histoire ; il ajoute au présent ce que chaque ville demande", { timeout: 60_000 }, () => {
    const [simple, vivant] = [runSimulation(nu, { years: 200 }), runSimulation({ ...nu, services: "alive" }, { years: 200 })];
    expect(JSON.stringify([vivant.journal, vivant.state])).toBe(JSON.stringify([simple.journal, simple.state]));
  });

  it("chaque ville y a sa richesse, ses vivres et son prix du travail, et sa page les porte", { timeout: 60_000 }, () => {
    const w = { ...nu, services: "alive" as const };
    const resume = simulateHistory(w, { years: 300 }).summary!;
    const lignes = resume.present!.services!;
    expect(lignes.length).toBeGreaterThan(0);
    expect(lignes.reduce((n, l) => n + l[1], 0) / lignes.length).toBeCloseTo(100, -1);
    expect(lignes.some((l) => l[2] !== 100)).toBe(true);
    const site = w.sites.find((s) => s.id === lignes[0]![0])!;
    expect(villeAuPresent(site, resume, w.cultures).history_present?.services).toBeDefined();
    expect(simulateHistory(nu, { years: 300 }).summary!.present).not.toHaveProperty("services");
  });
});
