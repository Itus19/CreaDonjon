import { describe, expect, it } from "vitest";
import { statutDeLaGuilde, type CranDeGuilde, type EtatDeLaGuilde } from "../../guilde";
import { VALEURS } from "../../valeurs";
import { CLES_D_INSTITUTIONS } from "../../societe";
import { grandMonde } from "../grandMondeEssai";
import type { HistoryEvent } from "../simulate";
import { societeDuResume } from "../present";
import { zHistorySummary } from "../../../schemas/blocks/historySummary";
import { corpsDuPresent } from "./corps";
import type { BandeSim } from "./etat";
import { guildeDeLAnnee, panneauCache, statutDansLEtat, stepGuilde } from "./guilde";
import { idOf, type Cause, type SimEvent } from "./journal";
import { diplomatieInitiale } from "./pactes";
import { avancerDesAnnees, runSimulation } from "./pas";
import { resumeDeLHistoire } from "./resume";
import { societeDeLaVille, travailSociete } from "./societe";

const MAISON = CLES_D_INSTITUTIONS.indexOf("adventurers_hall");
const LONG = { timeout: 60_000 };
const route = grandMonde();
const nu = { ...route, links: [...route.links, ...route.sites.slice(12).map((site, k) => ({ a: route.sites[k]!.id, b: site.id, distanceKm: 40, kind: "road" as const }))] };
const vivant = { ...nu, diplomatie: "alive" as const, politique: "alive" as const };
const base = runSimulation(nu, { years: 50 });

const etat = (de: Partial<EtatDeLaGuilde> = {}, hautes: string[] = []): EtatDeLaGuilde => ({
  pouvoirs: "two", emprise: 0, forme: "lineages", armeeDeMetier: false, chassee: false,
  valeurs: VALEURS.map((v) => (hautes.includes(v) ? 90 : 0)), ...de,
});

describe("statutDeLaGuilde (§11.2) : la première ligne vraie l'emporte", () => {
  it.each<[string, EtatDeLaGuilde, string]>([
    ["un pouvoir qui l'a brisée", etat({ chassee: true, forme: "merchant" }), "banned"],
    ["une emprise qui mobilise", etat({ emprise: 1 }), "banned"],
    ["une seule main et une armée de métier", etat({ pouvoirs: "one", armeeDeMetier: true }), "banned"],
    ["une seule main et des castes", etat({ pouvoirs: "one", forme: "castes" }), "banned"],
    ["une armée de métier, mais plusieurs mains", etat({ armeeDeMetier: true }), "tolerated"],
    ["une société marchande", etat({ forme: "merchant" }), "chartered"],
    ["la loi tenue haut", etat({}, ["law"]), "chartered"],
    ["rien de tout cela", etat(), "tolerated"],
    ["un monde qui ne lit pas ses régimes", etat({ pouvoirs: null, armeeDeMetier: true }), "tolerated"],
  ])("%s", (_, e, attendu) => expect(statutDeLaGuilde(e)).toBe(attendu));
});

/** Trois villes voisines de deux États, chacune sa maison forte et ancienne. */
function essai(guilde: CranDeGuilde = "everywhere") {
  const state = structuredClone(base.state);
  const monde = { ...base.monde, guilde };
  state.diplomatie = diplomatieInitiale();
  state.year = state.startYear + 1000;
  state.bandes = [];
  state.regimes = undefined;
  const x = monde.siteIds.findIndex((_, i) => state.sites[i]!.founded && monde.voisins[i]!.filter((j) => state.sites[j]!.founded).length >= 2);
  const villes = [x, ...monde.voisins[x]!.filter((j) => state.sites[j]!.founded).slice(0, 2)] as [number, number, number];
  const [a, b] = state.states.flatMap((s, e) => (s.founded && s.mort === null ? [e] : [])) as [number, number];
  [state.politique.maitre[villes[0]], state.politique.maitre[villes[1]], state.politique.maitre[villes[2]]] = [a, a, b];
  for (const e of [a, b]) state.economie.tresor[e] = 1;
  state.societe = { villes: monde.siteIds.map(() => []) };
  villes.forEach((i, q) => state.societe!.villes[i]!.push([MAISON, 0.8, state.year - 100 - q, 3]));
  const vus: { event: HistoryEvent; cause?: Cause }[] = [];
  const journal: SimEvent[] = [];
  const passer = (annees = 5, ecrit: SimEvent[] = []) => {
    for (let k = 0; k < annees; k++) {
      const t = { ...travailSociete(monde), debutDuJournal: journal.length };
      if (k === 0) journal.push(...ecrit);
      const year = ++state.year;
      stepGuilde(state, year, monde, t, journal, guildeDeLAnnee(state, monde, year), (event, cause) => {
        vus.push({ event, ...(cause ? { cause } : {}) });
        journal.push({ ...event, importance: 1, ...(cause ? { cause } : {}) } as SimEvent);
      });
    }
  };
  const bande = (i: number): BandeSim => ({ id: `bande:${i}`, genre: "brigands", naissance: state.year, cause: "famine", because: [], origine: i, etat: null, liens: [], effectif: 40, effectifMax: 40, butin: 0, graine: 1, sansContrat: 0, chefs: 0 });
  const chasser = (e: number): SimEvent => ({ kind: "contest", year: state.year + 1, stateId: state.states[e]!.id, group: "institution:adventurers_hall", outcome: "repressed", importance: 1 }) as unknown as SimEvent;
  const maison = (i: number) => state.societe!.villes[i]!.find((m) => m[0] === MAISON);
  return { state, monde, villes, a, b, vus, passer, bande, chasser, maison, corps: () => state.diplomatie!.corps };
}

