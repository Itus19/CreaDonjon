import { describe, expect, it } from "vitest";
import { ceQuIlComprend, comprisIci, groupeDeLaLangue, joursDeLaLangue, langueDUnInterprete, langueEntreSoi, languesTenues, languesAChoisir, niveauDansLaLangue, niveauxDesLangues, languesConnues, languesDeDepart, languesDIciAApprendre, langueNommee, paroleDesLangues, parvientIci, traducteurDe } from "./langues";
import { porteeDeLaParole } from "./languesDUnePersonne";
import { heuresPour } from "./pratique";
import type { SceneState } from "./scene";
import { comprend, parlersDIci, type Parler, type ParlersDeVille } from "../worldgen/parlers";
import type { SettlementBlockData } from "../schemas/blocks/settlement";

/** V4-375 — qui comprend qui, et ce que coûte une langue qu'on ne parle pas. */

const vrien: Parler = { key: "c-vrie", name: "Vriens" };
const granois: Parler = { key: "c-grane", name: "Granois" };
const fille: Parler = { key: "c-fille", name: "Bas-Granois", from: "c-grane" };
const soeur: Parler = { key: "c-soeur", name: "Haut-Granois", from: "c-grane" };
const elfe: Parler = { key: "c-elfe", name: "Ael'or" };

const ville = (languages?: ParlersDeVille): SettlementBlockData => ({ population: 5_000, history_present: { ...(languages ? { languages } : {}), ancestry: { seed: 1, peoples: [{ key: "c-vrie", share: 80, climate: null }, { key: "c-elfe", share: 20, climate: null, species: "elf" }] } } }) as unknown as SettlementBlockData;
const scene = (page: ParlersDeVille | undefined, l: object = {}): SceneState => ({ locationId: "m", present: [], sketches: [], time: { day: 10, hour: 9, minute: 0 }, life: { locationId: "m", cityId: "v", settlement: ville(page) }, langues: { pj: { origine: granois, choisies: [], regles: [], dites: [], ...l } } }) as unknown as SceneState;
const pc = "pj";

describe("ce qu'on comprend d'une langue", () => {
  it("tout de la sienne, la moitié de la mère, de la fille ou d'une sœur, rien d'une autre", () => {
    expect([granois, fille, soeur, vrien].map((x) => comprend(x, [granois]))).toEqual(["fluent", "half", "half", "none"]);
    expect(comprend(granois, [fille])).toBe("half");
    expect(comprend(soeur, [fille])).toBe("half");
  });
  it("une ville dit chaque langue une fois, celle des gens d'abord", () => {
    expect(parlersDIci({ people: vrien, trade: granois, court: vrien, others: [granois, elfe] }).map((x) => x.key)).toEqual(["c-vrie", "c-grane", "c-elfe"]);
  });
});

describe("une langue née de deux autres (V4-381)", () => {
  it("se comprend à demi depuis chacune de ses mères, et inversement", () => {
    const parler: Parler = { key: "langue:7", name: "Vorane", from: "c-grane", mix: "c-vrie" };
    for (const mere of [granois, vrien]) expect([comprend(parler, [mere]), comprend(mere, [parler])]).toEqual(["half", "half"]);
    expect(comprend(parler, [elfe])).toBe("none");
  });
});

describe("au réglage simple, rien ne change", () => {
  it("aucune langue, aucun coût, tout parvient", () => {
    const s = scene(undefined);
    expect(languesConnues(s, pc)).toBeNull();
    expect(comprisIci(s, pc)).toBeNull();
    expect(languesDeDepart(ville(), "elf")).toBeNull();
    expect(languesDIciAApprendre(s, pc)).toEqual([]);
    for (const voix of ["market", "pedlars", undefined] as const) expect(parvientIci(s, pc, [{ voix: "market", langue: "c-vrie" }], { id: "n", voix, ailleurs: true })).toBe(true);
  });
});

