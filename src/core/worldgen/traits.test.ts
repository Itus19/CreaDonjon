import { describe, expect, it } from "vitest";
import { airDeFamille, ecartDesRepartitions, generationsEntre, genreDit, visageMarquant, repartitionMelee, repartitionsDeLaVille, TRAITS, TRAITS_TRANSMIS, encadreDesTraits, lireLesTraits, repartitionDuPeuple, signeCache, tirerLesTraits, traitsATransmettre, traitsDeLaMaison, traitsEnMots, type PersonneATirer, type Repartition, type TraitsPhysiques } from "./traits";
import { zInfoboxBlockData } from "../schemas/blocks/infobox";

const tirer = (id: string, texte = "", peuples: { repartition: Repartition; part: number }[] = []) => tirerLesTraits({ id, texte, peuples });
const foule = (n: number, texte = "", peuples: { repartition: Repartition; part: number }[] = []) => Array.from({ length: n }, (_, i) => tirer(`p${i}`, texte, peuples));
const part = <T>(liste: readonly T[], garde: (t: T) => boolean) => liste.filter(garde).length / liste.length;

describe("tirerLesTraits — V4-31", () => {
  it("la même personne a toujours les mêmes traits, tous présents ; deux personnes rarement", () => {
    expect(tirer("a")).toEqual(tirer("a"));
    expect(Object.keys(tirer("a")).sort()).toEqual(TRAITS.filter((t) => t !== "ancestry" && t !== "family_mark").sort());
    expect(new Set(foule(50).map((t) => JSON.stringify(t))).size).toBe(50);
  });

  it("tait un trait que la page dit déjà, sans changer les autres", () => {
    const { hair_color, hair_style, hair_texture, eyes, ...reste } = tirer("a");
    expect([hair_color, hair_style, hair_texture, eyes]).not.toContain(undefined);
    expect(tirer("a", "Une femme chauve aux yeux verts.")).toEqual(reste);
  });

  it("les cheveux d'une personne âgée ont blanchi, pas ceux d'une personne d'âge mûr", () => {
    const blanchis = ["grey", "white", "salt_and_pepper"];
    expect(part(foule(60, "Herboriste, âgé·e"), (t) => blanchis.includes(t.hair_color!))).toBe(1);
    expect(part(foule(60, "Herboriste, d'âge mûr"), (t) => blanchis.includes(t.hair_color!))).toBe(0);
  });

  it("l'espèce l'emporte sur le peuple : taille d'un nain, écailles d'un drakéide sans cheveux", () => {
    expect(part(foule(60, "Un nain"), (t) => t.stature === "short")).toBe(1);
    for (const t of foule(20, "Un drakéide marchand")) {
      expect(t.skin).toBe("scaled");
      expect(t.hair_color).toBeUndefined();
      expect(t.hair_style).toBeUndefined();
      expect(t.build).toBeDefined();
    }
    expect(part(foule(200), (t) => ["grey", "green", "red", "scaled"].includes(t.skin!))).toBe(0);
  });

  it("le métier marque le corps sans l'imposer", () => {
    const calleuses = (texte: string) => part(foule(2_000, texte), (t) => t.sign === "calloused_hands");
    expect(calleuses("Forgeron")).toBeGreaterThan(3 * calleuses(""));
    expect(calleuses("Forgeron")).toBeLessThan(0.7);
  });
});

describe("repartitionDuPeuple", () => {
  it("un peuple se ressemble dans tout son monde, et pas à son voisin", () => {
    expect(repartitionDuPeuple(7, "norrois")).toEqual(repartitionDuPeuple(7, "norrois"));
    expect(repartitionDuPeuple(7, "norrois")).not.toEqual(repartitionDuPeuple(7, "sudistes"));
    expect(repartitionDuPeuple(7, "norrois")).not.toEqual(repartitionDuPeuple(8, "norrois"));
  });

  it("une ville tire ses gens dans ses peuples, selon leur part", () => {
    const seul = (rang: number): Repartition => Object.fromEntries(TRAITS_TRANSMIS.map((t) => [t, Array.from({ length: 12 }, (_, i) => (i === rang ? 1 : 0))])) as Repartition;
    const gens = foule(400, "", [{ repartition: seul(0), part: 3 }, { repartition: seul(1), part: 1 }]);
    expect(part(gens, (t) => t.hair_color === "black")).toBeCloseTo(0.75, 1);
    // Les cinq traits viennent du même peuple.
    expect(part(gens, (t) => (t.hair_color === "black") === (t.eyes === "brown"))).toBe(1);
  });
});

