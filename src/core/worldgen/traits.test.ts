import { describe, expect, it } from "vitest";
import { ecartDesRepartitions, repartitionMelee, repartitionsDeLaVille, TRAITS, TRAITS_TRANSMIS, encadreDesTraits, lireLesTraits, repartitionDuPeuple, signeCache, tirerLesTraits, traitsEnMots, type Repartition } from "./traits";
import { zInfoboxBlockData } from "../schemas/blocks/infobox";

const tirer = (id: string, texte = "", peuples: { repartition: Repartition; part: number }[] = []) => tirerLesTraits({ id, texte, peuples });
const foule = (n: number, texte = "", peuples: { repartition: Repartition; part: number }[] = []) => Array.from({ length: n }, (_, i) => tirer(`p${i}`, texte, peuples));
const part = <T>(liste: readonly T[], garde: (t: T) => boolean) => liste.filter(garde).length / liste.length;

describe("tirerLesTraits — V4-31", () => {
  it("la même personne a toujours les mêmes traits, tous présents ; deux personnes rarement", () => {
    expect(tirer("a")).toEqual(tirer("a"));
    expect(Object.keys(tirer("a")).sort()).toEqual([...TRAITS].sort());
    expect(new Set(foule(50).map((t) => JSON.stringify(t))).size).toBe(50);
  });

  it("tait un trait que la page dit déjà, sans changer les autres", () => {
    const { hair_color, hair_style, eyes, ...reste } = tirer("a");
    expect([hair_color, hair_style, eyes]).not.toContain(undefined);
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
    const calleuses = (texte: string) => part(foule(300, texte), (t) => t.sign === "calloused_hands");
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
