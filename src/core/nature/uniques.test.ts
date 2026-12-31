import { describe, expect, it } from "vitest";
import { soucheDeLUnique } from "../rules/creatureUnique";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import { grandMonde } from "../worldgen/history/grandMondeEssai";
import { celleQuiRode, combienDUniques, demandeLesCreatures, faiblesseQuOnRaconte, nomPropreDeLUnique, uniquesDuMonde } from "./uniques";

/** V5-45 — d'où sortent les créatures que personne n'a écrites. */
const histoire = (present: object, places: unknown[] = []) => ({ present, places }) as unknown as Pick<HistorySummary, "present" | "places">;
const an = MONDE_ESSAI.presentYear;

describe("d'un fait de l'histoire", () => {
  it("un sortilège raté, une terre maudite, la fin d'une puissance ; jamais une terre sacrée, un fait trop vieux ou une puissance qui règne", () => {
    const naissent = (present: object) => uniquesDuMonde({ ...MONDE_ESSAI, presentYear: 900 }, histoire(present)).map((u) => u.cause);
    expect(naissent({ prodigies: [["v-ostral", 1, 800, 800, 0]] })).toEqual(["magic_disaster"]);
    expect(naissent({ prodigies: [["v-ostral", 2, 500, 850, 0]] })).toEqual(["power_end"]);
    expect(naissent({ hallows: [["v-ostral", 0, 100]] })).toEqual(["cursed_place"]);
    for (const rien of [{}, { hallows: [["v-ostral", 1, 800]] }, { prodigies: [["v-ostral", 1, 500, 500, 0]] }, { prodigies: [["v-ostral", 2, 500, null, 0]] }, { prodigies: [["v-ostral", 0, 890, 895, 0]] }, { hallows: [["ailleurs", 0, 800]] }]) expect(naissent(rien)).toEqual([]);
    expect(uniquesDuMonde(MONDE_ESSAI, undefined)).toEqual([]);
  });
  it("quelques-unes par monde, jamais deux dans une région, toujours les mêmes", () => {
    const monde = grandMonde();
    const tous = histoire({ hallows: monde.sites.map((s) => [s.id, 0, monde.presentYear - 10]) });
    const uniques = uniquesDuMonde(monde, tous);
    expect(uniques).toHaveLength(3);
    expect(uniquesDuMonde(monde, tous)).toEqual(uniques);
    expect(new Set(uniques.map((u) => monde.sites.find((s) => s.id === u.siteId)!.regionId)).size).toBe(3);
    expect([5, 200, 681, 5000].map(combienDUniques)).toEqual([1, 1, 3, 5]);
  });
  it("celle qui a un lieu le garde ou rôde ; un amas et un colosse le gardent toujours", () => {
    const conduites = new Set<string>();
    for (let seed = 1; seed < 80; seed++) {
      const [u] = uniquesDuMonde({ ...MONDE_ESSAI, seed }, histoire({ hallows: [["v-ostral", 0, an - 50]] }, [[6, "Village mort", "v-ostral", 5, `famine:${an - 90}:v-ostral`, null, null]]));
      conduites.add(u!.lieuId ? "garde" : "rode");
      if (["amas", "colosse"].includes(u!.souche.plan)) expect(u!.lieuId).toBe("lieu:6:v-ostral");
      if (!u!.lieuId) expect(Array.from({ length: 60 }, (_, g) => celleQuiRode([u!], "v-ostral", g)).filter(Boolean).length).toBeGreaterThan(3);
      expect(celleQuiRode([u!], "v-hornver", 1)).toBeNull();
      expect(nomPropreDeLUnique(MONDE_ESSAI, u!)).toMatch(/^\p{Lu}/u);
    }
    expect(conduites.size).toBe(2);
  });
});

describe("ce qu'on en raconte", () => {
  it("la vraie faiblesse une fois sur trois, la même dans toute la ville", () => {
    const dits = Array.from({ length: 300 }, (_, i) => faiblesseQuOnRaconte({ id: `u${i}`, souche: soucheDeLUnique(i) }, 5, "v"));
    const vrais = dits.filter((d) => d === null).length;
    expect(vrais).toBeGreaterThan(70);
    expect(vrais).toBeLessThan(130);
    expect(faiblesseQuOnRaconte({ id: "u1", souche: soucheDeLUnique(1) }, 5, "v")).toBe(dits[1]);
  });
  it("on demande ce qui rôde ; une bière reste une bière", () => {
    for (const q of ["Une bête rôde-t-elle par ici ?", "Qu'est-ce qui rôde la nuit ?", "Y a-t-il un monstre dans les environs ?", "Que sais-tu de la créature ?"]) expect(demandeLesCreatures(q), q).toBe(true);
    for (const q of ["Je commande une bière", "J'attaque la bête", "Je monte la garde contre les monstres"]) expect(demandeLesCreatures(q), q).toBe(false);
  });
});
