import { describe, expect, it } from "vitest";
import { humeurDeLaBande } from "../../../voyage/brigands";
import type { AbstractWorld } from "../../world";
import { grandMonde } from "../grandMondeEssai";
import type { HistoryEvent } from "../simulate";
import { bandeDuLien } from "./bandeAuPresent";
import { conditionsDeLaRegion } from "./bandes";
import { travailEconomie } from "./economie";
import type { BandeSim, WorldSimState } from "./etat";
import { appliquerLesFaits, idDeFait, type FaitQuiPese } from "./faits";
import { depuisInstantane, versInstantane } from "./instantane";
import { travailMigrations } from "./migrations";
import { indexerMonde } from "./monde";
import { avancerDesAnnees, runSimulation } from "./pas";
import { apresLesPertes, demiLien, ouvertureSousPression, presserLesLiens } from "./territoires";

const ANS = 500;
const VILLES = 135;
/** Un pays de 135 villes et 9 États : assez de guerres et de régions, sans le temps d'Anteau. */
const complet = grandMonde();
const reduit = { ...complet, sites: complet.sites.slice(0, VILLES), links: complet.links.slice(0, VILLES - 1), regions: complet.regions!.slice(0, VILLES / 5) };
const monde0 = (seed: number): AbstractWorld => ({ ...reduit, seed });

/** Les années de région où l'État vient de perdre une guerre, les autres, et ce qui y est né. */
const naissances = { vaincus: { ans: 0, nees: 0 }, ailleurs: { ans: 0, nees: 0 } };
const monde = indexerMonde(monde0(1));
const vingt = Array.from({ length: 20 }, (_, k) =>
  runSimulation(monde0(k + 1), {
    years: ANS,
    onYear: (state, year) => {
      const nees = new Set((state.bandes ?? []).filter((b) => b.naissance === year).map((b) => monde.region[b.origine]!));
      monde.regionVilles.forEach((villes, r) => {
        const vaincue = villes.some((i) => {
          const e = state.politique.maitre[i]!;
          const quand = e >= 0 ? state.guerres.defaiteEn[e] : null;
          return state.sites[i]!.founded && quand !== null && quand !== undefined && year - quand <= 5;
        });
        const ou = vaincue ? naissances.vaincus : naissances.ailleurs;
        ou.ans += 1;
        if (nees.has(r)) ou.nees += 1;
      });
    },
  })
);
const events = (r: (typeof vingt)[number]): HistoryEvent[] => r.journal;
type Bande = Extract<HistoryEvent, { kind: "band" }>;
const bandesDe = (r: (typeof vingt)[number]) => events(r).filter((e): e is Bande => e.kind === "band");

const world = monde0(1);
const lue = (): WorldSimState => depuisInstantane(versInstantane(vingt[0]!.state));
/** Une bande posée sur le premier lien de terre du monde. */
function poser(state: WorldSimState, plus: Partial<BandeSim> = {}): BandeSim {
  const origine = monde.siteIds.findIndex((_, i) => state.sites[i]!.founded && monde.voisins[i]!.some((j, v) => state.sites[j]!.founded && monde.voisinsMer[i]![v] !== 1));
  const v = monde.voisins[origine]!.findIndex((j, k) => state.sites[j]!.founded && monde.voisinsMer[origine]![k] !== 1);
  const b: BandeSim = { id: `bande:${state.year}:${monde.siteIds[origine]}`, genre: "brigands", naissance: state.year, cause: "famine", because: [], origine, etat: null, liens: [monde.voisins[origine]![v]!], effectif: 40, effectifMax: 40, butin: 0, graine: 77, sansContrat: 0, chefs: 0, ...plus };
  state.bandes = [b];
  return b;
}