describe("ce qu'il parle", () => {
  it("part de la langue de son espèce, sinon de la plus parlée, et de celle du commerce", () => {
    const v = ville({ people: vrien, others: [elfe], trade: granois });
    expect(languesDeDepart(v, "elf")).toMatchObject({ origine: elfe, commerce: granois });
    expect(languesDeDepart(v, "orc")).toMatchObject({ origine: vrien });
  });
  it("une langue de règles liée à une espèce est celle de son peuple ; les autres se choisissent", () => {
    const page: ParlersDeVille = { people: elfe, scholarly: [{ rule: "elvish", key: "c-elfe" }] };
    const s = scene(page, { regles: ["elvish", "goblin", "sylvan"] });
    expect(comprisIci(s, pc)).toBe("fluent");
    expect(languesAChoisir(s.langues![pc]!, page)).toBe(2);
    expect(languesAChoisir({ ...s.langues![pc]!, choisies: [vrien] }, page)).toBe(1);
  });
  it("une langue savante morte ne s'entend nulle part : il la sait quand même, et ne l'a pas à choisir (V4-381)", () => {
    const page: ParlersDeVille = { people: vrien, scholarly: [{ rule: "elvish", key: "c-elfe", name: "Ael'or", dead: 640 }] };
    const s = scene(page, { regles: ["elvish"] });
    expect(languesConnues(s, pc)).toEqual([granois, { ...elfe, dead: 640 }]);
    expect(languesAChoisir(s.langues![pc]!, page)).toBe(0);
    expect(languesConnues(scene(page, { regles: ["orc"] }), pc)).toEqual([granois]);
  });
  it("en route, on lui sait encore ses langues", () => {
    const s = { ...scene({ people: vrien }), life: undefined } as unknown as SceneState;
    expect(languesConnues(s, pc)).toEqual([granois]);
  });
});

describe("ce qu'il comprend ici", () => {
  it("tout, à demi ou rien", () => {
    expect(comprisIci(scene({ people: granois }), pc)).toBe("fluent");
    expect(comprisIci(scene({ people: vrien }), pc)).toBe("none");
    expect(comprisIci(scene({ people: fille }), pc)).toBe("half");
    expect(comprisIci(scene({ people: vrien, trade: granois }), pc)).toBe("half");
  });
  it("un interprète loué le fait comprendre jusqu'à son dernier jour, dans cette ville ; un sort, partout", () => {
    const loue = (jusqua: number) => scene({ people: vrien }, { interprete: { cityId: "v", jusqua } });
    expect(comprisIci(loue(10), pc)).toBe("half");
    expect(comprisIci(loue(9), pc)).toBe("none");
    expect(comprisIci({ ...loue(10), life: { ...loue(10).life!, cityId: "ailleurs" } }, pc)).toBe("none");
    expect(comprisIci(scene({ people: vrien }, { sort: "speaks" }), pc)).toBe("fluent");
    expect(comprisIci(scene({ people: vrien }, { sort: "understands" }), pc)).toBe("none");
  });
});

describe("qui traduit (V4-379)", () => {
  const lesDeux = { langues: [vrien, granois] };
  const avec = (x: { gages?: boolean; ami?: boolean; ici?: boolean; suite?: object; page?: ParlersDeVille }): SceneState =>
    ({
      ...scene(x.page ?? { people: vrien }, { suite: x.suite ?? { odo: { ...lesDeux, groupe: "merchants" }, lia: lesDeux } }),
      sketches: [],
      present: x.ici === false ? [] : [{ entityId: "odo" }, { entityId: "lia" }],
      ...(x.gages ? { gages: { pj: [{ entityId: "odo", nom: "Odo", tache: "traduire", parJourCp: 200, depuis: 9, payeJusqua: 9 }] } } : {}),
      ...(x.ami ? { compagnies: { pj: { membres: [{ entityId: "lia", nom: "Lia" }] } } } : {}),
    }) as unknown as SceneState;
  it("l'interprète à ses gages ouvre la moitié, tant qu'il est là", () => {
    expect(traducteurDe(avec({ gages: true }), pc, ["c-vrie"])).toEqual({ sorte: "interprete", id: "odo", nom: "Odo", groupe: "merchants" });
    expect(comprisIci(avec({ gages: true }), pc)).toBe("half");
    expect(comprisIci(avec({ gages: true, ici: false }), pc)).toBe("none");
    expect(comprisIci(avec({}), pc)).toBe("none");
  });
  it("il faut parler les deux langues", () => {
    expect(traducteurDe(avec({ gages: true }), pc, ["c-elfe"])).toBeNull();
    expect(comprisIci(avec({ gages: true, suite: { odo: { langues: [vrien, elfe] } } }), pc)).toBe("none");
  });
  it("on n'engage que quelqu'un dont une langue s'entend ici, et son groupe vient d'elle", () => {
    const page: ParlersDeVille = { people: vrien, trade: granois, court: elfe };
    expect(langueDUnInterprete(scene(page), pc)).toEqual(granois);
    expect(langueDUnInterprete(scene({ people: vrien, others: [elfe] }), pc)).toBeNull();
    expect([groupeDeLaLangue(page, "c-grane"), groupeDeLaLangue(page, "c-elfe"), groupeDeLaLangue(page, "c-fille")]).toEqual(["merchants", "power", null]);
  });
  it("une nouvelle portée dans la langue d'ici lui parvient par qui traduit", () => {
    const nouvelle = [[{ voix: "market", langue: "c-vrie" }], { id: "n", voix: "market" }] as const;
    expect(parvientIci(avec({ gages: true }), pc, ...nouvelle)).toBe(true);
    expect(parvientIci(avec({}), pc, ...nouvelle)).toBe(false);
  });
});

