import { describe, expect, it } from "vitest";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { Parler, ParlersDeVille } from "../worldgen/parlers";
import { nouvellesEtudes } from "./etudes";
import { comprisAuComptoir, comprisDe, languesDeLaPersonne, languesDuPresent, parleLaLangueDesSiens, type PersonneQuiParle } from "./languesDUnePersonne";
import { comprisIci, langueEntreSoi, parvientIci } from "./langues";
import type { SceneState } from "./scene";
import { gensDuLieu } from "./sceneLife";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";

/** V4-377 — chaque personne parle ses langues à elle. */

const vrien: Parler = { key: "c-vrie", name: "Vriens" };
const granois: Parler = { key: "c-grane", name: "Granois" };
const elfe: Parler = { key: "c-elfe", name: "Ael'or" };
const rite: Parler = { key: "c-rite", name: "Orants" };
const commun: Parler = { key: "common", name: "Commun" };
const nain: Parler = { key: "dwarvish", name: "Nain" };
const MONDE: ParlersDeVille = { people: vrien, others: [elfe], trade: granois, court: elfe, cult: rite, scholarly: [{ rule: "elvish", key: "c-elfe" }] };
const REGLES: ParlersDeVille = { rules: 1, people: nain, trade: commun, court: commun };

const ville = (languages: ParlersDeVille, population = 5_000): SettlementBlockData =>
  ({
    ...MONDE_ESSAI.sites[0]!.settlement,
    population,
    peoples: [{ key: "c-vrie", share: 800 }, { key: "c-elfe", share: 200 }],
    history_present: { languages, ancestry: { seed: 1, peoples: [{ key: "c-vrie", share: 80, climate: null, ...(languages.rules ? { species: "dwarf" } : {}) }, { key: "c-elfe", share: 20, climate: null, species: "elf" }] } },
  }) as unknown as SettlementBlockData;
const qui = (x: Partial<PersonneQuiParle> = {}): PersonneQuiParle => ({ graine: 1, people: "c-vrie", archetype: "artisan", ...x });
const dites = (p: PersonneQuiParle, v = ville(MONDE, 500)) => languesDeLaPersonne(p, v).map((l) => `${l.parler.key}:${l.force}`);

describe("ce que parle une personne", () => {
  it("la langue du foyer, et à demi celle des gens d'ici quand on vient d'ailleurs", () => {
    expect(dites(qui())).toEqual(["c-vrie:fluent"]);
    expect(dites(qui({ people: "c-elfe" }))).toEqual(["c-elfe:fluent", "c-vrie:half"]);
  });
  it("le métier : commerce pour la route et le comptoir, cour pour une charge, rite pour le clergé", () => {
    expect(dites(qui({ archetype: "marchand_etabli" }))).toContain("c-grane:fluent");
    expect(dites(qui({ archetype: "noble" }))).toContain("c-elfe:fluent");
    expect(dites(qui({ archetype: "pretre" }))).toContain("c-rite:fluent");
  });
  it("une personne sur quatre parle la langue de commerce dans une ville de mille âmes, personne ailleurs", () => {
    const n = (v: SettlementBlockData) => Array.from({ length: 400 }, (_, i) => dites(qui({ graine: i }), v)).filter((l) => l.includes("c-grane:fluent")).length;
    expect(n(ville(MONDE, 1_000))).toBeGreaterThan(70);
    expect(n(ville(MONDE, 1_000))).toBeLessThan(130);
    expect(n(ville(MONDE, 999))).toBe(0);
  });
  it("la ligne écrite sur sa fiche l'emporte ; le commun passe-partout du SRD s'ajoute seulement", () => {
    expect(dites(qui({ ligne: "Commun, Elfique" }))).toEqual(["c-elfe:fluent", "c-grane:fluent"]);
    expect(dites(qui({ ligne: "la langue du peuple d'Ael'or" }))).toEqual(["c-elfe:fluent"]);
    expect(dites(qui({ ligne: "Commun" }))).toEqual(["c-vrie:fluent", "c-grane:fluent"]);
    expect(dites(qui({ ligne: "—" }))).toEqual([]);
    expect(dites(qui({ ligne: "toutes celles qu'il a connues" }))).toEqual(["c-vrie:fluent"]);
  });
  it("comme dans les règles : le commun et la langue de son espèce ; à demi le commun dans un hameau à part, sauf qui commerce", () => {
    expect(dites(qui(), ville(REGLES))).toEqual(["dwarvish:fluent", "common:fluent"]);
    expect(dites(qui({ people: "c-elfe" }), ville(REGLES))).toEqual(["elvish:fluent", "common:fluent", "dwarvish:half"]);
    const hameau = ville({ ...REGLES, isolated: 1 }, 100);
    expect(dites(qui(), hameau)).toEqual(["dwarvish:fluent", "common:half"]);
    expect(dites(qui({ archetype: "marchand_ambulant" }), hameau)).toContain("common:fluent");
  });
  it("rien au réglage simple", () => {
    const { languages: _l, ...reste } = ville(MONDE).history_present!;
    void _l;
    expect(languesDeLaPersonne(qui(), { ...ville(MONDE), history_present: reste })).toEqual([]);
  });
});

