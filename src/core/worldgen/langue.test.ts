import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import { langueFille, langueMelee, languesDuMonde, nommer, nomLibre, syllabes, VILLES_POUR_APPRENDRE, zLangue, type GenreDeNom, type Langue } from "./langue";
import type { AbstractWorld } from "./world";

type Monde = Pick<AbstractWorld, "seed" | "cultures" | "sites">;
const peuples = (n: number, parents: Record<string, string> = {}): AbstractWorld["cultures"] => Array.from({ length: n }, (_, k) => ({ id: `c-${k}`, name: `Peuple ${k}`, ...(parents[`c-${k}`] ? { parentId: parents[`c-${k}`] } : {}) }));
const vide = (seed: number, n = 8, parents?: Record<string, string>): Monde => ({ seed, cultures: peuples(n, parents), sites: [] });
const cent = (l: Langue, seed: number, genre: GenreDeNom = "people", n = 100) => {
  const rng = new SeededRng(seed);
  return Array.from({ length: n }, () => nommer(l, genre, rng));
};
const NORD = ["Tulpio", "Kildis", "Sauvo", "Lappaja", "Ruottisa", "Kaipola", "Hamina", "Vaasa", "Pietari", "Joutsa", "Kemijar", "Oulunsa", "Laukaa", "Keuruu", "Siikaisa"];
const SUD = ["Fontano", "Torrenoli", "Monza", "Pigliata", "Casteria", "Bergamo", "Livorno", "Grosseto", "Marsala", "Trapani", "Brindisi", "Cremona", "Caltagiro", "Perugia", "Sorrento"];
const villes = (noms: string[], cultureId: string) => noms.map((name, k) => ({ id: `${cultureId}-${k}`, name, cultureId })) as unknown as AbstractWorld["sites"];

/** Les paires de lettres d'un nom, bords compris : l'oreille du test. */
const paires = (nom: string) => { const n = `^${nom.toLowerCase()}$`; return Array.from({ length: n.length - 1 }, (_, i) => n.slice(i, i + 2)); };
function oreille(noms: string[]) {
  const m = new Map<string, number>();
  for (const p of noms.flatMap(paires)) m.set(p, (m.get(p) ?? 0) + 1);
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  return (nom: string) => paires(nom).reduce((s, p) => s + Math.log(((m.get(p) ?? 0) + 0.5) / (total + 400)), 0);
}
/** La part des noms rangés chez le bon peuple par une oreille qui a entendu cent autres noms de chacun. */
function trier(a: Langue, b: Langue): number {
  const [oa, ob] = [oreille(cent(a, 1)), oreille(cent(b, 2))];
  const justes = cent(a, 3).filter((n) => oa(n) > ob(n)).length + cent(b, 4).filter((n) => ob(n) > oa(n)).length;
  return justes / 200;
}