describe("l'encadré « Traits physiques »", () => {
  it("se range dans un bloc existant et se relit à l'identique", () => {
    for (const t of foule(30)) {
      const bloc = zInfoboxBlockData.parse(encadreDesTraits(t));
      expect(lireLesTraits(bloc.entries).traits).toEqual(t);
    }
  });

  it("une correction à la main l'emporte, mot pour mot", () => {
    const lu = lireLesTraits([{ label: "Cheveux", value: "Roux" }, { label: "Yeux", value: "vairons" }, { label: "Métier", value: "Scribe" }]);
    expect(lu.traits).toEqual({ hair_color: "red" });
    expect(traitsEnMots(lu.mots)).toBe("cheveux Roux, yeux vairons");
    expect(traitsEnMots({})).toBeNull();
  });
});

describe("signeCache", () => {
  it("une personne sur quatre, toujours le même, avec une difficulté", () => {
    const signes = Array.from({ length: 400 }, (_, i) => signeCache(`p${i}`, ""));
    expect(part(signes, (s) => s !== null)).toBeCloseTo(0.25, 1);
    expect(signeCache("p1", "")).toEqual(signeCache("p1", ""));
    for (const s of signes) if (s) expect(s.dc).toBeGreaterThanOrEqual(5);
  });

  it("rien quand la page parle déjà d'un signe", () => {
    expect(Array.from({ length: 50 }, (_, i) => signeCache(`p${i}`, "Un tatouage au cou.")).every((s) => s === null)).toBe(true);
  });
});