const pc = "pj";
const scene = (page: ParlersDeVille | undefined, l: object = {}, x: object = {}): SceneState =>
  ({
    locationId: "auberge",
    time: { day: 10, hour: 19, minute: 0 },
    present: [],
    sketches: [],
    life: { locationId: "auberge", cityId: "v", placeType: "tavern", workers: [], computed: [], news: [], settlement: page ? ville(page) : { ...ville(MONDE), history_present: {} } },
    langues: { pj: { origine: granois, choisies: [], regles: [], dites: [], ...l } },
    ...x,
  }) as unknown as SceneState;

describe("se comprendre entre deux personnes", () => {
  it("la même personne parle les mêmes langues à chaque tour", () => {
    const s = scene(MONDE);
    const gens = gensDuLieu(s);
    expect(gens.length).toBeGreaterThan(2);
    for (const o of gens) {
      const plusTard = { ...s, time: { ...s.time, hour: 23 } };
      expect(languesDuPresent(plusTard, { id: `calc-${o.seed}` })).toEqual(languesDuPresent(s, { id: `calc-${o.seed}` }));
    }
  });
  it("dans une ville qu'il ne comprend pas, une marchande le comprend et une artisane, non", () => {
    const s = scene({ people: vrien, trade: granois });
    const sansCommerce = { ...s, langues: { pj: { ...s.langues!.pj!, origine: rite } } } as SceneState;
    expect(comprisDe(s, pc, { id: "e1", archetype: "marchand_etabli" })).toBe("fluent");
    expect(comprisDe(s, pc, { id: "e1", langues: "—" })).toBe("none");
    expect(comprisIci(sansCommerce, pc)).toBe("none");
    expect(comprisDe(sansCommerce, pc, { id: "e1", archetype: "marchand_etabli" })).toBe("none");
  });
  it("au comptoir, qui le tient parle la langue de commerce", () => {
    const avecSesGens = (s: SceneState): SceneState => ({ ...s, sketches: gensDuLieu(s).map((o) => ({ id: `calc-${o.seed}`, name: "Quelqu'un" })) }) as unknown as SceneState;
    expect(comprisAuComptoir(avecSesGens(scene({ people: vrien, trade: granois })), pc)).toBe("fluent");
    expect(comprisAuComptoir(avecSesGens(scene({ people: vrien, trade: elfe })), pc)).toBe("none");
    // Personne devant lui : c'est la ville qui répond.
    expect(comprisAuComptoir(scene({ people: vrien, trade: granois }), pc)).toBeNull();
  });
  it("un interprète se place entre les deux ; un sort de langues ouvre tout", () => {
    const inconnu = { people: vrien, trade: elfe };
    expect(comprisDe(scene(inconnu, { interprete: { cityId: "v", jusqua: 12 } }), pc, { id: "e1" })).toBe("half");
    expect(comprisDe(scene(inconnu, { sort: "speaks" }), pc, { id: "e1" })).toBe("fluent");
    expect(comprisDe(scene(undefined), pc, { id: "e1" })).toBeNull();
    expect(comprisDe(scene(inconnu, {}, { voyage: {} }), pc, { id: "e1" })).toBeNull();
  });
  it("à mi-chemin de ses leçons, on comprend à demi", () => {
    const inconnu: ParlersDeVille = { people: vrien, trade: elfe };
    const lecon = (faits: number) => scene(inconnu, {}, { etudes: { pj: { ...nouvellesEtudes(10), lecon: { quoi: { genre: "langue", langue: vrien }, par: "master", cityId: "v", jours: 50, faits, prixCp: 0 } } } });
    expect(comprisIci(lecon(24), pc)).toBe("none");
    expect(comprisIci(lecon(25), pc)).toBe("half");
    expect(comprisDe(lecon(25), pc, { id: "e1", archetype: "artisan", langues: "Vriens" })).toBe("half");
    expect(parvientIci(lecon(25), pc, [{ voix: "market", langue: "c-vrie" }], { id: "n", voix: "market" })).toBe(true);
  });
  it("comme dans les règles, tout le monde comprend le commun, et l'on sait qui partage la langue des siens", () => {
    const s = (...regles: string[]) => scene(REGLES, { origine: commun, regles });
    expect(comprisDe(s(), pc, { id: "e1" })).toBe("fluent");
    expect(parleLaLangueDesSiens(s(), pc, { id: "e1", langues: "Commun, Nain" })).toBe(false);
    expect(parleLaLangueDesSiens(s("dwarvish"), pc, { id: "e1", langues: "Commun, Nain" })).toBe(true);
    expect(parleLaLangueDesSiens(scene(MONDE), pc, { id: "e1" })).toBe(false);
  });
});