describe("la couche des bandes (V4-216, spec §13.4)", () => {
  it("naît, vit et finit, à graine égale de la même façon", () => {
    const toutes = vingt.flatMap((r) => bandesDe(r));
    expect(toutes.length).toBeGreaterThan(20);
    expect(new Set(toutes.map((b) => b.end)).size).toBeGreaterThan(2);
    expect(bandesDe(runSimulation(monde0(3), { years: ANS }))).toEqual(bandesDe(vingt[2]!));
  });

  it("naît plus souvent dans les régions des vaincus qu'ailleurs", () => {
    const { vaincus, ailleurs } = naissances;
    expect(vaincus.nees).toBeGreaterThan(5);
    expect(vaincus.nees / vaincus.ans).toBeGreaterThan((1.5 * ailleurs.nees) / ailleurs.ans);
  });

  it("chaque bande a une cause, un territoire, et au moins vingt personnes à son plus fort", () => {
    for (const r of vingt) {
      for (const event of r.journal) {
        if (event.kind !== "band") continue;
        expect(["licenciement", "famine", "route_mal_gardee", "ruine"]).toContain(event.cause?.kind);
        expect(event.linkedSiteIds.length).toBeGreaterThan(0);
        expect(event.size).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it("hors de ses conditions, jamais : sans paix récente, ni famine, ni ruine, ni route à prendre, la région n'en a aucune", () => {
    const s = lue();
    s.guerres.defaiteEn.fill(null);
    for (const x of s.guerres.dernierePaix) x.fill(null);
    s.recoltes.famineDebut.fill(null);
    s.population.ruinee.fill(null);
    const eco = travailEconomie(s, monde);
    eco.volume.fill(0);
    const c = { monde, eco, migrations: travailMigrations(monde, 1) };
    for (let r = 0; r < monde.regionVilles.length; r++) expect(conditionsDeLaRegion(s, s.year, r, c)).toEqual([]);
    // Une seule famine suffit, là où elle est.
    const i = s.sites.findIndex((x) => x.founded);
    s.recoltes.famineDebut[i] = s.year;
    expect(conditionsDeLaRegion(s, s.year, monde.region[i]!, c).map((x) => x.cause)).toEqual(["famine"]);
  });

  it("ne ferme jamais un lien : au pire, sept dixièmes restent", () => {
    expect(ouvertureSousPression(10_000, 5)).toBeCloseTo(0.7);
    expect(ouvertureSousPression(20, 0)).toBeCloseTo(0.7);
    expect(ouvertureSousPression(20, 1e9)).toBeCloseTo(1);
    const s = lue();
    const b = poser(s, { effectif: 5_000 });
    const volume = new Float64Array(monde.voisins.reduce((n, v) => n + v.length, 0)).fill(100);
    const ouverture = new Float64Array(volume.length).fill(1);
    presserLesLiens(s, monde, volume, ouverture);
    expect(ouverture[demiLien(monde, b.origine, b.liens[0]!, false)]).toBeCloseTo(0.7);
    expect(Math.min(...ouverture)).toBeGreaterThanOrEqual(0.7 - 1e-9);
  });

  it("passe par l'instantané sans rien perdre, et une histoire d'avant ce ticket reste lisible", () => {
    const s = lue();
    poser(s);
    expect(depuisInstantane(versInstantane(s)).bandes).toEqual(s.bandes);
    const ancien = versInstantane(s);
    delete (ancien.etat as { bandes?: unknown }).bandes;
    expect(depuisInstantane(ancien).bandes).toBeUndefined();
  });
});

describe("la bande au présent", () => {
  it("deux rencontres sur son territoire sont la même bande : même chef, même repaire, même humeur", () => {
    const s = lue();
    const b = poser(s);
    const [a, z] = [monde.siteIds[b.origine]!, monde.siteIds[b.liens[0]!]!];
    const aller = bandeDuLien(world, monde, s, a, z, false)!;
    const retour = bandeDuLien(world, monde, s, z, a, false)!;
    expect(retour).toEqual(aller);
    expect(aller).toMatchObject({ id: b.id, effectif: 40, graine: 77 });
    expect(new Set(aller.chefs).size).toBe(3);
    expect(humeurDeLaBande(aller.graine, null)).toEqual(humeurDeLaBande(retour.graine, null));
    expect(bandeDuLien(world, monde, s, a, z, true)).toBeNull();
  });

  it("le chef tombé et la moitié des siens avec lui : plus faible, ou dispersée, l'année d'après", () => {
    const touchee = (morts: number, chefs?: number): FaitQuiPese => ({ id: idDeFait("bande_touchee", 0, "b"), genre: "bande_touchee", annee: 0, saison: 0, bande: "", force: morts, source: "personnage", ...(chefs ? { chefs } : {}) });
    const apres = (effectif: number) => {
      const s = lue();
      const b = poser(s, { effectif, effectifMax: effectif });
      const suites: HistoryEvent[] = [];
      appliquerLesFaits(s, s.year, [{ ...touchee(effectif / 2, 1), annee: s.year, bande: b.id }], monde, (e) => suites.push(e));
      return { bande: s.bandes!.find((x) => x.id === b.id) ?? null, events: suites };
    };
    expect(apresLesPertes(80, 40, 1)).toBe(20);
    expect(apres(80).bande).toMatchObject({ effectif: 20, chefs: 1 });
    const finie = apres(30);
    expect(finie.bande).toBeNull();
    expect(finie.events[0]).toMatchObject({ kind: "band", end: "personnage" });
    // Et l'histoire continue sans elle.
    const s = lue();
    poser(s, { effectif: 30 });
    expect(avancerDesAnnees(s, world, 1).state.year).toBe(s.year + 1);
  });
});
