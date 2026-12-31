import { describe, expect, it } from "vitest";
import type { DenreeAuMarche, Marche } from "../economie/prix";
import { FAMILLES_DE_DENREES, type FamilleDeDenree } from "../economie/familles";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { MORES_AXES } from "../worldgen/moeurs";
import { NOUVELLES_VALEURS } from "../worldgen/valeurs";
import { somme } from "./comptes";
import { embaucher, fonctionDEmployeur, paroleDEmploi } from "./employer";
import { METIERS_DE_COMMERCE, zFonctionTenue, type FonctionTenue, type PrixDeCommerce } from "./fonction";
import { paroleDeBien } from "./posseder";
import {
  fonctionDeCommerce, metiersPossibles, ouvrageDUneMain, ouvrir, panneDeMatiere, paroleDeCommerce, partager, prixDuVoisin, reglerLeCommerce, rueDe, saisonDeCommerce, vivreUnCommerce, voisinDe,
  type PourTenir,
} from "./tenir";
import { villeDesFonctions, type VilleDesFonctions } from "./ville";

const page = zSettlementBlockData.parse({
  __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "modeste", biome: "grassland",
  history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 } },
});
const ville = villeDesFonctions(page);
const marche = (plus: Partial<Record<FamilleDeDenree, Partial<DenreeAuMarche>>> = {}): Marche =>
  Object.fromEntries(FAMILLES_DE_DENREES.map((f) => [f, { niveau: "ordinaire", facteur: 1, raison: null, ...plus[f] }])) as unknown as Marche;
const nom = (g: number) => `Voisin ${g % 100}`;
const murs = { id: "owner:cite:shop:craftsmen", cityId: "cite", quartier: "craftsmen" as const };
const forge = (decisions: Record<string, string> = {}, seedDuVoisin = 3): FonctionTenue => ({
  fonction: { ...fonctionDeCommerce("forge", murs, "Ta forge"), decisions }, depuis: 0, aCompter: 1, duCp: 0, coffreCp: 0, commerce: ouvrir("forge", ["smiths-tools"], voisinDe(seedDuVoisin, nom)),
});
const equipe = (n: number): FonctionTenue => {
  let t: FonctionTenue = { fonction: fonctionDEmployeur("cite", "Tes gens"), depuis: 0, aCompter: 1, duCp: 0, coffreCp: 0 };
  for (let k = 0; k < n; k++) t = embaucher(t, { nom: `Main ${k}`, seed: 100 + k, talent: "fair" }, { saison: 0, places: 6 }) as FonctionTenue;
  return t;
};
const POUR: PourTenir = { saison: 2, bourseCp: 10_000_000, ville, page, marche: marche(), graine: 7, places: 6, vies: new Map(), amities: new Map(), nom };
const passer = (t: FonctionTenue, e: FonctionTenue | null, combien: number, plus: Partial<PourTenir> = {}) => {
  let [tenue, gens]: [FonctionTenue | null, FonctionTenue | null] = [t, e];
  const vues = [];
  for (let k = 0; tenue && k < combien; k++) {
    const r = vivreUnCommerce(tenue, gens, { ...POUR, ...plus, saison: tenue.aCompter + 1 });
    vues.push(r);
    [tenue, gens] = [r.tenue, r.equipe];
  }
  return vues;
};