describe("au cran des règles (V4-376)", () => {
  const nain: Parler = { key: "dwarvish", name: "Nain" };
  const commun: Parler = { key: "common", name: "Commun" };
  const naine: ParlersDeVille = { rules: 1, people: nain, trade: commun, court: commun };
  const parle = (...regles: string[]) => ({ origine: commun, regles });
  const VOIX = [{ voix: "market" as const, langue: "dwarvish" }, { voix: "crier" as const, langue: "common" }];
  const marche = (s: SceneState) => VOIX.filter((v) => parvientIci(s, pc, VOIX, { id: "n", voix: v.voix, ailleurs: true })).map((v) => v.voix);

  it("il parle le commun et les langues de sa fiche, en ville comme en route", () => {
    expect(languesDeDepart(ville(naine), "elf")).toMatchObject({ origine: commun });
    const s = scene(naine, parle("elvish", "giant"));
    expect(languesConnues(s, pc)?.map((x) => x.key)).toEqual(["common", "elvish", "giant"]);
    expect(languesConnues({ ...s, life: undefined } as unknown as SceneState, pc)?.map((x) => x.key)).toEqual(["common", "elvish", "giant"]);
    expect(languesAChoisir(s.langues![pc]!, naine)).toBe(0);
  });
  it("le commun suffit partout, sauf dans un hameau à part", () => {
    expect(comprisIci(scene(naine, parle()), pc)).toBe("fluent");
    expect(comprisIci(scene({ ...naine, isolated: 1 }, parle()), pc)).toBe("half");
    expect(comprisIci(scene({ ...naine, isolated: 1 }, parle("dwarvish")), pc)).toBe("fluent");
  });
  it("la voix du marché n'atteint que qui parle la langue des gens d'ici", () => {
    expect(marche(scene(naine, parle()))).toEqual(["crier"]);
    expect(marche(scene(naine, parle("dwarvish")))).toEqual(["market", "crier"]);
    expect(langueEntreSoi(scene(naine, parle()), pc)).toEqual({ langue: nain, parlee: false });
    expect(langueEntreSoi(scene(naine, parle("dwarvish")), pc)?.parlee).toBe(true);
    expect(langueEntreSoi(scene({ ...naine, people: commun }, parle()), pc)).toBeNull();
    expect(langueEntreSoi(scene({ people: vrien }), pc)).toBeNull();
  });
  it("une langue s'apprend comme ailleurs", () => {
    const s = scene(naine, parle());
    expect(languesDIciAApprendre(s, pc)).toEqual([nain]);
    expect(joursDeLaLangue(s, pc, nain)).toBe(50);
  });
  it("le réglage changé en cours de partie, ses langues d'avant ne comptent plus", () => {
    expect(languesTenues(scene(naine).langues![pc], naine)).toBeNull();
    expect(languesConnues(scene(naine), pc)).toEqual([commun]);
    expect(languesTenues(scene(naine, parle("elvish")).langues![pc], { people: vrien })).toBeNull();
  });
});

describe("ce qui lui parvient", () => {
  const VOIX = [{ voix: "market" as const, langue: "c-vrie" }, { voix: "crier" as const, langue: "c-vrie" }, { voix: "pedlars" as const, langue: "c-grane" }];
  const entendues = (s: SceneState) => VOIX.map((v) => v.voix).filter((voix) => parvientIci(s, pc, VOIX, { id: "n", voix, ailleurs: true }));
  it("là où il ignore la langue, seules les voix de la langue de commerce", () => {
    expect(entendues(scene({ people: vrien, trade: granois }))).toEqual(["pedlars"]);
    expect(entendues(scene({ people: vrien, trade: granois }, { sort: "understands" }))).toHaveLength(3);
  });
  it("sans voix, une nouvelle d'ailleurs sur deux, et tout ce qu'il voit", () => {
    const s = scene({ people: vrien });
    const n = Array.from({ length: 400 }, (_, i) => parvientIci(s, pc, [], { id: `n${i}`, ailleurs: true })).filter(Boolean).length;
    expect(n).toBeGreaterThan(150);
    expect(n).toBeLessThan(250);
    expect(parvientIci(s, pc, [], { id: "n1" })).toBe(true);
  });
});

