import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import { grandMonde } from "../grandMondeEssai";
import { rattraper } from "../rattrapage";
import { vivreLAbsence } from "../absence";
import { appliquerLesFaits, cumuler, FAITS_MAX, faitsEnAttente, idDeFait, zFaitsQuiPesent, type FaitQuiPese } from "./faits";
import { depuisInstantane, versInstantane } from "./instantane";
import { chaineDesCauses, idOf, indexDuJournal, type Cause } from "./journal";
import { indexerMonde } from "./monde";
import { avancerDesAnnees, avancerDUnAn, runSimulation } from "./pas";
import type { WorldSimState } from "./etat";

const present = depuisInstantane(versInstantane(runSimulation(MONDE_ESSAI, { years: 300, instantane: true }).instantane!));
const AN = present.year;
const monde = indexerMonde(MONDE_ESSAI);
const VILLE = "v-hornver";
const i = monde.siteIds.indexOf(VILLE);
const fait = (genre: FaitQuiPese["genre"], force: number, plus: Partial<FaitQuiPese> = {}): FaitQuiPese => ({ id: idDeFait(genre, plus.annee ?? AN, plus.etat ?? plus.ville ?? VILLE), genre, annee: AN, saison: 1, force, source: "personnage", ...(plus.etat ? {} : { ville: VILLE }), ...plus });
const appliquer = (faits: FaitQuiPese[], depart: WorldSimState = present, ville?: number) => {
  const state = structuredClone(depart);
  const journal: { id: string; cause?: Cause }[] = [];
  const effets = appliquerLesFaits(state, AN, faits, monde, (e, cause) => journal.push({ id: idOf(e), ...(cause ? { cause } : {}) }), ville);
  return { state, journal, effets };
};

describe("la liste des faits qui pèsent (V4-220)", () => {
  it("réunit deux faits de même identifiant : l'argent s'ajoute, deux greniers se composent, une mort reste une mort", () => {
    const deux = (genre: FaitQuiPese["genre"], a: number, b: number) => cumuler([fait(genre, a)], fait(genre, b))[0]!.force;
    expect(deux("richesse_deplacee", 300, -100)).toBe(200);
    expect(deux("reserves_detruites", 0.5, 0.5)).toBe(0.75);
    expect(deux("mort_de_notable", 0.05, 0.15)).toBe(0.15);
  });

  it("garde deux cents faits, et laisse tomber les plus légers", () => {
    let liste: FaitQuiPese[] = [fait("mort_de_notable", 0.15, { etat: "s-grania", rang: "souverain" })];
    for (let k = 0; k < FAITS_MAX + 20; k++) liste = cumuler(liste, fait("richesse_deplacee", k + 1, { ville: `v-${k}` }));
    expect(liste).toHaveLength(FAITS_MAX);
    expect(liste.some((f) => f.genre === "mort_de_notable")).toBe(true);
    expect(liste.some((f) => f.ville === "v-0")).toBe(false);
    expect(zFaitsQuiPesent.safeParse(liste).success).toBe(true);
  });

  it("jette les faits des années déjà vécues", () => {
    expect(faitsEnAttente([fait("reserves_detruites", 0.5, { annee: AN - 1 }), fait("reserves_detruites", 0.5)], AN - 1)).toHaveLength(1);
  });
});

