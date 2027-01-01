import { describe, expect, it } from "vitest";
import { zAbstractWorld, type AbstractWorld } from "../world";
import type { TimelineEntry } from "../../schemas/blocks/timeline";
import { MONDE_ESSAI } from "./mondeEssai";
import { grandMonde } from "./grandMondeEssai";
import { simulateHistory } from "./simulate";
import { appliquerLeWiki, cheminsApresLAbsence, fusionnerEntrees, vivreLAbsence, type IciDuPersonnage } from "./absence";
import { compresserInstantane, decompresserInstantane, depuisInstantane, versInstantane } from "./sim/instantane";
import { runSimulation } from "./sim/pas";

const nulle: IciDuPersonnage = { etat: null, villesConnuesProches: new Set() };

/** Le monde d'essai, avec sa guerre imposée toujours en cours au présent. */
const enGuerre: AbstractWorld = { ...MONDE_ESSAI, anchors: [{ ...MONDE_ESSAI.anchors[0]!, endYear: null }] };

function instantaneDe(world: AbstractWorld, years = 300) {
  const chronique = simulateHistory(world, { years, instantane: true });
  return chronique.instantane!;
}

describe("vivreLAbsence (V3.2-196) : l'absence par le pas de l'histoire", () => {
  const present = instantaneDe(MONDE_ESSAI);

  it("est déterministe, et deux parties du même monde ne vivent pas la même suite", () => {
    const a = vivreLAbsence({ world: MONDE_ESSAI, instantane: present, jusquA: 380, graineDePartie: 4, ici: nulle });
    const b = vivreLAbsence({ world: MONDE_ESSAI, instantane: present, jusquA: 380, graineDePartie: 4, ici: nulle });
    expect(a).toEqual(b);
    const c = vivreLAbsence({ world: MONDE_ESSAI, instantane: present, jusquA: 380, graineDePartie: 5, ici: nulle });
    expect(c.events).not.toEqual(a.events);
  });

  it("fait vivre les années de la dernière simulée à la veille du retour, et rien si elles sont déjà passées", () => {
    const r = vivreLAbsence({ world: MONDE_ESSAI, instantane: present, jusquA: 364, graineDePartie: 1, ici: nulle });
    expect(r.annees).toBe(10);
    expect(r.instantane.derniereAnnee).toBe(363);
    expect(r.events.every((e) => e.year >= 354 && e.year <= 363)).toBe(true);
    const rien = vivreLAbsence({ world: MONDE_ESSAI, instantane: r.instantane, jusquA: 364, graineDePartie: 1, ici: nulle });
    expect(rien.annees).toBe(0);
    expect(rien.events).toEqual([]);
  });

  it("la première année d'une absence est celle d'une absence d'un an (l'arrondi de l'instantané ne joue qu'après)", () => {
    const dix = vivreLAbsence({ world: MONDE_ESSAI, instantane: present, jusquA: 364, graineDePartie: 2, ici: nulle });
    const un = vivreLAbsence({ world: MONDE_ESSAI, instantane: present, jusquA: 355, graineDePartie: 2, ici: nulle });
    expect(un.events).toEqual(dix.events.filter((e) => e.year === 354));
    const suite = vivreLAbsence({ world: un.world, instantane: un.instantane, jusquA: 364, graineDePartie: 2, ici: nulle });
    expect(suite.instantane.derniereAnnee).toBe(dix.instantane.derniereAnnee);
  });

  it("finit la guerre de la carte encore en cours, la retient dans le monde, et ne la refinit pas", () => {
    const snap = instantaneDe(enGuerre);
    let vue = false;
    for (let graine = 1; graine < 40 && !vue; graine++) {
      const r = vivreLAbsence({ world: enGuerre, instantane: snap, jusquA: 384, graineDePartie: graine, ici: nulle });
      const fin = r.world.anchors[0]!.endYear;
      if (fin === null) continue;
      vue = true;
      expect(fin).toBeGreaterThanOrEqual(354);
      const entree = r.entrees.find((e) => e.id.startsWith("history:war:349:"));
      expect(entree?.date.end?.year).toBe(fin);
      expect(entree?.title).toBe("Guerre de la Frontière");
      expect(r.guerres.find((g) => g.name === "Guerre de la Frontière")?.fin).toBe(fin);
      const ensuite = vivreLAbsence({ world: r.world, instantane: r.instantane, jusquA: 400, graineDePartie: graine, ici: nulle });
      expect(ensuite.entrees.some((e) => e.id.startsWith("history:war:349:"))).toBe(false);
    }
    expect(vue).toBe(true);
  });

  it("le monde rendu reste valide, garde la population de la carte et une capitale à chaque État", () => {
    for (let graine = 1; graine < 10; graine++) {
      const r = vivreLAbsence({ world: enGuerre, instantane: instantaneDe(enGuerre), jusquA: 404, graineDePartie: graine, ici: nulle });
      expect(zAbstractWorld.safeParse(r.world).success).toBe(true);
      for (const s of r.world.sites) expect(s.mapPopulation).toBe(enGuerre.sites.find((x) => x.id === s.id)!.settlement.population);
      for (const etat of r.world.states) expect(r.world.sites.find((s) => s.id === etat.capitalSiteId)?.stateId).toBe(etat.id);
      for (const m of r.maitres) expect(r.world.sites.find((s) => s.id === m.siteId)?.stateId).toBe(m.vers);
    }
  });

  it("les populations changent et sont rendues pour la narration", () => {
    const r = vivreLAbsence({ world: MONDE_ESSAI, instantane: present, jusquA: 384, graineDePartie: 1, ici: nulle });
    expect(r.populations).toHaveLength(MONDE_ESSAI.sites.length);
    expect(r.populations.some((p) => p.apres !== p.avant)).toBe(true);
    for (const p of r.populations) expect(r.world.sites.find((s) => s.id === p.siteId)?.settlement.population).toBe(p.apres);
  });

  it("une absence de dix ans sur un grand monde : catastrophes, migrations, guerres avec effets, frise triée et visibilité", () => {
    const monde = grandMonde();
    const snap = versInstantane(runSimulation(monde, { years: 300, instantane: true }).instantane!);
    // Sept graines sur huit ont leur guerre en dix ans ; la 4 vit en paix depuis V5-64, comme la 3 depuis V4-87.
    const r = vivreLAbsence({ world: monde, instantane: snap, jusquA: monde.presentYear + 10, graineDePartie: 1, ici: nulle });
    const sortes = new Set(r.events.map((e) => e.kind));
    expect([...sortes].some((k) => ["epidemic", "flood", "fire", "earthquake", "storm", "locusts", "eruption", "famine", "drought"].includes(k))).toBe(true);
    expect(r.populations.some((p) => p.apres !== p.avant)).toBe(true);
    expect(sortes.has("war") || r.guerres.length > 0).toBe(true);
    expect(r.entrees.length).toBeGreaterThan(0);
    expect(r.entrees.length).toBeLessThanOrEqual(30 + r.guerres.length + 20);
    expect(r.entrees.some((e) => e.id.includes("ruler_death"))).toBe(false);
    // Personne nulle part : seul ce qui vaut 8 et plus est public.
    const ici = { etat: monde.states[0]!.id, villesConnuesProches: new Set<string>() };
    const vu = vivreLAbsence({ world: monde, instantane: snap, jusquA: monde.presentYear + 10, graineDePartie: 1, ici });
    const publiques = (es: TimelineEntry[]) => es.filter((e) => e.visibility.level === "public").length;
    expect(publiques(vu.entrees)).toBeGreaterThanOrEqual(publiques(r.entrees));
  });
});