describe("repartitionsDeLaVille — V4-32", () => {
  const repli = { graine: 7, cle: "ville" };
  const lignees = (seed: number) => ({ seed, peoples: [{ key: "a", share: 70, climate: 5 }, { key: "b", share: 30, climate: null }] });

  it("les lignées de l'histoire l'emportent sur les peuples déclarés, avec la graine de leur monde", () => {
    const ville = { peoples: [{ key: "c", share: 1 }], history_present: { ancestry: lignees(3) } };
    expect(repartitionsDeLaVille(ville, repli)).toEqual([
      { repartition: repartitionDuPeuple(3, "a", { climat: 5 }), part: 70 },
      { repartition: repartitionDuPeuple(3, "b"), part: 30 },
    ]);
    // Une copie du monde (autre identifiant, donc autre repli) garde les mêmes visages.
    expect(repartitionsDeLaVille(ville, { graine: 8, cle: "autre" })).toEqual(repartitionsDeLaVille(ville, repli));
  });

  it("un monde sans lignées garde les répartitions de V4-31", () => {
    expect(repartitionsDeLaVille({ peoples: [{ key: "c", share: 2 }] }, repli)).toEqual([{ repartition: repartitionDuPeuple(7, "c"), part: 2 }]);
    expect(repartitionsDeLaVille({ peoples: [] }, repli)).toEqual([{ repartition: repartitionDuPeuple(7, "ville"), part: 1 }]);
  });

  describe("l'espèce que la carte donne à un peuple", () => {
    const ville = (history_present: object) => repartitionsDeLaVille({ peoples: [], history_present }, repli);
    const tirage = (peuples: PersonneATirer["peuples"], reste: Partial<PersonneATirer> = {}) => Array.from({ length: 200 }, (_, i) => tirerLesTraits({ id: `g${i}`, texte: "", peuples, ...reste }));

    it("ses gens en ont le physique, dit par la lignée ou, sur une page plus ancienne, par les peuples d'aujourd'hui", () => {
      const nains = ville({ ancestry: { seed: 3, peoples: [{ key: "a", share: 100, climate: 5, species: "dwarf" }] } });
      expect(nains).toEqual([{ repartition: repartitionDuPeuple(3, "a", { espece: "dwarf", climat: 5 }), part: 100, espece: "dwarf" }]);
      expect(ville({ ancestry: { seed: 3, peoples: [{ key: "a", share: 100, climate: 5 }] }, species: [{ people: "a", name: "Nain" }] })).toEqual(nains);
      expect(tirage(nains).every((t) => t.stature === "short")).toBe(true);
    });

    it("une humaine d'une ville naine n'a pas la stature d'une naine, qu'elle ait ou non une lignée humaine", () => {
      const nains = { repartition: repartitionDuPeuple(3, "a", { espece: "dwarf" }), part: 90, espece: "dwarf" };
      const autres = { repartition: repartitionDuPeuple(3, "b"), part: 10 };
      for (const peuples of [[nains], [nains, autres]]) {
        for (const qui of [{ especes: { species: "human", ancestries: [] } }, { texte: "Une humaine venue du port." }]) {
          expect(part(tirage(peuples, qui), (t) => t.stature === "short")).toBeLessThan(0.6);
        }
      }
    });

    it("un peuple à écailles n'a pas de cheveux", () => {
      const gens = tirage([{ repartition: repartitionDuPeuple(3, "a", { espece: "dragonborn" }), part: 1, espece: "dragonborn" }]);
      for (const t of gens) expect([t.skin, t.hair_color, t.hair_style]).toEqual(["scaled", undefined, undefined]);
    });
  });

  it("un pays froid éclaircit, un pays chaud fonce, en moyenne", () => {
    const clairs = (climat: number) => {
      let somme = 0;
      for (let i = 0; i < 60; i++) {
        const r = repartitionMelee([{ repartition: repartitionDuPeuple(i, "p", { climat }), part: 1 }]);
        somme += r.skin[0]! + r.skin[1]! + r.hair_color[3]! + r.eyes[5]!;
      }
      return somme / 60;
    };
    expect(clairs(0)).toBeGreaterThan(1.5 * clairs(12));
    expect(clairs(12)).toBeGreaterThan(1.5 * clairs(24));
  });

  it("l'écart va de 0 (les mêmes gens) à 1", () => {
    const a = repartitionMelee([{ repartition: repartitionDuPeuple(1, "a"), part: 1 }]);
    const b = repartitionMelee([{ repartition: repartitionDuPeuple(1, "b"), part: 1 }]);
    for (const poids of Object.values(a)) expect(poids.reduce((x, y) => x + y, 0)).toBeCloseTo(1);
    expect(ecartDesRepartitions(a, a)).toBe(0);
    expect(ecartDesRepartitions(a, b)).toBeGreaterThan(0.1);
    expect(ecartDesRepartitions(a, b)).toBeLessThanOrEqual(1);
  });
});