describe("appliquer les faits à l'histoire (§13.8)", () => {
  it("un choc de prospérité de −30 cumulé sur l'année baisse la richesse de 3 %", () => {
    const { state } = appliquer([fait("choc_de_regime", -30, { agregat: "prosperity" })]);
    expect(state.economie.richesse[i]).toBeCloseTo(present.economie.richesse[i]! * 0.97, 9);
    expect(appliquer([fait("choc_de_regime", -9, { agregat: "prosperity" })]).state).toEqual(present);
  });

  it("un choc de stabilité touche l'État au prorata de la ville", () => {
    const e = present.politique.maitre[i]!;
    const total = present.population.pop.reduce((n, p, k) => n + (present.politique.maitre[k] === e ? p : 0), 0);
    const { state } = appliquer([fait("choc_de_regime", -20, { agregat: "stability", source: "vie_du_monde" })]);
    expect(state.states[e]!.stabilite).toBeCloseTo(present.states[e]!.stabilite - (0.2 * present.population.pop[i]!) / total, 9);
  });

  it("V5-41 : une catastrophe tue sa part de la ville une seule fois, avec ou sans rattrapage, et ruine à moitié", () => {
    const f = fait("catastrophe", 0.7, { titre: "Le feu s'abat sur Hornver : 700 morts" });
    const pop = (x: WorldSimState) => x.population.pop[i]!;
    const [sans, avec] = [avancerDUnAn(present, MONDE_ESSAI, AN), avancerDUnAn(present, MONDE_ESSAI, AN, [f])];
    expect(pop(avec.state) / pop(sans.state)).toBeGreaterThan(0.25);
    expect(pop(avec.state) / pop(sans.state)).toBeLessThan(0.45);
    expect(appliquer([f]).state.economie.richesse[i]).toBeCloseTo(present.economie.richesse[i]! * 0.65, 9);
    expect(avec.events.some((e) => e.kind === "played_fact" && e.fact === "catastrophe")).toBe(true);
    // La ville rattrapée à l'été l'a déjà vécue ; le pas annuel ne la tue pas une seconde fois.
    const r = rattraper({ instantane: versInstantane(present), world: MONDE_ESSAI, siteId: VILLE, jusqua: { annee: AN, saison: 2 }, graineDePartie: 0, faits: [f] });
    const milieu = depuisInstantane(r.instantane);
    expect(pop(milieu)).toBeLessThan(pop(present) * 0.35);
    expect(pop(avancerDUnAn(milieu, MONDE_ESSAI, AN, [f]).state)).toBeGreaterThan(pop(milieu) * 0.8);
  });

  it("l'argent change la richesse d'un cinquième au plus, et rien sous 1 % de l'année", () => {
    const an = present.population.pop[i]! * 50;
    const richesse = (po: number) => appliquer([fait("richesse_deplacee", po)]).state.economie.richesse[i]! / present.economie.richesse[i]!;
    expect(richesse(an * 0.1)).toBeCloseTo(1.1, 9);
    expect(richesse(an * -9)).toBeCloseTo(0.8, 9);
    expect(richesse(an * 0.009)).toBe(1);
  });

  it("jette sans erreur un fait sur une ville inconnue, une ruine ou un État tombé, et ce que l'histoire ne suit pas encore", () => {
    const ruine = structuredClone(present);
    ruine.sites[i]!.founded = false;
    expect(appliquer([fait("reserves_detruites", 0.5)], ruine).state).toEqual(ruine);
    const r = appliquer([fait("reserves_detruites", 0.5, { ville: "v-nulle" }), fait("mort_de_notable", 0.15, { etat: "s-nul", rang: "souverain" }), fait("bande_touchee", 12, { bande: "b" })]);
    expect(r.state).toEqual(present);
    expect(r.journal).toEqual([]);
  });

  it("des captifs délivrés rejoignent la population libre, sans jamais passer sous zéro ; sans personne à délivrer, rien (V4-219)", () => {
    const tenue = (part: number) => {
      const s = structuredClone(present);
      s.servitude!.asservis[i] = part;
      return s;
    };
    const pop = present.population.pop[i]!;
    const apres = (part: number, gens: number) => appliquer([fait("captifs_liberes", gens)], tenue(part));
    expect(apres(0.2, 12).state.servitude!.asservis[i]).toBeCloseTo(0.2 - 12 / pop, 9);
    expect(apres(0.2, 12).state.population.pop[i]).toBe(pop);
    expect(apres(0.001, pop).state.servitude!.asservis[i]).toBe(0);
    expect(apres(0, 12).journal).toEqual([]);
  });

  it("une charge prise entre au journal et ne change rien d'autre ; une maison, l'histoire n'en sait rien (V4-293)", () => {
    const charge = appliquer([fait("fonction_prise", 1), fait("fondation", 3), fait("decision_publique", 1)]);
    expect(charge.state).toEqual(present);
    expect(charge.journal).toHaveLength(3);
    expect(appliquer([fait("fonction_perdue", 0), fait("fondation", 2)]).journal).toEqual([]);
  });

  it("chaque fait appliqué entre au journal avec sa cause", () => {
    const { journal } = appliquer([fait("reserves_detruites", 0.5), fait("choc_de_regime", -30, { agregat: "prosperity", source: "vie_du_monde" })]);
    expect(journal).toEqual([
      { id: `choc_de_regime:${AN}:${VILLE}`, cause: { kind: "vie_du_monde", because: [] } },
      { id: `reserves_detruites:${AN}:${VILLE}`, cause: { kind: "personnage", because: [] } },
    ]);
  });
});

