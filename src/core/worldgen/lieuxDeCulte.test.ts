import { describe, expect, it } from "vitest";
import { offreDeSortPaye } from "../rules/sortsPayants";
import { zInfoboxBlockData } from "../schemas/blocks/infobox";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { foiDeLaPersonne, type FoiDeVille } from "./courants";
import { accueilDuLieu, culteCherche, direLAccueil, estUnCulteCache, foiEcrite, indiqueLeLieuCache, infoboxDuLieuCache, lieuxDeCulteCaches, lireLaFoi, phraseDesFois, PRIX_SELON_L_ACCUEIL, reponseSurLeLieuCache } from "./lieuxDeCulte";
import { placeTypeOf } from "./placePresence";

const foi = (name: string, status: FoiDeVille["status"], plus: Partial<FoiDeVille> = {}): FoiDeVille => ({ id: name, name, family: null, share: 3, status, ways: [], ...plus });
const SOLEIL = foi("Ordre du Soleil", "first", { share: 5 });
const RITE = foi("Rite d'Hornver", "tolerated", { family: "Ordre du Soleil", share: 2 });
const LUNE = foi("Culte de la Lune", "hidden");
const FOIS = [SOLEIL, RITE, LUNE];
const ville = (faiths?: FoiDeVille[], seed = 7): SettlementBlockData => ({
  __v: 1, seed, population: 6_000, zone: "ville", wealth: "correcte", biome: "grassland", peoples: [], trades: [], siteId: "burg-1",
  history_present: { stability: 0.8, famine: null, epidemic: null, refugees: 0, war: null, ...(faiths ? { faiths } : {}) },
});

describe("le lieu caché d'une foi pourchassée", () => {
  it("un par foi pourchassée, jamais pour les autres, et aucun sans fois", () => {
    expect(lieuxDeCulteCaches(ville(FOIS)).map((l) => l.foi)).toEqual([LUNE]);
    expect(lieuxDeCulteCaches(ville([SOLEIL, RITE]))).toEqual([]);
    expect(lieuxDeCulteCaches(ville())).toEqual([]);
    for (let seed = 0; seed < 60; seed++) {
      const noms = lieuxDeCulteCaches(ville([foi("a", "hidden"), foi("b", "hidden"), foi("c", "hidden")], seed)).map((l) => l.name);
      expect(new Set(noms).size).toBe(3);
    }
  });

  it("sa page se relit comme un lieu de culte, avec sa foi ; il n'a pas d'enseigne", () => {
    const box = zInfoboxBlockData.parse(infoboxDuLieuCache(lieuxDeCulteCaches(ville(FOIS))[0]!, "Hornver"));
    expect(placeTypeOf("La Cave aux cierges", box.entries)).toBe("temple");
    expect(foiEcrite(box.entries)).toBe("Culte de la Lune");
    expect(estUnCulteCache(ville(FOIS), { foi: "Culte de la Lune" })).toBe(true);
    expect(estUnCulteCache(ville(FOIS), { foi: "Ordre du Soleil" })).toBe(false);
    expect(estUnCulteCache(ville(FOIS), {})).toBe(false);
  });

  it("seuls les siens l'indiquent : toujours à qui partage leur religion, une fois sur trois aux autres", () => {
    const graines = Array.from({ length: 900 }, (_, i) => i * 7919);
    const siens = graines.filter((g) => foiDeLaPersonne(g, FOIS)?.id === LUNE.id);
    expect(siens.length).toBeGreaterThan(100);
    const lune = lireLaFoi("Culte de la Lune", FOIS);
    expect(siens.every((g) => indiqueLeLieuCache(LUNE, g, FOIS, lune))).toBe(true);
    const sefient = siens.filter((g) => indiqueLeLieuCache(LUNE, g, FOIS, null)).length / siens.length;
    expect(sefient).toBeGreaterThan(0.2);
    expect(sefient).toBeLessThan(0.47);
    expect(graines.filter((g) => !siens.includes(g)).some((g) => indiqueLeLieuCache(LUNE, g, FOIS, lune))).toBe(false);
  });
});