describe("l'hérédité — V4-33", () => {
  const PALE: PersonneATirer["peuples"] = [{ repartition: repartitionDuPeuple(3, "nord", { climat: 0 }), part: 1 }];
  const enfant = (id: string, parents: TraitsPhysiques[], texte = "") => tirerLesTraits({ id, texte, peuples: PALE, parents });
  const enfants = (n: number, parents: TraitsPhysiques[], texte = "") => Array.from({ length: n }, (_, i) => enfant(`e${i}`, parents, texte));

  it("deux parents aux yeux bruns ont surtout des enfants aux yeux bruns, parfois une couleur voisine, rarement autre chose (1 000 tirages)", () => {
    const yeux = enfants(1000, [{ eyes: "brown" }, { eyes: "brown" }]).map((t) => t.eyes!);
    expect(part(yeux, (y) => y === "brown")).toBeGreaterThan(0.75);
    const voisines = part(yeux, (y) => y === "black" || y === "hazel");
    const autres = part(yeux, (y) => !["brown", "black", "hazel"].includes(y));
    expect(voisines).toBeGreaterThan(autres);
    expect(autres).toBeGreaterThan(0);
    expect(autres).toBeLessThan(0.08);
  });

  it("deux parents différents transmettent chacun à peu près la moitié ; les mêmes poids pour tous les traits", () => {
    const fratrie = enfants(1000, [{ eyes: "amber", skin: "dark", stature: "short" }, { eyes: "green", skin: "pale", stature: "very_tall" }]);
    for (const [trait, a, b] of [["eyes", "amber", "green"], ["skin", "dark", "pale"], ["stature", "short", "very_tall"]] as const) {
      const [pa, pb] = [part(fratrie, (t) => t[trait] === a), part(fratrie, (t) => t[trait] === b)];
      expect(pa).toBeGreaterThan(0.34);
      expect(pb).toBeGreaterThan(0.34);
      expect(pa + pb).toBeLessThan(0.93);
    }
  });

  it("un parent inconnu compte comme la répartition du lieu", () => {
    const [seul, deux, aucun] = [[{ eyes: "amber" as const }], [{ eyes: "amber" as const }, { eyes: "amber" as const }], []].map((p) => part(enfants(1000, p), (t) => t.eyes === "amber"));
    expect(seul!).toBeGreaterThan(0.35);
    expect(seul!).toBeLessThan(0.6);
    expect(deux!).toBeGreaterThan(seul!);
    expect(aucun!).toBeLessThan(0.1);
  });

  it("ne touche ni les traits d'une vie (allure, signe, coiffure), ni une personne sans parent connu", () => {
    const [sans, avec] = [enfant("x", []), enfant("x", [{ eyes: "amber" }, { eyes: "amber" }])];
    expect(sans).toEqual(tirerLesTraits({ id: "x", texte: "", peuples: PALE }));
    for (const t of TRAITS) if (!(TRAITS_TRANSMIS as readonly string[]).includes(t)) expect(avec[t]).toBe(sans[t]);
  });

  it("l'âge et la page l'emportent sur l'hérédité", () => {
    expect(part(enfants(60, [{ hair_color: "red" }, { hair_color: "red" }], "Une très vieille dame"), (t) => t.hair_color === "red")).toBe(0);
    expect(enfant("x", [{ eyes: "amber" }, { eyes: "amber" }], "Des yeux verts.").eyes).toBeUndefined();
  });

  it("un parent transmet ses cheveux d'avant l'âge, et les couleurs que sa page nomme", () => {
    for (const id of ["a", "b", "c"]) {
      const jeune = tirerLesTraits({ id, texte: "", peuples: PALE });
      const vieux = { id, texte: "Un vieillard", peuples: PALE };
      expect(traitsATransmettre(vieux, tirerLesTraits(vieux)).hair_color).toBe(jeune.hair_color);
    }
    const heroine = { id: "pj", texte: "Rousse. Ses cheveux roux tombent sur un manteau noir ; ses yeux verts rient.", peuples: PALE };
    expect(traitsATransmettre(heroine, {})).toMatchObject({ hair_color: "red", eyes: "green" });
    expect(traitsATransmettre(heroine, { eyes: "blue" }).eyes).toBe("blue");
    expect(Object.keys(traitsATransmettre(heroine, {})).every((t) => (TRAITS_TRANSMIS as readonly string[]).includes(t))).toBe(true);
  });

  it("une maison garde ses traits : un membre et son petit-enfant se ressemblent bien plus que deux inconnus, à graine fixe", () => {
    const communs = (a: TraitsPhysiques, b: TraitsPhysiques) => part(TRAITS_TRANSMIS, (t) => a[t] === b[t]);
    const maisons = Array.from({ length: 200 }, (_, i) => [0, 2].map((g) => traitsDeLaMaison(7, `m${i}`, g, PALE)));
    const moyenne = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;
    const parents = moyenne(maisons.map(([a, b]) => communs(a!, b!)));
    const inconnus = moyenne(maisons.map(([a], i) => communs(a!, maisons[(i + 1) % 200]![1]!)));
    expect(parents).toBeGreaterThan(inconnus + 0.25);
    // Reconnaissable : un trait que les trois générations portent toutes, dans presque toutes les maisons.
    const trois = Array.from({ length: 200 }, (_, i) => [0, 1, 2].map((g) => traitsDeLaMaison(7, `m${i}`, g, PALE)));
    expect(part(trois, ([a, b, c]) => TRAITS_TRANSMIS.some((t) => a![t] === b![t] && b![t] === c![t]))).toBeGreaterThan(0.95);
    expect(traitsDeLaMaison(7, "m1", 2, PALE)).toEqual(maisons[1]![1]);
    expect([generationsEntre(1000, 1000), generationsEntre(1000, 1030), generationsEntre(1000, 1060)]).toEqual([0, 1, 2]);
  });

  it("dit l'air de famille sans nommer un trait ordinaire", () => {
    expect(airDeFamille({ eyes: "green", hair_color: "red", stature: "tall" }, { eyes: "green", hair_color: "red", stature: "tall" }, "Mabelle")).toBe("les yeux et les cheveux de Mabelle");
    expect(airDeFamille({ eyes: "green", stature: "average" }, { eyes: "blue", stature: "average" }, "Mabelle")).toBeNull();
  });
});