describe("la guilde de plusieurs villes (V4-352, §11.2 et §11.3)", () => {
  it("trois maisons fortes et anciennes de deux États se donnent un siège, la plus ancienne, et le journal la nomme", () => {
    const m = essai();
    m.passer();
    expect(m.corps()).toMatchObject([{ genre: "adventurers_guild", siege: m.villes[2] }]);
    expect(new Set(m.corps()[0]!.maisons)).toEqual(new Set(m.villes));
    expect(m.vus[0]!.event).toMatchObject({ kind: "body_founded", body: "adventurers_guild" });
    expect(m.vus[0]!.cause).toMatchObject({ kind: "corps", because: [expect.stringContaining("adventurers_hall")] });
    expect(m.corps()[0]!.id).toBe(idOf(m.vus[0]!.event));
  });

  it("à l'échelle d'une ville, sans alliances vivantes, ou trop jeunes, elles restent seules", () => {
    const petite = essai("small");
    petite.passer();
    const seule = essai();
    seule.state.diplomatie = undefined;
    seule.passer();
    const jeune = essai();
    jeune.maison(jeune.villes[0])![2] = jeune.state.year - 3;
    jeune.passer();
    for (const m of [petite, seule, jeune]) expect(m.vus).toEqual([]);
  });

  it("à l'échelle régionale, seuls les pays qui la reconnaissent comptent ; partout, tous sauf ceux qui l'interdisent", () => {
    const m = essai("regional");
    const reconnus = [m.a, m.b].filter((e) => ["state_run", "chartered"].includes(statutDansLEtat(m.state, m.monde, e, m.state.year)));
    m.passer();
    expect(m.corps()).toHaveLength(reconnus.length === 2 ? 1 : 0);
  });

  it("une contestation brisée ferme ses maisons, avec sa cause, et la guilde y perd sa charte ; une génération plus tard, le pays la tolère", () => {
    const m = essai();
    m.passer();
    m.passer(5, [m.chasser(m.a)]);
    const fermees = m.vus.filter((v) => v.event.kind === "institution_ended");
    expect(fermees.map((v) => v.event)).toMatchObject([{ reason: "banned" }, { reason: "banned" }]);
    for (const v of fermees) expect((v.cause as { because: string[] }).because).toHaveLength(1);
    expect(m.maison(m.villes[2])).toBeDefined();
    // V4-355 : il en reste un panneau sous le manteau, là où elle avait sa maison, le temps de l'interdit.
    expect(m.villes.map((i) => panneauCache(m.state, i, "banned"))).toEqual([true, true, false]);
    expect(panneauCache(m.state, m.villes[0], "tolerated")).toBe(false);
    m.state.societe!.villes[m.villes[0]]!.push([MAISON, 0.4, m.state.year, 3]);
    expect(panneauCache(m.state, m.villes[0], "banned")).toBe(false);
    m.state.societe!.villes[m.villes[0]] = [];
    expect(m.vus.at(-1)!.event).toMatchObject({ kind: "body_ended", reason: "charter_withdrawn" });
    expect(m.corps()).toEqual([]);
    expect(statutDansLEtat(m.state, m.monde, m.a, m.state.year)).toBe("banned");
    expect(statutDansLEtat(m.state, m.monde, m.a, m.state.year + 30)).not.toBe("banned");
  });

  it("trois primes dues par des trésors vides, et elle ferme ses livres sans fermer ses portes ; une prime payée en rachète une", () => {
    const prime = (m: ReturnType<typeof essai>) => ({ kind: "band", end: "detruite", year: m.state.year + 1, siteId: m.monde.siteIds[m.villes[0]]!, linkedSiteIds: [], importance: 1 }) as unknown as SimEvent;
    const jouer = (tresors: number[]) => {
      const m = essai();
      m.passer();
      for (const t of tresors) {
        m.state.economie.tresor[m.a] = t;
        m.passer(5, [prime(m)]);
      }
      return m;
    };
    const ruinee = jouer([-2, -2, -2]);
    expect(ruinee.vus.filter((v) => v.event.kind === "body_ended").map((v) => v.event)).toMatchObject([{ reason: "bankrupt" }]);
    expect(ruinee.maison(ruinee.villes[0])).toBeDefined();
    expect(jouer([-2, 1, -2, -2]).corps()).toHaveLength(1);
  });

  it("quand il ne lui reste qu'une maison, la paix la défait", () => {
    const m = essai();
    m.passer();
    m.state.societe!.villes[m.villes[0]] = [];
    m.state.societe!.villes[m.villes[1]] = [];
    m.passer();
    expect(m.vus.at(-1)!.event).toMatchObject({ kind: "body_ended", reason: "peace" });
  });

  it("tant qu'elle a de l'ouvrage, elle ouvre un comptoir dans les bourgs voisins, et le journal dit que c'est elle", () => {
    const m = essai();
    m.passer();
    m.state.population.pop.fill(5_000);
    m.passer(10);
    expect(m.vus.filter((v) => v.event.kind === "institution_founded")).toEqual([]);
    m.state.bandes = m.villes.map(m.bande);
    m.passer(10);
    const nes = m.vus.filter((v) => v.event.kind === "institution_founded");
    expect(nes.length).toBeGreaterThan(0);
    for (const v of nes) {
      expect(v.event).toMatchObject({ origin: "branch" });
      expect(v.cause).toMatchObject({ because: [m.corps()[0]!.id] });
    }
  });

  it("baisser le réglage la cache sans la défaire, le remonter la rend", () => {
    const m = essai();
    m.passer();
    const voir = (guilde: CranDeGuilde) => corpsDuPresent(m.state, { ...m.monde, guilde }, (id) => id) ?? [];
    expect(voir("everywhere")).toHaveLength(1);
    expect(voir("small")).toEqual([]);
    expect(m.corps()).toHaveLength(1);
  });

  it("la ville d'aujourd'hui dit ce que son État fait de sa maison", () => {
    const m = essai();
    expect(societeDeLaVille(m.state, m.monde, m.villes[0], false, "chartered").institutions[0]).toMatchObject({ key: "adventurers_hall", status: "chartered" });
    expect(societeDeLaVille(m.state, m.monde, m.villes[0], false).institutions[0]).not.toHaveProperty("status");
  });
});

