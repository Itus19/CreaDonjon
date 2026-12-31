import { describe, expect, it } from "vitest";
import { BIOMES } from "../worldgen/biomes";
import { zInventoryItem, type InventoryBlockData, type InventoryItem } from "../schemas/blocks/inventory";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { baseDe, valeurDe, valeurDeGemme } from "./objetAssemble";
import { dessertir, facteurDeGemme, gemmesDuMois, gisementDe, lireUnGesteDeGemme, ligneDeGemme, nomDeGemme, parleDeGemme, PHRASES_DE_GEMME, prixChezLeJoaillier, refusDeTailler, repriseDUneGemme, sertir, tailler, tirerUneGemme } from "./gemmes";
import { prixALEtal } from "./etals";
import { rareteDe } from "./rarete";
import type { Gemme, ObjetFait } from "./recette";
import { SORTES_DE_GEMMES, TABLES_DU_BUTIN } from "./tables";

const ville = (plus: object = {}) => zSettlementBlockData.parse({ __v: 1, seed: 7, population: 6000, zone: "ville", wealth: "correcte", biome: "savanna", resources: ["precious"], peoples: [], trades: [], ...plus });
const cote = (facteur: number) => ({ niveau: "ordinaire" as const, facteur, raison: null });
const rubis: Gemme = { kind: "ruby", cut: "rough" };
const epee: ObjetFait = { material: "steel", craft: "fine", traits: ["socketed"], seed: 1 };
const ligne = (id: string, made: ObjetFait): InventoryItem => ({ id, qty: 1, ref: { kind: "rule", key: "longsword" }, made });
const sac = (...items: InventoryItem[]): InventoryBlockData => ({ __v: 1, items, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });
const lame = { arme: { isRanged: false }, armure: false };

describe("le gisement et le prix", () => {
  it("chaque contrée peut donner au moins une sorte, et seule une ville qui en tire en a", () => {
    for (const biome of BIOMES) expect(gisementDe(ville({ biome })).length, biome).toBeGreaterThan(0);
    expect(gisementDe(ville({ resources: ["metal"] }))).toEqual([]);
    expect(gisementDe(ville())).toEqual(gisementDe(ville()));
  });
  it("une sorte coûte moins cher où l'on en tire du sol", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const ici = ville({ seed });
      for (const kind of gisementDe(ici)) {
        expect(facteurDeGemme(kind, ici, cote(1))).toBeLessThan(facteurDeGemme(kind, ville({ seed, resources: [] }), cote(1)));
      }
    }
  });
  it("acheter à un joaillier pour revendre dans la même ville ne rapporte jamais", () => {
    for (const s of SORTES_DE_GEMMES) for (const cut of ["cracked", "rough", "cut", "fine", "perfect"] as const) for (const f of [0.5, 1, 3]) for (const m of [0.5, 0.8, 1, 1.3, 2]) {
      const g: Gemme = { kind: s.key, cut, prop: { key: "strike_fire" } };
      for (const resources of [[], ["precious"]]) for (const politique of [undefined, "tax", "price_cap"] as const) {
        const c = { ...cote(f), ...(politique ? { politique } : {}) };
        const achat = prixChezLeJoaillier(g, ville({ resources }), c, m);
        for (const aQui of ["joaillier", "connaisseur"] as const) expect(repriseDUneGemme(g, ville({ resources }), c, aQui, 2 / m)).toBeLessThanOrEqual(achat);
      }
    }
  });
  it("l'étal du mois se retire à l'identique, sans ce qui est parti", () => {
    const p = { ville: ville(), lieu: "l", jour: 3, metier: "bijou" as const, marche: null };
    const pieces = gemmesDuMois(p);
    expect(pieces.length).toBeGreaterThan(2);
    expect(gemmesDuMois(p)).toEqual(pieces);
    const parti = pieces[0]!.rang;
    expect(gemmesDuMois({ ...p, entames: [{ lieu: "l", mois: 0, pris: [parti] }, { lieu: "l", mois: 1, pris: [parti] }] }).map((x) => x.rang)).not.toContain(parti);
    expect(gemmesDuMois({ ...p, metier: "forge" })).toEqual([]);
    // Personne au hameau n'a de quoi payer un diamant venu de loin.
    for (let seed = 0; seed < 40; seed++) for (const x of gemmesDuMois({ ...p, ville: ville({ seed, population: 200, resources: [] }) })) expect(TABLES_DU_BUTIN.gemmes.get(x.gem.kind)!.value_cp).toBeLessThanOrEqual(20_000);
  });
});