describe("appliquerLeWiki : le wiki l'emporte", () => {
  it("une population et un maître changés à la main remplacent ceux de l'instantané", () => {
    const state = depuisInstantane(instantaneDe(MONDE_ESSAI));
    const i = state.sites.findIndex((s) => s.id === "v-berton");
    appliquerLeWiki(state, { populations: new Map([["v-berton", 12_345]]), maitres: new Map([["v-berton", "s-vriia"]]) });
    expect(state.population.pop[i]).toBe(12_345);
    expect(state.states[state.politique.maitre[i]!]!.id).toBe("s-vriia");
  });

  it("une valeur égale (arrondie) ne change rien", () => {
    const state = depuisInstantane(instantaneDe(MONDE_ESSAI));
    const avant = structuredClone(state);
    const i = state.sites.findIndex((s) => s.id === "v-hornver");
    appliquerLeWiki(state, { populations: new Map([["v-hornver", Math.round(state.population.pop[i]!)]]) });
    expect(state).toEqual(avant);
  });
});

describe("fusionnerEntrees", () => {
  const entree = (id: string, year: number, level: "public" | "gm", title = id): TimelineEntry => ({
    id,
    date: { year, month: null, day: null, precision: "year", end: null, label: null },
    kind: "war",
    title,
    summary: "",
    visibility: { level, scopeId: null },
    scope: "major",
  });

  it("met à jour une entrée existante sans toucher son titre ni la rendre au MJ, et ajoute les nouvelles", () => {
    const existante = entree("w", 360, "public", "Titre du MJ");
    const finie = { ...entree("w", 360, "gm", "Autre"), date: { ...existante.date, end: { year: 365, month: null, day: null } } };
    const r = fusionnerEntrees([existante, entree("a", 300, "gm")], [finie, entree("n", 366, "gm")]);
    expect(r.map((e) => e.id)).toEqual(["a", "w", "n"]);
    expect(r[1]!.title).toBe("Titre du MJ");
    expect(r[1]!.visibility.level).toBe("public");
    expect(r[1]!.date.end?.year).toBe(365);
  });
});

describe("instantané gardé compressé", () => {
  it("se compresse et se relit sans perte", async () => {
    const snap = instantaneDe(MONDE_ESSAI);
    const garde = await compresserInstantane(snap);
    expect(garde.derniereAnnee).toBe(snap.derniereAnnee);
    expect(await decompresserInstantane(garde)).toEqual(snap);
  });

  it("refuse un instantané illisible", async () => {
    await expect(decompresserInstantane({ __v: 1, derniereAnnee: 1, gz: "AAAA" })).rejects.toThrow();
  });
});

describe("les chemins après le présent (V4-214)", () => {
  it("un sentier devenu une route l'est sur la carte ; sans changement, la carte ne bouge pas", () => {
    const { state, monde } = runSimulation(MONDE_ESSAI, { years: 300 });
    expect(cheminsApresLAbsence(MONDE_ESSAI, state).links).toBe(MONDE_ESSAI.links);
    const l = Array.from(monde.liens.route).indexOf(0);
    const change = structuredClone(state);
    change.routes!.genre[l] = 2;
    const [a, b] = [monde.siteIds[monde.liens.a[l]], monde.siteIds[monde.liens.b[l]]];
    const { links } = cheminsApresLAbsence(MONDE_ESSAI, change);
    expect(links).toHaveLength(MONDE_ESSAI.links.length);
    expect(links.find((x) => [x.a, x.b].includes(a) && [x.a, x.b].includes(b))?.kind).toBe("road");
  });
});