describe("le pas annuel avec les faits de la partie", () => {
  it("sans fait, ou avec les faits d'une autre année, le monde est le même qu'avant", () => {
    const sans = avancerDUnAn(present, MONDE_ESSAI, AN);
    expect(avancerDUnAn(present, MONDE_ESSAI, AN, [])).toEqual(sans);
    expect(avancerDUnAn(present, MONDE_ESSAI, AN, [fait("reserves_detruites", 1, { annee: AN - 1 })])).toEqual(sans);
  });

  it("les mêmes faits, dans n'importe quel ordre, donnent le même monde", () => {
    const faits = [fait("reserves_detruites", 0.7), fait("mort_de_notable", 0.15, { etat: "s-grania", rang: "souverain" }), fait("richesse_deplacee", 500_000), fait("fleau_porte", 0.2)];
    const a = avancerDUnAn(present, MONDE_ESSAI, AN, faits);
    expect(avancerDUnAn(present, MONDE_ESSAI, AN, [...faits].reverse())).toEqual(a);
    expect(a.state).not.toEqual(avancerDUnAn(present, MONDE_ESSAI, AN).state);
  });

  it("le personnage tue un souverain : une succession, une seule, avec sa cause au journal", () => {
    const f = fait("mort_de_notable", 0.15, { etat: "s-grania", rang: "souverain" });
    const calme = structuredClone(present);
    const etat = calme.states.find((s) => s.id === "s-grania")!;
    etat.reignEnd = AN + 20;
    const { state, events } = avancerDUnAn(calme, MONDE_ESSAI, AN, [f]);
    const morts = events.filter((e) => e.kind === "ruler_death" && e.stateId === "s-grania");
    expect(morts).toHaveLength(1);
    expect(morts[0]!.cause).toEqual({ kind: "personnage", because: [f.id] });
    expect(chaineDesCauses(indexDuJournal(events), idOf(morts[0]!)).map((m) => m.id)).toEqual([idOf(morts[0]!), f.id]);
    const apres = state.states.find((s) => s.id === "s-grania")!;
    expect(apres.reignOrdinal).toBe(etat.reignOrdinal + 1);
    expect(apres.stabilite).toBeLessThan(avancerDUnAn(calme, MONDE_ESSAI, AN).state.states.find((s) => s.id === "s-grania")!.stabilite);
  });

  it("des greniers brûlés affament la ville quand la récolte est faible, et la famine le sait", () => {
    // Une ville qui vit au-dessus de ce que sa terre donne : seuls ses greniers la nourrissent.
    const grand = grandMonde();
    const depart = depuisInstantane(versInstantane(runSimulation(grand, { years: 300, instantane: true }).instantane!));
    const m = indexerMonde(grand);
    const sans = avancerDUnAn(depart, grand, depart.year).state;
    const trouvee = m.siteIds.some((id, k) => {
      if (!depart.sites[k]!.founded || depart.recoltes.famineDebut[k] !== null || sans.recoltes.famineDebut[k] !== null || sans.recoltes.indice[k]! >= 1) return false;
      const f: FaitQuiPese = { ...fait("reserves_detruites", 1, { ville: id }), id: idDeFait("reserves_detruites", depart.year, id), annee: depart.year };
      const avec = avancerDUnAn(depart, grand, depart.year, [f]).state;
      return avec.recoltes.famineDebut[k] === depart.year && avec.recoltes.regionFamineBecause[m.region[k]!]!.includes(f.id);
    });
    expect(trouvee).toBe(true);
  }, 60_000);

  it("un fléau porté naît dans la ville, avec le personnage pour cause", () => {
    const sain = structuredClone(present);
    sain.catastrophes.maladeJusqua[i] = null;
    sain.catastrophes.immuniseJusqua[i] = null;
    const { state } = avancerDUnAn(sain, MONDE_ESSAI, AN, [fait("fleau_porte", 0.2)]);
    expect(state.catastrophes.epidemies.some((e) => e.origine === i && e.cause === "personnage" && e.fait === `fleau_porte:${AN}:${VILLE}`)).toBe(true);
    expect(state.population.pop[i]!).toBeLessThan(avancerDUnAn(sain, MONDE_ESSAI, AN).state.population.pop[i]!);
  });
});