describe("dans une longue histoire", () => {
  const w = { ...vivant, guilde: "everywhere" as const };
  it("le résumé garde le statut de chaque maison, et se relit", LONG, () => {
    const s = runSimulation(w, { years: 400 });
    const resume = zHistorySummary.parse(JSON.parse(JSON.stringify(resumeDeLHistoire(s, w, { globalAnomalyC: 0, centuryTrendC: 0 }))));
    const maisons = (resume.present?.societies ?? []).flatMap(([id]) => societeDuResume(resume, id)!.institutions.filter((x) => x.key === "adventurers_hall"));
    expect(maisons.length).toBeGreaterThan(0);
    for (const x of maisons) expect(x.status).toBeDefined();
  });

  it("dix pas d'un an donnent le même monde que dix ans d'un coup, et chaque naissance et chaque fin a sa cause", LONG, () => {
    const s = runSimulation(w, { years: 400, instantane: true });
    let pas = s.instantane!;
    for (let k = 0; k < 10; k++) pas = avancerDesAnnees(pas, w, 1).state;
    expect(pas).toEqual(avancerDesAnnees(s.instantane!, w, 10).state);
    const siens = s.journal.filter((e) => (e.kind === "institution_founded" || e.kind === "institution_ended") && e.institution === "adventurers_hall");
    expect(siens.length).toBeGreaterThan(0);
    for (const e of siens) expect(e.cause, JSON.stringify(e)).toBeDefined();
  });

  it("sans réglage, ou au mercenariat, un monde aux alliances et au pouvoir vivants reste le même à l'octet près", LONG, () => {
    const sans = runSimulation(vivant, { years: 300 });
    const avec = runSimulation({ ...vivant, guilde: "mercenary" }, { years: 300 });
    expect(JSON.stringify([avec.journal, avec.state])).toBe(JSON.stringify([sans.journal, sans.state]));
  });
});