describe("apprendre et dire", () => {
  it("une langue parente s'apprend deux fois plus vite", () => {
    const s = scene({ people: fille, trade: vrien });
    expect(languesDIciAApprendre(s, pc).map((x) => x.key)).toEqual(["c-fille", "c-vrie"]);
    expect([joursDeLaLangue(s, pc, { key: "c-fille", name: "Bas-Granois" }), joursDeLaLangue(s, pc, vrien)]).toEqual([25, 50]);
  });
  it("lit l'interprète qu'il engage et la langue qu'il connaît", () => {
    expect(paroleDesLangues("J'engage un interprète pour 3 jours.")).toEqual({ quoi: "interprete" });
    expect(paroleDesLangues("Je paie l'interprète")).toEqual({ quoi: "interprete" });
    expect(paroleDesLangues("J'engage Mabelle comme interprète.")).toEqual({ quoi: "interprete" });
    for (const x of ["Je remercie mon interprète.", "Je congédie l'interprète.", "Je me passe de mon interprète."]) expect(paroleDesLangues(x), x).toEqual({ quoi: "remercie" });
    const p = paroleDesLangues("Je connais la langue du peuple d'Ael'or depuis l'enfance.");
    expect(p?.quoi === "connait" && langueNommee([vrien, elfe], p.nom)).toEqual(elfe);
    for (const x of ["Je parle à l'interprète.", "Je parle de la langue des Vriens.", "Je prends une chambre pour 3 jours."]) expect(paroleDesLangues(x), x).toBeNull();
  });
});

describe("sans classes, une langue a un niveau (V5-48)", () => {
  const heures = (n: Record<string, number>) => ({ heures: Object.fromEntries(Object.entries(n).map(([k, x]) => [k, heuresPour(x)])) });
  const page: ParlersDeVille = { people: elfe, others: [fille] } as ParlersDeVille;
  it("Persuasion 10 en Elfique 3 se joue à +3 ; au-dessus, la langue ne retient plus rien", () => {
    expect(porteeDeLaParole(scene(page, heures({ "c-elfe": 3 })), pc, null, 10)).toEqual({ plafond: 3, retire: 7 });
    expect(porteeDeLaParole(scene(page, heures({ "c-elfe": 12 })), pc, null, 10).retire).toBe(0);
  });
  it("avec des classes, rien ne plafonne et la langue se parle ou non", () => {
    expect(porteeDeLaParole(scene(page), pc, null, 10)).toEqual({ plafond: null, retire: 0 });
    expect(ceQuIlComprend(scene(page), pc, elfe)).toBe("none");
    expect(niveauxDesLangues(scene(page), pc)).toBeNull();
    expect(languesConnues(scene(page), pc)?.map((l) => l.key)).toEqual(["c-grane"]);
  });
  it("on se débrouille au niveau 3, on parle au niveau 6", () => {
    const a = (n: number) => comprisIci(scene(page, heures({ "c-elfe": n })), pc);
    expect([2, 3, 5, 6].map(a)).toEqual(["none", "half", "half", "fluent"]);
  });
  it("la maternelle vaut 9, une langue de même souche la moitié", () => {
    const s = scene(page, heures({}));
    expect([granois, fille, elfe].map((l) => niveauDansLaLangue(s, pc, l))).toEqual([9, 4, 0]);
    // Née ailleurs, dans une langue déjà comptée : la ville de départ ne lui en suppose pas une autre.
    expect(niveauDansLaLangue(scene(page, heures({ "c-vrie": 9 })), pc, granois)).toBe(0);
  });
  it("un interprète porte la parole jusqu'au niveau 5, un sort la libère", () => {
    const forfait = { interprete: { cityId: "v", jusqua: 20 } };
    expect(porteeDeLaParole(scene(page, { ...heures({}), ...forfait }), pc, null, 10).plafond).toBe(5);
    expect(porteeDeLaParole(scene(page, { ...heures({}), sort: "speaks" }), pc, null, 10).plafond).toBeNull();
  });
});