describe("le rattrapage d'une ville et ses faits locaux", () => {
  const instantane = versInstantane(present);
  const vivre = (faits: FaitQuiPese[], depuis = instantane, saison = 2) => rattraper({ instantane: depuis, world: MONDE_ESSAI, siteId: VILLE, jusqua: { annee: AN, saison }, graineDePartie: 0, faits });

  it("vit ceux de la ville seule, et le pas annuel ne les refait pas", () => {
    const f = fait("richesse_deplacee", present.population.pop[i]! * 5);
    const r = vivre([f, fait("richesse_deplacee", 9_000_000, { ville: "v-berton" }), fait("mort_de_notable", 0.15, { etat: "s-grania", rang: "souverain" })]);
    const etat = depuisInstantane(r.instantane);
    expect(etat.economie.richesse[i]! / present.economie.richesse[i]!).toBeCloseTo(1.1, 1);
    expect(etat.economie.richesse[monde.siteIds.indexOf("v-berton")]).toBe(present.economie.richesse[monde.siteIds.indexOf("v-berton")]);
    expect(r.events.filter((e) => e.kind === "played_fact")).toHaveLength(1);
    // Le même fait revient au rattrapage suivant, puis au pas annuel : compté une seule fois.
    expect(vivre([f], r.instantane, 3).events.filter((e) => e.kind === "played_fact")).toHaveLength(0);
    const an = avancerDUnAn(etat, MONDE_ESSAI, AN, [f]);
    expect(an.events.filter((e) => e.kind === "played_fact")).toHaveLength(0);
    expect(an.state.rattrapage?.faits).toBeUndefined();
  });

  it("ne compte que ce qui s'est ajouté depuis", () => {
    const an = present.population.pop[i]! * 50;
    const r = vivre([fait("richesse_deplacee", an * 0.05)]);
    const avant = depuisInstantane(r.instantane);
    const { state } = appliquer([fait("richesse_deplacee", an * 0.12)], avant);
    expect(state.economie.richesse[i]! / avant.economie.richesse[i]!).toBeCloseTo(1.07, 2);
  });

  it("sans fait, le rattrapage est celui d'avant", () => {
    expect(vivre([])).toEqual(rattraper({ instantane, world: MONDE_ESSAI, siteId: VILLE, jusqua: { annee: AN, saison: 2 }, graineDePartie: 0 }));
  });

  it("le fléau porté frappe pendant le rattrapage", () => {
    const sain = structuredClone(present);
    sain.catastrophes.maladeJusqua[i] = null;
    sain.catastrophes.immuniseJusqua[i] = null;
    const r = vivre([fait("fleau_porte", 0.2)], versInstantane(sain));
    expect(r.changements.malade).toBe(true);
    expect(r.changements.fleaux.some((x) => x.genre === "epidemic")).toBe(true);
  });
});

describe("la frise et le budget", () => {
  it("raconte les greniers et les hauts faits, pas l'argent ni la mort d'un souverain (son avènement la dit)", () => {
    const faits = [fait("reserves_detruites", 0.6), fait("haut_fait", 12, { titre: "Ysolde a déjoué un complot" }), fait("richesse_deplacee", 9_000_000), fait("mort_de_notable", 0.15, { etat: "s-grania", rang: "souverain", titre: "Mort de la reine" })];
    const r = vivreLAbsence({ world: MONDE_ESSAI, instantane: versInstantane(present), jusquA: AN + 1, graineDePartie: 0, faits, ici: { etat: null, villesConnuesProches: new Set([VILLE]) } });
    const entrees = r.entrees.filter((e) => faits.some((f) => e.id === `history:${f.id}`));
    expect(entrees.map((e) => e.title).sort()).toEqual(["Des greniers de Hornver partent en fumée", "Ysolde a déjoué un complot"]);
    expect(entrees.every((e) => e.visibility.level === "public")).toBe(true);
  });

  it("deux cents faits s'appliquent vite : la borne est large, le budget (0,5 ms) se lit au banc", () => {
    const faits = Array.from({ length: 200 }, (_, k) => fait("richesse_deplacee", 1_000_000 + k, { id: `richesse_deplacee:${AN}:${k}` }));
    const etat = structuredClone(present);
    const t = performance.now();
    for (let k = 0; k < 20; k++) appliquerLesFaits(etat, AN, faits, monde, () => undefined);
    expect((performance.now() - t) / 20).toBeLessThan(5);
  });

  it("cent ans de faits chaque année gardent un monde sain", () => {
    const faits = Array.from({ length: 100 }, (_, k) => AN + k).flatMap((annee) => [
      fait("richesse_deplacee", annee % 2 ? 9_000_000 : -9_000_000, { annee }),
      fait("reserves_detruites", 0.8, { annee, ville: "v-ostral" }),
      fait("choc_de_regime", -100, { annee, agregat: "stability", source: "vie_du_monde" }),
      fait("mort_de_notable", 0.15, { annee, etat: "s-vriia", rang: "souverain" }),
      fait("fleau_porte", 0.4, { annee, ville: "v-berton" }),
    ]);
    const { state } = avancerDesAnnees(present, MONDE_ESSAI, 100, faits);
    expect(state.states.every((s) => s.stabilite >= 0 && s.stabilite <= 1)).toBe(true);
    for (const liste of [state.population.pop, state.recoltes.stock, state.economie.richesse]) expect(liste.every((x) => Number.isFinite(x) && x >= 0)).toBe(true);
    expect(depuisInstantane(versInstantane(state)).year).toBe(AN + 100);
  });

  it("dix ans d'un coup ou un par un, avec un fait à la troisième année", () => {
    const faits = [fait("reserves_detruites", 0.8, { annee: AN + 2 })];
    let pas = present;
    for (let k = 0; k < 5; k++) pas = avancerDUnAn(pas, MONDE_ESSAI, AN + k, faits).state;
    expect(avancerDesAnnees(present, MONDE_ESSAI, 5, faits).state).toEqual(pas);
  });
});