describe("la taille", () => {
  const moyenne = (niveau: number) => Array.from({ length: 20 }, (_, i) => valeurDeGemme(tailler(rubis, i + 1, niveau))).reduce((a, b) => a + b, 0) / 20;
  it("la Joaillerie rend la taille meilleure en moyenne", () => {
    for (let n = 0; n < 15; n++) expect(moyenne(n + 1)).toBeGreaterThanOrEqual(moyenne(n));
    expect(moyenne(12)).toBeGreaterThan(moyenne(4));
  });
  it("une taille ratée fêle la pierre et divise sa valeur", () => {
    const ratee = tailler(rubis, 1, 3);
    expect(ratee.cut).toBe("cracked");
    expect(valeurDeGemme(ratee)).toBeLessThanOrEqual(valeurDeGemme(rubis) / 2);
  });
  it("seule une pierre brute se taille, et une pierre difficile demande du métier", () => {
    expect(refusDeTailler({ kind: "ruby", cut: "cut" }, 20)).toMatch(/déjà taillé/);
    expect(refusDeTailler(rubis, 5)).toMatch(/métier/);
    expect(refusDeTailler(rubis, 12)).toBeNull();
  });
});

describe("le sertissage", () => {
  const feu: Gemme = { kind: "ruby", cut: "fine", prop: { key: "bulwark" } };
  const frappe: Gemme = { kind: "ruby", cut: "cut", prop: { key: "nightblade" } };
  it("sertir puis retirer rend l'objet et la gemme tels qu'avant", () => {
    const avant = sac(ligne("e", epee), ligneDeGemme("g", frappe), ligneDeGemme("h", { kind: "pearl", cut: "cut" }, 2));
    const serti = sertir(avant, { objet: "e", gemme: "g", ...lame });
    if ("refus" in serti) throw new Error(serti.refus);
    expect(serti.inventaire.items.map((i) => i.id)).toEqual(["e", "h"]);
    const apres = dessertir(serti.inventaire, "e", () => "g");
    if ("refus" in apres) throw new Error(apres.refus);
    expect(apres.inventaire.items.find((i) => i.id === "e")).toEqual(avant.items[0]);
    expect(apres.inventaire.items.find((i) => i.id === "g")).toEqual(avant.items[1]);
    // Une pierre d'une pile : la pile rend la sienne et la reprend.
    const pile = sertir(avant, { objet: "e", gemme: "h", ...lame });
    if ("refus" in pile) throw new Error(pile.refus);
    expect(dessertir(pile.inventaire, "e", () => "x")).toEqual({ inventaire: avant });
  });
  it("sa magie compte dans la rareté et la valeur de l'objet", () => {
    const serti = sertir(sac(ligne("e", epee), ligneDeGemme("g", frappe)), { objet: "e", gemme: "g", ...lame });
    if ("refus" in serti) throw new Error(serti.refus);
    const [e] = serti.inventaire.items;
    expect(rareteDe(epee)).toBeNull();
    expect(rareteDe(e!.made!)).not.toBeNull();
    expect(baseDe(e!)).toBe("longsword");
    // Sertir ou retirer ne crée pas d'or, même sur un objet déjà enchanté.
    expect(valeurDe(e!, 1500)).toBe(valeurDe(ligne("e", epee), 1500) + valeurDeGemme(frappe));
    const riche: ObjetFait = { ...epee, props: [{ key: "might", set: { tier: 2 } }] };
    expect(valeurDe(ligne("e", { ...riche, gem: frappe }), 1500)).toBe(valeurDe(ligne("e", riche), 1500) + valeurDeGemme(frappe));
  });
  it("à l'étal, la pierre d'un objet se paie à son cours, jamais à celui du fer", () => {
    const [nu, serti] = [ligne("e", epee), ligne("e", { ...epee, gem: frappe })];
    for (const cours of [0.5, 1, 3]) for (const m of [0.5, 1, 1.5]) for (const precieux of [0.5, 1, 3]) {
      expect(prixALEtal(serti, 1500, cours, m, precieux) - prixALEtal(nu, 1500, cours, m, precieux)).toBeGreaterThanOrEqual(repriseDUneGemme(frappe, null, cote(precieux), "connaisseur"));
    }
  });
  it("refuse, en mots, ce qui dépasse la capacité, ce qui ne va pas là et un chaton absent ou pris", () => {
    const lourd: ObjetFait = { ...epee, material: "iron", craft: "careful", props: [{ key: "might", set: { tier: 2 } }] };
    const essai = (made: ObjetFait, g: Gemme) => { const r = sertir(sac(ligne("e", made), ligneDeGemme("g", g)), { objet: "e", gemme: "g", ...lame }); return "refus" in r ? r.refus : null; };
    expect(essai(lourd, { kind: "ruby", cut: "cut", prop: { key: "strike_fire" } })).toMatch(/magie/);
    expect(essai(epee, feu)).toMatch(/n'agit pas/);
    expect(essai({ ...epee, traits: [] }, rubis)).toMatch(/chaton/);
    expect(essai({ ...epee, gem: rubis }, rubis)).toMatch(/déjà/);
    expect(essai(epee, rubis)).toMatch(/brute|taillée/);
  });
});

describe("la pierre", () => {
  it("se nomme avec sa taille, accordée", () => {
    expect([rubis, { kind: "pearl", cut: "cut" } as const, { kind: "opal", cut: "cracked" } as const, { kind: "diamond", cut: "perfect" } as const].map((g) => nomDeGemme(g))).toEqual(["Rubis brut", "Perle taillée", "Opale fêlée", "Diamant de taille parfaite"]);
    expect(nomDeGemme({ kind: "onyx", cut: "fine", prop: { key: "nightblade" } })).toBe("Onyx de taille fine (nuit)");
  });
  it("tirée, elle tient sous la somme et ne porte que ce que sa sorte contient", () => {
    for (let graine = 0; graine < 200; graine++) {
      const g = tirerUneGemme({ niveau: 12, plafondCp: 60_000, magie: 500 }, graine);
      if (!g) continue;
      expect(valeurDeGemme(g)).toBeLessThanOrEqual(60_000);
      expect(rareteDe({ gem: g }) === "legendary").toBe(false);
      expect(zInventoryItem.safeParse(ligneDeGemme("g", g)).success).toBe(true);
    }
    expect(tirerUneGemme({ niveau: 1, plafondCp: 1, magie: 0 }, 1)).toBeNull();
  });
  it("le schéma refuse une gemme posée sur un autre objet", () => {
    expect(zInventoryItem.safeParse({ ...ligne("e", epee), gem: rubis }).success).toBe(false);
  });
});

describe("la phrase", () => {
  const mes = [{ id: "g", nom: "Rubis brut", kind: "ruby" }, { id: "p", nom: "Perle taillée", kind: "pearl" }];
  const objets = [{ id: "e", noms: ["Épée longue d'acier"] }];
  const lire = (t: string) => lireUnGesteDeGemme(t, { gemmes: mes, objets });
  it("lit tailler, sertir et retirer", () => {
    expect(lire("Je taille le rubis brut")).toEqual({ kind: "tailler", gemId: "g" });
    expect(lire("Je sertis la perle taillée dans l'épée longue d'acier")).toEqual({ kind: "sertir", gemId: "p", itemId: "e" });
    expect(lire("Je retire la perle de l'épée longue d'acier")).toEqual({ kind: "dessertir", itemId: "e" });
    expect(lire("Je retire mon manteau")).toBeNull();
    expect(lire("Je taille une branche")).toBeNull();
    expect(lire("Je ramasse une pierre de bonne taille")).toBeNull();
    expect(lire(PHRASES_DE_GEMME.tailler("Rubis brut"))).toEqual({ kind: "tailler", gemId: "g" });
    expect(lire(PHRASES_DE_GEMME.sertir("Perle taillée", "Épée longue d'acier"))).toEqual({ kind: "sertir", gemId: "p", itemId: "e" });
    expect(lire(PHRASES_DE_GEMME.dessertir("Épée longue d'acier"))).toEqual({ kind: "dessertir", itemId: "e" });
  });
  it("sans le sac, reconnaît qu'on parle d'une gemme, et rien d'autre", () => {
    for (const oui of ["Je taille le rubis", "Je sertis la perle dans ma bague", "J'enlève l'opale du sceptre", PHRASES_DE_GEMME.dessertir("Dague")]) expect(parleDeGemme(oui), oui).toBe(true);
    for (const non of ["Je taille une branche", "Je retire la pierre qui bloque la porte", "Je ramasse une pierre de bonne taille", "Je regarde le rubis"]) expect(parleDeGemme(non), non).toBe(false);
  });
});
