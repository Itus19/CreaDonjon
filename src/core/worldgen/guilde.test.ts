import { describe, expect, it } from "vitest";
import { reponseDeLaVille } from "../threats/threats";
import { formeDeLaMaison, maisonPermise } from "./guilde";
import { grandMonde } from "./history/grandMondeEssai";
import { evenementDeBande } from "./history/sim/territoires";
import type { BandeSim, WorldSimState } from "./history/sim/etat";
import { idOf, type SimEvent } from "./history/sim/journal";
import { avancerDesAnnees, runSimulation } from "./history/sim/pas";
import { societeDeLaVille, stepSociete, travailSociete } from "./history/sim/societe";
import { CLES_D_INSTITUTIONS, INSTITUTIONS_MAX } from "./societe";
import { phraseDeLaSociete } from "./societeEnVille";
import type { CranDeGuilde } from "./guilde";

const MAISON = CLES_D_INSTITUTIONS.indexOf("adventurers_hall");

describe("la maison d'aventure (V4-352, specs/societes.md §11)", () => {
  const nu = grandMonde();
  const monde = (guilde?: CranDeGuilde) => ({ ...nu, ...(guilde ? { guilde } : {}) });
  const sans = runSimulation(monde(), { years: 600 });
  const avec = runSimulation(monde("everywhere"), { years: 600 });
  const i = sans.state.sites.findIndex((s) => s.founded);
  const site = sans.monde.siteIds[i]!;

  const bande = (naissance: number): BandeSim => ({ id: `bande:${naissance}:${site}`, genre: "brigands", naissance, cause: "famine", because: [], origine: i, etat: null, liens: [], effectif: 40, effectifMax: 40, butin: 0, graine: 1, sansContrat: 0, chefs: 0 });
  const chassee = (year: number): SimEvent => ({ ...evenementDeBande(bande(year - 3), sans.monde, "detruite", year), importance: 1 }) as SimEvent;

  /** Joue la couche de la société année par année ; `chasses` : les années où une bande est chassée de la ville. */
  function vivre(guilde: CranDeGuilde | undefined, annees: number, chasses: number[], avant?: (s: WorldSimState, debut: number) => void, graine = (y: number) => y) {
    const state = structuredClone(sans.state);
    // Une année lente, et une ville sans autre institution ni misère.
    const debut = state.startYear + 5 * Math.ceil((state.year - state.startYear) / 5);
    state.bandes = [];
    state.societe = { villes: state.sites.map(() => []) };
    state.economie.richesse[i] = 1.2;
    state.recoltes.famineDebut[i] = null;
    avant?.(state, debut);
    const m = { ...sans.monde, ...(guilde ? { guilde } : {}) };
    const ecrits: SimEvent[] = [];
    for (let k = 0; k < annees; k++) {
      const t = travailSociete(m);
      stepSociete(state, debut + k, graine(debut + k), m, t, chasses.includes(k) ? [chassee(debut + k)] : [], (e, cause) => ecrits.push({ ...e, importance: 1, ...(cause ? { cause } : {}) } as SimEvent));
    }
    return { state, debut, m, ici: ecrits.filter((e) => "siteId" in e && e.siteId === site && "institution" in e && e.institution === "adventurers_hall") };
  }
  /** Une graine pour laquelle le panneau reste : la chance vaut une sur deux. */
  const favorable = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((g) => vivre("small", 6, [0, 5], undefined, () => g).ici.length > 0)!;
  const g = () => favorable;

  it("sans réglage, ou réglé sur aucune ou le mercenariat, l'histoire est la même à l'octet près", () => {
    for (const cran of ["none", "mercenary"] as const) {
      const s = runSimulation(monde(cran), { years: 600 });
      expect(JSON.stringify(s.journal)).toBe(JSON.stringify(sans.journal));
      expect(JSON.stringify(s.state)).toBe(JSON.stringify(sans.state));
    }
    expect(sans.state.societe).not.toHaveProperty("primes");
  });

  it("dans une longue histoire, des maisons naissent, chacune d'une bande que le journal nomme, et chaque fin a sa raison", () => {
    const ids = new Set(avec.journal.map((e) => idOf(e)));
    const nees = avec.journal.filter((e) => e.kind === "institution_founded" && e.institution === "adventurers_hall");
    expect(nees.length).toBeGreaterThan(0);
    for (const e of nees) {
      expect(e).toMatchObject({ origin: "bounty", cause: { kind: "institution", facteur: "bounty" } });
      const because = (e.cause as { because: string[] }).because;
      expect(because).toHaveLength(1);
      expect(ids.has(because[0]!), because[0]).toBe(true);
    }
    for (const e of avec.journal) if (e.kind === "institution_ended" && e.institution === "adventurers_hall") expect(["misery", "neglect", "conquest", "ruin"]).toContain(e.reason);
    for (const v of avec.state.societe!.villes) expect(v.length).toBeLessThanOrEqual(INSTITUTIONS_MAX);
  });

  it("la seconde bande chassée en vingt ans laisse un panneau ; une seule, ou deux trop éloignées, non ; partout, une suffit", () => {
    expect(vivre("small", 6, [0, 5], undefined, g).ici).toMatchObject([{ kind: "institution_founded", origin: "bounty" }]);
    expect(vivre("small", 6, [5], undefined, g).ici).toEqual([]);
    expect(vivre("small", 26, [0, 25], undefined, g).ici).toEqual([]);
    expect(vivre("everywhere", 6, [5], undefined, g).ici).toHaveLength(1);
  });

  it("une bande installée depuis dix ans sur ses routes la fait naître, une plus jeune non", () => {
    const avecBande = (age: number) => vivre("small", 1, [], (s, debut) => { s.bandes = [bande(debut - age)]; }, g).ici;
    expect(avecBande(12)).toHaveLength(1);
    expect(avecBande(4)).toEqual([]);
  });

  it("chaque prime la renforce ; deux générations de paix la ferment ; une bande sur les routes la garde ouverte", () => {
    const force = (s: WorldSimState) => s.societe!.villes[i]!.find((x) => x[0] === MAISON)?.[1] ?? 0;
    const poser = (s: WorldSimState, debut: number) => { s.societe!.villes[i] = [[MAISON, 0.4, debut, 3]]; };
    expect(force(vivre("small", 3, [1, 2], poser, g).state)).toBeGreaterThan(force(vivre("small", 3, [], poser, g).state) + 0.15);
    const paix = vivre("small", 80, [], poser, g);
    expect(paix.ici.at(-1)).toMatchObject({ kind: "institution_ended", reason: "neglect" });
    const menacee = vivre("small", 80, [], (s, d) => { poser(s, d); s.bandes = [bande(d - 2)]; }, g);
    expect(force(menacee.state)).toBeGreaterThan(0.4);
  });

  it("baisser le réglage la cache sans la supprimer, le remonter la rend", () => {
    const { state, m } = vivre("small", 1, [], (s, d) => { s.societe!.villes[i] = [[MAISON, 0.4, d, 3]]; }, g);
    const voir = (guilde?: CranDeGuilde) => societeDeLaVille(state, { ...m, guilde }, i, false).institutions.map((x) => x.key);
    expect(voir("none")).toEqual([]);
    expect(voir()).toEqual([]);
    expect(voir("small")).toEqual(["adventurers_hall"]);
  });

  it("dix pas d'un an donnent le même monde que dix ans d'un coup", () => {
    const depart = runSimulation(monde("everywhere"), { years: 120, instantane: true }).instantane!;
    const w = monde("everywhere");
    let pas = depart;
    for (let k = 0; k < 10; k++) pas = avancerDesAnnees(pas, w, 1).state;
    expect(pas.societe).toEqual(avancerDesAnnees(depart, w, 10).state.societe);
  });

  it("un village a un panneau, un bourg un comptoir, une grande ville forte une salle", () => {
    expect(formeDeLaMaison({ population: 400, zone: "bourg" }, 9)).toBe("board");
    expect(formeDeLaMaison({ population: 20_000, zone: "ville" }, 2)).toBe("board");
    expect(formeDeLaMaison({ population: 3_000, zone: "bourg" }, 9)).toBe("counter");
    expect(formeDeLaMaison({ population: 20_000, zone: "ville" }, 5)).toBe("counter");
    expect(formeDeLaMaison({ population: 20_000, zone: "capitale" }, 8)).toBe("hall");
    const societe = { classes: [10, 80, 3, 2, 5], institutions: [{ key: "adventurers_hall" as const, since: 900, force: 8, origin: "bounty" as const }] };
    expect(phraseDeLaSociete(societe, { population: 20_000, zone: "ville" })).toMatch(/grande salle/);
    expect(phraseDeLaSociete(societe, { population: 400, zone: "bourg" })).toMatch(/affiches clouées/);
    expect(maisonPermise(undefined)).toBe(false);
  });

  it("là où elle est forte, la ville répond plus volontiers par une prime", () => {
    const regime = { stability: 20, prosperity: 10, cohesion: 0, legitimacy: 0, corruption: 0, grip: 0 } as Parameters<typeof reponseDeLaVille>[0];
    expect(reponseDeLaVille(regime, [])).toBe("militia");
    expect(reponseDeLaVille(regime, [], 8)).toBe("bounty");
  });
});