describe("la langue de nommage d'un peuple (V4-37)", () => {
  it("la même graine donne les mêmes langues et les mêmes noms, une autre graine d'autres", () => {
    expect([...languesDuMonde(vide(7))]).toEqual([...languesDuMonde(vide(7))]);
    expect([...languesDuMonde(vide(7))]).not.toEqual([...languesDuMonde(vide(8))]);
    const l = languesDuMonde(vide(7)).get("c-0")!;
    expect(cent(l, 5)).toEqual(cent(l, 5));
    for (const langue of languesDuMonde(vide(7, 30)).values()) expect(() => zLangue.parse(langue)).not.toThrow();
  });

  it("à l'oreille, on range neuf noms sur dix chez le bon peuple", () => {
    let somme = 0;
    let n = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const l = [...languesDuMonde(vide(seed)).values()];
      for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { somme += trier(l[a], l[b]); n++; }
    }
    expect(somme / n).toBeGreaterThan(0.9);
  });

  it("apprise des villes de la carte, elle leur ressemble, et deux peuples restent distincts", () => {
    expect(NORD.length).toBeGreaterThanOrEqual(VILLES_POUR_APPRENDRE);
    const l = languesDuMonde({ seed: 3, cultures: peuples(2), sites: [...villes(NORD, "c-0"), ...villes(SUD, "c-1")] });
    const [nord, sud] = [l.get("c-0")!, l.get("c-1")!];
    expect(trier(nord, sud)).toBeGreaterThan(0.85);
    // Entraînée sur les villes, l'oreille reconnaît les gens.
    const [on, os] = [oreille(NORD), oreille(SUD)];
    expect(cent(nord, 9).filter((x) => on(x) > os(x)).length).toBeGreaterThan(70);
    expect(cent(sud, 9).filter((x) => os(x) > on(x)).length).toBeGreaterThan(70);
  });

  it("deux peuples parents ont des langues voisines : on les confond plus que deux étrangers", () => {
    let parents = 0;
    let etrangers = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const l = languesDuMonde(vide(seed, 4, { "c-1": "c-0" }));
      parents += trier(l.get("c-0")!, l.get("c-1")!);
      etrangers += trier(l.get("c-0")!, l.get("c-2")!);
      expect(l.get("c-1")).not.toEqual(l.get("c-0"));
    }
    expect(parents).toBeLessThan(etrangers - 1);
  });

  it("une parenté qui tourne en rond ne bloque rien", () => {
    expect(languesDuMonde(vide(2, 2, { "c-0": "c-1", "c-1": "c-0" })).size).toBe(2);
    expect(languesDuMonde(vide(2, 1, { "c-0": "c-9" })).size).toBe(1);
  });

  it("aucun nom imprononçable : jamais quatre consonnes, quatre voyelles ni trois lettres pareilles de suite, de trois à quatorze lettres", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const langues = [...languesDuMonde(vide(seed)).values()];
      langues.push(langueFille(langues[0], new SeededRng(seed)));
      for (const l of langues) for (const genre of ["people", "houses", "places"] as const) for (const nom of cent(l, seed, genre)) {
        expect(nom).toMatch(/^[A-Z][a-z]{2,13}$/);
        expect(nom.toLowerCase(), nom).not.toMatch(/[^aeiouy]{4}|[aeiou]{4}|(.)\1\1|quu|guu/);
      }
    }
  });

  it("une langue mêlée tient de ses deux mères, et ses noms se disent (V4-381)", () => {
    const [a, b] = [...languesDuMonde(vide(7, 2)).values()] as [Langue, Langue];
    const m = zLangue.parse(langueMelee(a, b, new SeededRng(5)));
    expect(m).toEqual(langueMelee(a, b, new SeededRng(5)));
    expect(m.nuclei).toEqual(a.nuclei);
    expect(m.codas).toEqual(b.codas);
    for (const mere of [a, b]) expect(m.onsets.some((o) => mere.onsets.includes(o))).toBe(true);
    const rng = new SeededRng(9);
    for (let k = 0; k < 50; k++) expect(syllabes(nommer(m, "people", rng)).length).toBeGreaterThanOrEqual(1);
  });
  it("nomLibre ne donne jamais deux fois le même nom", () => {
    const l = languesDuMonde(vide(1)).get("c-0")!;
    const pris = new Set<string>();
    const rng = new SeededRng(1);
    const noms = Array.from({ length: 500 }, () => nomLibre(l, "places", rng, pris));
    expect(new Set(noms.map((n) => n.toLowerCase())).size).toBe(500);
    expect(noms.filter((n) => /\d/.test(n))).toEqual([]);
  });

  it("découpe un nom en syllabes que l'on sait dire", () => {
    expect(syllabes("Bergamo").map((s) => s.o + s.v + s.c)).toEqual(["ber", "ga", "mo"]);
    expect(syllabes("Saint-Aubin").map((s) => s.o + s.v + s.c)).toEqual(["saint"]);
  });
});