describe("tenir un commerce (V4-295)", () => {
  it("une saison rend un compte : produit, vendu, payé, resté ; et l'argent suit", () => {
    const r = vivreUnCommerce(forge(), equipe(3), POUR);
    const [s] = r.saisons;
    expect(r.saisons).toHaveLength(1);
    expect(s!.produitCp).toBeGreaterThan(0);
    expect(s!.produitCp).toBe(s!.venduCp + s!.resteCp + s!.gateCp);
    expect(r.gagesCp).toBeGreaterThan(0);
    expect(r.bourseCp).toBe(s!.compte.soldeCp - r.gagesCp);
    expect(r.tenue!.commerce!.reserveCp).toBe(s!.resteCp);
    expect(r.tenue!.aCompter).toBe(2);
    expect(r.equipe!.aCompter).toBe(2);
    expect(zFonctionTenue.safeParse(r.tenue).success).toBe(true);
    expect(vivreUnCommerce(forge(), equipe(3), POUR)).toEqual(r);
  });

  it("baisser son prix prend de la clientèle au voisin, qui réagit", () => {
    const vues = passer(forge({ price: "low" }), equipe(4), 3);
    const rue = rueDe("forge", ville, marche());
    const parts = (prix: PrixDeCommerce) => partager(rue.demande, [{ mains: 4.5, prix }, { mains: 2, prix: "usual" }, { mains: rue.autres, prix: "usual" }]);
    expect(parts("low")[0]).toBeGreaterThan(parts("usual")[0]!);
    expect(parts("low")[1]).toBeLessThan(parts("usual")[1]!);
    expect(vues.flatMap((v) => v.voisin)[0]).toEqual({ quoi: "baisse", nom: "Voisin 3" });
    expect(vues[2]!.tenue!.commerce!.voisin.prix).toBe("low");
    // Sans la baisse, il ne bouge pas la première saison.
    expect(passer(forge(), equipe(4), 1)[0]!.voisin).toEqual([]);
  });

  it("chaque voisin a son caractère, et un corps de métier l'empêche de casser les prix", () => {
    const rue = rueDe("forge", ville, marche());
    const enFace = { mains: 4.5, prix: "low" as const };
    expect(prixDuVoisin(voisinDe(3, nom), { rue, enFace, metier: "forge", corps: true })).toBe("usual");
    // Devant la même baisse, l'un suit au premier client parti, l'autre attend.
    const suivent = (mains: number) => Array.from({ length: 80 }, (_, k) => prixDuVoisin(voisinDe(k, nom), { rue: { demande: 8, autres: 4 }, enFace: { mains, prix: "low" }, metier: "forge", corps: false })).filter((x) => x === "low").length;
    const vus = [3.2, 3.3, 3.4, 3.5, 3.6, 3.7].map(suivent);
    expect(vus.some((n) => n > 0 && n < 80)).toBe(true);
    expect([...vus].sort((x, y) => x - y)).toEqual(vus);
  });

  it("sans clientèle un an, le voisin ferme ; puis quelqu'un reprend", () => {
    const hameau: VilleDesFonctions = { ...ville, population: 200 };
    const faits = passer(forge({ price: "low" }), equipe(6), 12, { ville: hameau }).flatMap((v) => v.voisin.map((f) => f.quoi));
    expect(faits).toContain("ferme");
    expect(faits.indexOf("ouvre")).toBeGreaterThan(faits.indexOf("ferme"));
  });

  it("une route coupée arrête l'atelier : on vend la réserve, puis plus rien", () => {
    const coupe = marche({ iron: { niveau: "rare", facteur: 1.5, raison: "bande" } });
    expect(panneDeMatiere("forge", coupe)).toBe("route");
    expect(panneDeMatiere("bakery", coupe)).toBeNull();
    const plein = { ...forge(), commerce: { ...forge().commerce!, reserveCp: 5_000 } };
    const vues = passer(plein, null, 2, { marche: coupe });
    expect(vues.map((v) => v.saisons[0]!.produitCp)).toEqual([0, 0]);
    expect(vues[0]!.saisons[0]!.venduCp).toBeGreaterThan(0);
    expect(metiersPossibles([], coupe)).not.toContain("forge");
  });

  it("la clientèle vient de la ville : sa taille, sa richesse, ce qui y abonde", () => {
    const vend = (v: VilleDesFonctions, m = marche()) => {
      const rue = rueDe("forge", v, m);
      return partager(rue.demande, [{ mains: 3, prix: "usual" }, { mains: 2, prix: "usual" }, { mains: rue.autres, prix: "usual" }])[0]!;
    };
    expect(vend({ ...ville, population: 40_000 })).toBeGreaterThan(vend(ville));
    expect(vend({ ...ville, services: { ...ville.services!, richesse: 1.4 } })).toBeGreaterThan(vend(ville));
    expect(vend(ville, marche({ craft: { niveau: "surabondant" } }))).toBeLessThan(vend(ville));
  });

  it("un corps de métier fixe le prix et prend sa cotisation ; l'impôt se paie sur ce qui rentre", () => {
    const tenus: VilleDesFonctions = { ...ville, secteurs: { workshops: { retient: 0.4, entry: "guild_closed", owner: "guild" } }, impot: { base: "sales", tort: 1 } };
    const de = (price: string) => vivreUnCommerce(forge({ price }), equipe(2), { ...POUR, ville: tenus }).saisons[0]!;
    expect(de("low").venduCp).toBe(de("usual").venduCp);
    expect(de("usual").compte.couts.map((l) => l.quoi)).toEqual(expect.arrayContaining(["due_above", "tax"]));
  });

  it("le même calcul pour un PNJ : mêmes mains, même prix, même graine, même compte", () => {
    const f = fonctionDeCommerce("forge", murs, "Le voisin");
    const compte = (qui: string) => saisonDeCommerce({ f: { ...f, nom: qui }, metier: "forge", mains: 2, prix: "usual", reserveCp: 0, clientele: 2, v: ville, marche: marche(), graine: 9 });
    expect(compte("Ilan")).toEqual(compte("Brann"));
  });

  it("des mains en font vivre d'autres : employer rapporte, sans enrichir en un an", () => {
    const parSaison = (n: number) => {
      const vues = Array.from({ length: 20 }, (_, g) => passer(forge(), n > 0 ? equipe(n) : null, 4, { graine: g })).flat();
      return vues.reduce((s, v) => s + v.bourseCp, 0) / vues.length;
    };
    const [seul, trois] = [parSaison(0), parSaison(3)];
    expect(seul).toBeGreaterThan(0);
    expect(trois).toBeGreaterThan(seul);
    expect(trois).toBeLessThan(2 * ouvrageDUneMain("forge", ville));
  });

  it("loin de là, sans personne, rien ne se fait ; sans murs, il ferme", () => {
    const r = vivreUnCommerce(forge(), null, { ...POUR, saison: 4 });
    expect(r.saisons.map((s) => s.produitCp > 0)).toEqual([true, false]);
    expect(r).toMatchObject({ tenue: null, seul: true });
    // V4-297 : confié, il tourne sans lui.
    expect(vivreUnCommerce(forge(), null, { ...POUR, saison: 4, gere: "fair" }).saisons.every((s) => s.produitCp > 0)).toBe(true);
    expect(vivreUnCommerce(forge(), null, { ...POUR, places: 0 }).tenue).toBeNull();
  });

  it("les phrases : chaque geste se comprend, et ne parle ni de murs ni de gages", () => {
    const dites = {
      "J'ouvre une forge dans mon échoppe.": "ouvrir", "Je baisse les prix de ma forge.": "baisser", "Je monte les prix de mon commerce.": "monter", "Je reviens aux prix d'usage dans mon commerce.": "usuel",
      "Je fais plus de réserves dans mon commerce.": "stocker", "Je fais moins de réserves dans mon commerce.": "alleger", "J'achète de meilleurs outils pour mon commerce.": "outiller", "Je ferme mon commerce.": "fermer",
    };
    for (const [texte, geste] of Object.entries(dites)) {
      expect(paroleDeCommerce(texte)?.geste, texte).toBe(geste);
      expect(paroleDeBien(texte), texte).toBeNull();
      expect(paroleDEmploi(texte), texte).toBeNull();
    }
    for (const texte of ["J'ouvre la porte de la forge.", "Je ferme la porte.", "Je baisse mon arme dans la taverne.", "J'ouvre une bouteille dans mon échoppe.", "Je demande le prix de l'épée."]) expect(paroleDeCommerce(texte), texte).toBeNull();
    expect(reglerLeCommerce(forge({ price: "low" }), "baisser")).toBeNull();
    expect(METIERS_DE_COMMERCE.every((m) => ouvrageDUneMain(m, ville) > 0)).toBe(true);
    expect(somme([])).toBe(0);
  });

  it("V4-301 : ruiné par le personnage, on sait de qui c'est la vie et à qui la faute", () => {
    const f = forge({ price: "low" });
    const enFace = { ...f, commerce: { ...f.commerce!, voisin: { ...f.commerce!.voisin, id: "odile", nom: "Odile" } } };
    const fermeture = passer(enFace, equipe(6), 12, { ville: { ...ville, population: 200 } }).flatMap((v) => v.voisin).find((x) => x.quoi === "ferme");
    expect(fermeture).toEqual({ quoi: "ferme", nom: "Odile", id: "odile", parToi: true });
  });
});