describe("une langue interdite, une langue officielle (V4-425)", () => {
  const loi = (policy: ParlersDeVille["policy"]): ParlersDeVille => ({ people: vrien, court: elfe, policy });
  const scene = (page: ParlersDeVille, origine: Parler): SceneState =>
    ({ locationId: "m", present: [], sketches: [], time: { day: 10, hour: 9, minute: 0 }, life: { locationId: "m", cityId: "v", settlement: ville(page, 500) }, langues: { pj: { origine, choisies: [], regles: [], dites: [] } } }) as unknown as SceneState;

  it("sous l'interdit, tout le monde parle celle de la cour en public ; officielle, on l'entend à demi", () => {
    expect(dites(qui(), ville(loi("forbidden"), 500))).toEqual(["c-vrie:fluent", "c-elfe:fluent"]);
    expect(dites(qui(), ville(loi("official"), 500))).toEqual(["c-vrie:fluent", "c-elfe:half"]);
    expect(dites(qui(), ville(loi("recognized"), 500))).toEqual(["c-vrie:fluent"]);
    expect([comprisIci(scene(loi("forbidden"), elfe), "pj"), comprisIci(scene(loi("official"), elfe), "pj"), comprisIci(scene(loi("recognized"), elfe), "pj")]).toEqual(["fluent", "half", "none"]);
  });
  it("qui parle la langue interdite entend ce qui se dit à voix basse, et l'on se confie plus volontiers", () => {
    expect(langueEntreSoi(scene(loi("forbidden"), vrien), "pj")).toEqual({ langue: vrien, interdite: true, parlee: true });
    expect(langueEntreSoi(scene(loi("forbidden"), elfe), "pj")).toEqual({ langue: vrien, interdite: true, parlee: false });
    expect(langueEntreSoi(scene(loi("official"), vrien), "pj")).toBeNull();
    // Une ville qui parle déjà comme la cour n'a rien à cacher.
    expect(langueEntreSoi(scene({ people: elfe, court: elfe, policy: "forbidden" }, elfe), "pj")).toBeNull();
  });
});