describe("la foi écrite sur une page", () => {
  it("se lit sous plusieurs étiquettes, et se reconnaît parmi celles de la ville", () => {
    expect(foiEcrite([{ label: "Divinité", value: "Culte de la Lune" }])).toBe("Culte de la Lune");
    expect(foiEcrite([{ label: "Métier", value: "Forge" }, { label: "Foi", value: "  " }])).toBeNull();
    expect(lireLaFoi("rite d'hornver", FOIS)).toBe(RITE);
    expect(lireLaFoi("Rite d'Hornver (Ordre du Soleil)", FOIS)).toBe(RITE);
    expect(lireLaFoi("Rite de Sorbe (Ordre du Soleil)", FOIS)).toEqual({ name: "Rite de Sorbe", family: "Ordre du Soleil", ways: [], status: null });
    expect(lireLaFoi(null, FOIS)).toBeNull();
  });
});

describe("le prix d'un soin selon la foi du lieu et celle du personnage", () => {
  const ailleurs = lireLaFoi("Les Neuf", FOIS);
  const prix = (lieu: FoiDeVille, pj: ReturnType<typeof lireLaFoi>) => {
    const accueil = accueilDuLieu(lieu, pj);
    if (accueil === "ferme") return null;
    const o = offreDeSortPaye({ niveau: 1, taille: "ville", composanteCoutPo: 10, facteur: PRIX_SELON_L_ACCUEIL[accueil] });
    return o.ok ? o.prixCp : null;
  };

  it("un quart de moins pour les siens, un quart de plus pour une autre foi, la table pour qui n'en dit aucune ou suit un courant parent", () => {
    // SRD : 50 po au niveau 1 ; les 10 po de composantes ne bougent pas.
    expect(prix(SOLEIL, SOLEIL)).toBe(3_750 + 1_000);
    expect(prix(SOLEIL, ailleurs)).toBe(6_250 + 1_000);
    expect(prix(SOLEIL, null)).toBe(5_000 + 1_000);
    expect(prix(RITE, SOLEIL)).toBe(5_000 + 1_000);
    expect(prix(LUNE, SOLEIL)).toBe(6_250 + 1_000);
  });

  it("une foi pourchassée n'est reçue que chez elle ; la pureté ferme la maison, la porte ouverte l'ouvre à tout le monde", () => {
    expect(accueilDuLieu(SOLEIL, LUNE)).toBe("ferme");
    expect(accueilDuLieu(LUNE, LUNE)).toBe("fidele");
    const pure = { ...SOLEIL, ways: ["purity"] };
    expect([accueilDuLieu(pure, null), accueilDuLieu(pure, RITE), accueilDuLieu(pure, SOLEIL)]).toEqual(["ferme", "ferme", "fidele"]);
    expect(accueilDuLieu({ ...SOLEIL, ways: ["open_doors"] }, ailleurs)).toBe("neutre");
  });

  it("la raison se dit quand le prix s'écarte ou qu'on refuse, et seulement là", () => {
    expect(direLAccueil("neutre", SOLEIL, null)).toBeNull();
    expect(direLAccueil("fidele", SOLEIL, SOLEIL)).toContain("même foi");
    expect(direLAccueil("autre", SOLEIL, ailleurs)).toContain("plus cher");
    expect(direLAccueil("ferme", SOLEIL, LUNE)).toContain("pourchassée");
    expect(direLAccueil("ferme", { ...SOLEIL, ways: ["purity"] }, null)).toContain("que les siens");
  });
});

describe("demander où prier, et les coutumes", () => {
  it("distingue le temple du culte caché, et laisse passer le reste", () => {
    for (const t of ["Où prier ?", "Je cherche un temple", "Où est la chapelle ?", "Quelles religions suit-on ici ?"]) expect(culteCherche(t, FOIS), t).toBe("ouvert");
    for (const t of ["Où se cache le culte interdit ?", "Je cherche un lieu de culte clandestin", "Où trouver le Culte de la Lune ?"]) expect(culteCherche(t, FOIS), t).toBe("cache");
    for (const t of ["Je regarde le temple", "Où est l'auberge ?", "Je prie en silence", "Je cherche une épée"]) expect(culteCherche(t, FOIS), t).toBeNull();
  });

  it("personne ne trahit qu'il y ait un culte caché, et les coutumes ne le nomment pas", () => {
    expect(reponseSurLeLieuCache(null)).toContain("S'il y en a un");
    const phrase = phraseDesFois(FOIS)!;
    expect(phrase).toContain("Ordre du Soleil");
    expect(phrase).toContain("On y admet aussi : Rite d'Hornver");
    expect(phrase).not.toContain("Lune");
    expect(phraseDesFois([])).toBeNull();
  });
});