describe("le visage se transmet — V5-82", () => {
  const VILLE: PersonneATirer["peuples"] = [
    { repartition: repartitionDuPeuple(3, "nord", { climat: 5 }), part: 70 },
    { repartition: repartitionDuPeuple(3, "sud"), part: 30 },
  ];
  const ANCIENS = ["stature", "build", "skin", "hair_color", "eyes"] as const;
  const des = (t: TraitsPhysiques) => ANCIENS.map((a) => t[a]);

  it("une personne déjà tirée garde stature, carrure, teint, cheveux et yeux", () => {
    const de = (id: string, texte: string, parents?: TraitsPhysiques[]) => des(tirerLesTraits({ id, texte, peuples: VILLE, ...(parents ? { parents } : {}) }));
    // Relevé sur le code d'avant V5-82.
    expect(de("p1", "")).toEqual(["very_tall", "broad", "brown", "brown", "blue"]);
    expect(de("p2", "Forgeron")).toEqual(["average", "sturdy", "fair", "chestnut", "grey"]);
    expect(de("p3", "Un elfe")).toEqual(["average", "lean", "fair", "chestnut", "blue"]);
    expect(de("p4", "Un nain, âgé")).toEqual(["short", "round", "fair", "white", "grey"]);
    expect(de("e1", "", [{ eyes: "amber", skin: "dark", stature: "tall", hair_color: "red", build: "broad" }])).toEqual(["average", "broad", "fair", "red", "hazel"]);
  });

  /** Une famille de trois générations, et neuf personnes de la même ville. */
  const familles = (n: number) =>
    Array.from({ length: n }, (_, f) => {
      const nee = (nom: string, parents?: TraitsPhysiques[], aieux?: TraitsPhysiques[][]) => tirerLesTraits({ id: `f${f}-${nom}`, texte: "", peuples: VILLE, ...(parents ? { parents } : {}), ...(aieux ? { aieux } : {}) });
      const [pp, pm, mp, mm] = ["pp", "pm", "mp", "mm"].map((x) => nee(x)) as [TraitsPhysiques, TraitsPhysiques, TraitsPhysiques, TraitsPhysiques];
      const [pere, mere] = [nee("pere", [pp, pm]), nee("mere", [mp, mm])];
      const enfant = (x: string) => nee(x, [pere, mere], [[pp, pm], [mp, mm]]);
      return { parent: pere, enfant: enfant("a"), soeur: enfant("b"), autres: Array.from({ length: 9 }, (_, i) => nee(`x${i}`)) };
    });
  const communs = (a: TraitsPhysiques, b: TraitsPhysiques) => TRAITS_TRANSMIS.filter((t) => a[t] !== undefined && a[t] === b[t]).length;
  /** La part du temps où l'on désigne la bonne personne parmi dix, au nombre de traits communs ; les ex æquo se partagent. */
  const reconnaitre = (liste: { qui: TraitsPhysiques; proche: TraitsPhysiques; autres: TraitsPhysiques[] }[]) =>
    liste.reduce((s, { qui, proche, autres }) => {
      const n = communs(qui, proche);
      const scores = autres.map((a) => communs(qui, a));
      return s + (scores.some((x) => x > n) ? 0 : 1 / (1 + scores.filter((x) => x === n).length));
    }, 0) / liste.length;

  it("sur 1 500 familles, on reconnaît l'enfant parmi dix sept fois sur dix, la fratrie plus d'une fois sur deux, et les inconnus pas plus qu'avant", () => {
    const f = familles(1_500);
    const enfants = reconnaitre(f.map((x) => ({ qui: x.parent, proche: x.enfant, autres: x.autres })));
    const fratrie = reconnaitre(f.map((x) => ({ qui: x.enfant, proche: x.soeur, autres: x.autres })));
    expect(enfants).toBeGreaterThan(0.7);
    expect(fratrie).toBeGreaterThan(0.55);
    // En part des traits : deux inconnus d'une même ville ne se ressemblent pas plus qu'avec les cinq traits d'avant.
    const partDe = (traits: readonly (keyof TraitsPhysiques)[]) => f.reduce((s, x) => s + traits.filter((t) => x.parent[t] !== undefined && x.parent[t] === x.autres[0]![t]).length / traits.length, 0) / f.length;
    expect(partDe(TRAITS_TRANSMIS)).toBeLessThanOrEqual(partDe(ANCIENS) + 0.02);
  });

  it("rencontrer le fils puis la mère, ou la mère puis le fils : la même part de traits communs — V5-83", () => {
    const nee = (id: string, plus: Partial<PersonneATirer> = {}) => tirerLesTraits({ id, texte: "", peuples: VILLE, ...plus });
    const moyenne = (paires: [TraitsPhysiques, TraitsPhysiques][]) => paires.reduce((s, [a, b]) => s + communs(a, b), 0) / paires.length;
    const n = Array.from({ length: 3_000 }, (_, i) => `v${i}`);
    const mereDAbord = moyenne(n.map((x) => { const mere = nee(`${x}m`); return [mere, nee(`${x}f`, { parents: [mere] })]; }));
    const filsDAbord = moyenne(n.map((x) => { const fils = nee(`${x}f`); return [nee(`${x}m`, { enfants: [{ traits: fils }] }), fils]; }));
    expect(Math.abs(mereDAbord - filsDAbord)).toBeLessThan(0.2);
    // Deux inconnus en ont bien moins : la mesure voit quelque chose.
    expect(mereDAbord - moyenne(n.map((x) => [nee(`${x}m`), nee(`${x}f`)]))).toBeGreaterThan(2);
  });

  it("deux sœurs sans parent connu se reconnaissent autant que deux enfants de parents connus — V5-83", () => {
    const nee = (id: string, plus: Partial<PersonneATirer> = {}) => tirerLesTraits({ id, texte: "", peuples: VILLE, ...plus });
    const essais = (soeurs: (f: string) => [TraitsPhysiques, TraitsPhysiques]) => reconnaitre(Array.from({ length: 1_500 }, (_, i) => { const [a, b] = soeurs(`s${i}`); return { qui: a, proche: b, autres: Array.from({ length: 9 }, (_, k) => nee(`s${i}x${k}`)) }; }));
    const connus = essais((f) => { const parents = [nee(`${f}p`), nee(`${f}m`)]; return [nee(`${f}a`, { parents }), nee(`${f}b`, { parents })]; });
    const sansParent = essais((f) => {
      const ainee = nee(`${f}a`);
      const un = nee(`${f}p`, { enfants: [{ traits: ainee }] });
      const deux = nee(`${f}m`, { enfants: [{ traits: ainee, autreParent: un }] });
      return [ainee, nee(`${f}b`, { parents: [un, deux] })];
    });
    expect(Math.abs(connus - sansParent)).toBeLessThan(0.05);
  });

  it("un parent rencontré après ses enfants garde l'espèce et l'âge que sa page dit — V5-83", () => {
    const enfant: TraitsPhysiques = { hair_color: "red", stature: "very_tall", eyes: "amber" };
    for (let i = 0; i < 40; i++) {
      const t = tirerLesTraits({ id: `n${i}`, texte: "Un nain, âgé", peuples: VILLE, enfants: [{ traits: enfant }] });
      expect(t.stature).not.toBe("very_tall");
      expect(["grey", "white", "salt_and_pepper"]).toContain(t.hair_color);
    }
  });

  it("un trait absent des deux parents revient d'un aïeul connu, et d'un aïeul seulement", () => {
    const nez = (aieux?: TraitsPhysiques[][]) => part(Array.from({ length: 1_000 }, (_, i) => tirerLesTraits({ id: `n${i}`, texte: "", peuples: VILLE, parents: [{ nose: "small" }, { nose: "small" }], ...(aieux ? { aieux } : {}) })), (t) => t.nose === "hooked");
    const aquilin: TraitsPhysiques[] = [{ nose: "hooked" }, { nose: "hooked" }];
    expect(nez([aquilin, aquilin])).toBeGreaterThan(nez() + 0.08);
  });

  it("une marque de famille passe à l'enfant ; une famille sans marque n'en invente presque pas", () => {
    const marques = (parent: TraitsPhysiques) => part(Array.from({ length: 1_000 }, (_, i) => tirerLesTraits({ id: `m${i}`, texte: "", peuples: VILLE, parents: [parent, parent] })), (t) => t.family_mark !== undefined);
    expect(marques({ nose: "small", family_mark: "white_streak" })).toBeGreaterThan(0.85);
    expect(marques({ nose: "small" })).toBeLessThan(0.08);
  });

  it("les taches de rousseur, la fossette et les sourcils épais ne sont plus des signes, mais une page qui les porte les garde et les transmet", () => {
    expect(part(foule(600), (t) => t.sign === "freckles" || t.sign === "dimple" || t.sign === "thick_eyebrows")).toBe(0);
    const { traits } = lireLesTraits([{ label: "Signe particulier", value: "des taches de rousseur" }]);
    expect(traits.sign).toBe("freckles");
    expect(traitsATransmettre({ id: "x", texte: "", peuples: VILLE }, traits).family_mark).toBe("freckles");
  });

  it("un drakéide a un museau : ni nez, ni sourcils, ni lèvres", () => {
    for (const t of foule(20, "Un drakéide")) expect([t.nose, t.brows, t.mouth, t.hair_texture, t.family_mark]).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it("le récit ne reçoit que trois traits du visage, les plus rares ; le portrait les reçoit tous", () => {
    const { mots, traits } = lireLesTraits(encadreDesTraits({ face: "oval", nose: "hooked", jaw: "cleft", brows: "joined", mouth: "average", hair_texture: "coily", hair_color: "black", family_mark: "white_streak" }).entries);
    expect(visageMarquant({ mots, traits })).toEqual(["family_mark", "jaw", "brows", "nose", "hair_texture"]);
    expect(traitsEnMots(mots)).toBe("cheveux noirs, menton fendu, sourcils qui se rejoignent, une mèche blanche au front");
    expect(traitsEnMots(mots, { toutLeVisage: true })).toContain("visage ovale, nez busqué");
  });

  it("l'air de famille dit la marque et le nez, pas ce que tout le monde a", () => {
    expect(airDeFamille({ family_mark: "freckles", nose: "hooked", mouth: "thin" }, { family_mark: "freckles", nose: "hooked", mouth: "thin" }, "Mabelle")).toBe("les taches de rousseur et le nez de Mabelle");
    expect(airDeFamille({ nose: "straight", brows: "average" }, { nose: "straight", brows: "average" }, "Mabelle")).toBeNull();
  });
});

describe("le genre, un fait de la page — V5-82", () => {
  it("se tire, neutre compris, et cède à ce que la famille ou la fiche en dit", () => {
    const gens = foule(600);
    for (const g of ["feminine", "masculine"] as const) expect(part(gens, (t) => t.gender === g)).toBeCloseTo(0.45, 1);
    expect(part(gens, (t) => t.gender === "neutral")).toBeGreaterThan(0.05);
    expect(tirerLesTraits({ id: "a", texte: "", peuples: [], genre: "neutral" }).gender).toBe("neutral");
    expect(tirerLesTraits({ id: "a", texte: "", peuples: [], genre: null }).gender).toBeUndefined();
  });

  it("se lit dans le nom, puis dans les pronoms ; deux à la fois, on se tait", () => {
    expect(genreDit("La veuve de Bran", "")).toBe("feminine");
    expect(genreDit("Fils d'Ottilie", "Elle l'a élevé seule.")).toBe("masculine");
    expect(genreDit("Aubergiste, d'âge mûr", "Il y a du monde. Elle sert à boire.")).toBe("feminine");
    expect(genreDit("Bran", "Iel répare des filets.")).toBe("neutral");
    expect(genreDit("Bran", "Il la craint. Elle le sait.")).toBe("ambigu");
    expect(genreDit("Aubergiste, d'âge mûr", "La maison de sa mère.")).toBeNull();
  });
});
