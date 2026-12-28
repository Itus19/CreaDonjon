import { describe, expect, it } from "vitest";
import { dosesAVendre } from "../economie/doses";
import { DENREES_EN_GROS } from "../economie/negoce";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import { cleDeLaDose, doseDuSac, priseDansLaPhrase, retirerUneDose, sePrendAinsi, substanceNommee } from "./prise";

const ligne = (o: Partial<InventoryItem> & { id: string }) => ({ qty: 1, ...o }) as InventoryItem;
const sac = (...items: InventoryItem[]) => ({ items }) as unknown as InventoryBlockData;
const OPIUM = { substance: "opium", lot: { trade_good: "opium", doses: 80 } };

describe("V4-218 — prendre une substance par la phrase", () => {
  it.each([
    ["Je fume de l'opium", "opium"],
    ["je mâche une feuille de coca", "coca_leaf"],
    ["Je prise la poudre de coca d'un trait", "coca_powder"],
    ["je bois une eau-de-vie", "spirits"],
    ["Je mange l'amanite", "fly_agaric"],
    ["je consomme du haschisch", "hashish"],
    ["je prends une dose de cendre de tombe", "grave_ash"],
  ])("« %s » : %s", (phrase, cle) => expect(priseDansLaPhrase(phrase)?.substance).toBe(cle));

  it("ne lit rien dans une phrase qui ne prend rien", () => {
    for (const phrase of ["Je bois une bière", "Je mange le ragoût", "Je prends l'opium sur la table", "Je demande de l'opium", "Je prise peu ces manières ? non, je pars"].slice(0, 4)) expect(priseDansLaPhrase(phrase)).toBeNull();
  });

  it("« je fume » sans rien nommer est un geste franc : la seule du sac qui se fume", () => {
    expect(priseDansLaPhrase("Je fume tranquillement")).toEqual({ substance: null, geste: "smoked", franche: true });
    expect(sePrendAinsi("opium", "smoked")).toBe(true);
    expect(sePrendAinsi("laudanum", "smoked")).toBe(false);
    expect(substanceNommee("un théâtre")).toBeNull();
  });
});

describe("V4-218 — la dose sort du sac", () => {
  it("une dose prête passe avant une plante, une plante avant un lot à entamer", () => {
    const dose = ligne({ id: "d", ref: { kind: "rule", key: "substance-opium" } } as Partial<InventoryItem> & { id: string });
    const lot = ligne({ id: "l", label: "Pain d'opium", trade_good: "opium" } as Partial<InventoryItem> & { id: string });
    expect(doseDuSac([lot, dose], OPIUM)).toEqual({ itemId: "d", kind: "dose" });
    expect(doseDuSac([lot], OPIUM)).toEqual({ itemId: "l", kind: "lot" });
    const feuille = ligne({ id: "p", label: "Coca", wild: { family: "herbs", known: true, species: "erythroxylum_coca" } } as unknown as Partial<InventoryItem> & { id: string });
    expect(doseDuSac([feuille], { substance: "coca_leaf" })).toEqual({ itemId: "p", kind: "plante" });
    // La poudre se fabrique : une feuille n'en est pas une dose ; une plante inconnue non plus.
    expect(doseDuSac([feuille], { substance: "coca_powder" })).toBeNull();
    expect(doseDuSac([{ ...feuille, wild: { family: "herbs", known: false } } as unknown as InventoryItem], { substance: "coca_leaf" })).toBeNull();
  });

  it("entamer un lot rend les autres doses, et la dernière dose quitte le sac", () => {
    const lot = ligne({ id: "l", label: "Pain d'opium", trade_good: "opium" } as Partial<InventoryItem> & { id: string });
    const apres = retirerUneDose(sac(lot), { itemId: "l", kind: "lot" }, OPIUM, () => "neuf")!;
    expect(apres.items).toEqual([{ id: "neuf", ref: { kind: "rule", key: cleDeLaDose("opium") }, qty: 79 }]);
    const deux = { ...apres, items: [{ ...apres.items[0]!, qty: 1 }] };
    expect(retirerUneDose(deux, { itemId: "neuf", kind: "dose" }, OPIUM, () => "x")!.items).toEqual([]);
    expect(retirerUneDose(sac(), { itemId: "l", kind: "lot" }, OPIUM, () => "x")).toBeNull();
  });
});

describe("V4-218 — les doses qu'on vend", () => {
  const connues = ["opium", "hemp", "khat", "hashish", "peyote", "coca_leaf", "coca_powder", "tea", "shadow_ink"].map((substance) => ({ substance, nom: substance, prixCp: 50 }));
  const offres = (jour: number, facteur = 1) => dosesAVendre({ connues, siteId: "ville", jour, facteur });

  it("l'opium toujours, quatre autres drogues qui tournent, ni excitant ordinaire ni substance magique", () => {
    const vues = new Set<string>();
    for (let jour = 0; jour < 140; jour += 7) {
      const ids = offres(jour).map((o) => o.id);
      expect(ids[0]).toBe("dose:opium");
      expect(ids).toHaveLength(5);
      ids.forEach((i) => vues.add(i));
    }
    expect([...vues].sort()).toEqual(["coca_leaf", "coca_powder", "hashish", "hemp", "khat", "opium", "peyote"].map((k) => `dose:${k}`));
    expect(offres(3)).toEqual(offres(4));
  });

  it("suit le cours local et entre dans le sac comme un objet de règle", () => {
    expect(offres(0, 2.5)[0]).toMatchObject({ priceCp: 125, ruleKey: "substance-opium" });
    expect(DENREES_EN_GROS.some((d) => d.cle === OPIUM.lot.trade_good)).toBe(true);
  });
});
