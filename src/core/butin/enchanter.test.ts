import { describe, expect, it } from "vitest";
import { MAGIE_D_ESSAI } from "../rules/magieEssai";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import { defaireDansLeSac, enchanterDansLeSac, joursDEtude, lireUnEnchantement, matieresDEnchanter, nomDuReglage, PHRASES_D_ENCHANTEMENT, poidsAuPlus, prixDeDefaire, prixDEnchanter, raterLEnchantement, sortDeLaPropriete, type Mage } from "./enchanter";
import { ligneDeGemme } from "./gemmes";
import { reglagesPossibles } from "./proprietes";
import { capaciteEmployee } from "./rarete";
import { TABLES_DU_BUTIN } from "./tables";

const sac = (...items: InventoryItem[]): InventoryBlockData => ({ __v: 1, items, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });
const arme = (made?: InventoryItem["made"], key = "longsword"): InventoryItem => ({ id: "e", qty: 1, ref: { kind: "rule", key }, ...(made ? { made } : {}) });
const fine = { material: "steel", craft: "master" as const, seed: 1 };
const p = (key: string) => TABLES_DU_BUTIN.proprietes.get(key)!;
const id = () => "neuf";
const mage = (propres: Record<string, number>, renfort = 0): Mage => ({ catalogue: MAGIE_D_ESSAI, lecteur: { propres }, renfort });
const nomme = (...noms: string[]) => () => noms;

describe("V4-412 — ce que coûte un sort qui reste", () => {
  it("un élément au niveau 9 pose une arme +1 dans la journée, et pas une +2 sans un long rituel", () => {
    const m = mage({ "i-strengthen": 12, "e-feu": 9 });
    expect(prixDEnchanter(m, p("might"), { tier: 1 })).toEqual({ cout: 9, competences: ["i-strengthen", "e-feu"], jours: 1, points: 9, tropHaut: null });
    expect(prixDEnchanter(m, p("might"), { tier: 2 })).toMatchObject({ cout: 12, jours: 8, points: 2, tropHaut: null });
    expect(prixDEnchanter(m, p("might"), { tier: 3 })).toMatchObject({ cout: 16, tropHaut: 3 });
  });
  it("la plus faible des deux compétences fait le plafond, et une magie qu'on n'a jamais pratiquée ne se pose pas", () => {
    expect(prixDEnchanter(mage({ "i-strengthen": 5, "e-feu": 9 }), p("might"), { tier: 1 }).jours).toBe(16);
    expect(prixDEnchanter(mage({ "i-harm": 12 }), p("strike_fire"), { tier: 1 }).tropHaut).not.toBeNull();
    expect(prixDEnchanter(mage({ "i-harm": 12, "e-eau": 12 }), p("strike_fire"), { tier: 1 }).competences).toEqual(["i-harm", "e-feu"]);
  });
  it("une source naturelle porte plus haut, et défaire ne paie pas la durée", () => {
    expect(prixDEnchanter(mage({ "i-strengthen": 9, "e-feu": 9 }, 2), p("might"), { tier: 2 }).jours).toBe(2);
    expect(prixDeDefaire(mage({ "i-undo": 6, "e-feu": 6 }), 6, "fire")).toMatchObject({ cout: 6, jours: 1 });
  });
  it("les gens du monde suivent la même règle : le poids qu'ils posent est celui d'un rituel mené seul", () => {
    for (let n = 3; n <= 20; n++) {
      const deCePoids = prixDeDefaire(mage({ "i-undo": n, "e-feu": n }), poidsAuPlus(n) + 6, "fire");
      expect(deCePoids).toMatchObject({ jours: 16, tropHaut: null });
      expect(prixDeDefaire(mage({ "i-undo": n, "e-feu": n }), poidsAuPlus(n) + 7, "fire").tropHaut).toBe(1);
    }
    expect(poidsAuPlus(1)).toBe(1);
  });
});

describe("V4-412 — poser, rater, défaire", () => {
  it("une propriété posée est connue de qui l'a posée ; une arme courante s'enchante aussi", () => {
    const issue = enchanterDansLeSac(sac(arme()), { itemId: "e", key: "glow" }, id);
    expect(issue).toMatchObject({ inventaire: { items: [{ id: "e", made: { craft: "common", props: [{ key: "glow", known: true }] } }] } });
  });
  it("ce qui dépasse la capacité, ce qui ne va pas là, et une seconde magie de la même sorte se refusent", () => {
    expect(enchanterDansLeSac(sac(arme({ ...fine, craft: "common" })), { itemId: "e", key: "might", set: { tier: 3 } }, id)).toMatchObject({ refus: { cause: "recipe", refus: { cause: "over_capacity", employee: 10 } } });
    expect(enchanterDansLeSac(sac(arme(fine)), { itemId: "e", key: "warding", set: { tier: 1 } }, id)).toMatchObject({ refus: { cause: "recipe", refus: { cause: "misfit" } } });
    expect(enchanterDansLeSac(sac(arme({ ...fine, props: [{ key: "might", set: { tier: 1 }, known: true }] })), { itemId: "e", key: "precision", set: { tier: 1 } }, id)).toMatchObject({ refus: { cause: "recipe", refus: { cause: "same_family" } } });
  });
  it("un objet qu'on n'a pas reconnu, une relique et une pile se refusent sans rien dire de ce qu'ils cachent", () => {
    const poser = (i: InventoryItem) => enchanterDansLeSac(sac(i), { itemId: "e", key: "glow" }, id);
    expect(poser(arme({ ...fine, props: [{ key: "might", set: { tier: 1 } }] }))).toEqual({ refus: { cause: "unknown_magic" } });
    expect(poser({ ...arme(fine), qty: 2 })).toEqual({ refus: { cause: "several" } });
    expect(poser({ id: "e", qty: 1, label: "Bout de ficelle" })).toEqual({ refus: { cause: "no_base" } });
  });
  it("raté, l'objet garde un défaut connu ; il se défait, un éveil non", () => {
    const { inventaire, defaut } = raterLEnchantement(sac(arme(fine)), "e", () => 0, id);
    expect(inventaire.items[0]!.made!.flaws).toEqual([{ key: defaut!.key, known: true }]);
    expect(defaireDansLeSac(inventaire, "e", defaut!.key, id)).toEqual({ inventaire: sac(arme(fine)) });
    expect(defaireDansLeSac(sac(arme({ ...fine, props: [{ key: "glow", known: true, awakened: true }] })), "e", "glow", id)).toEqual({ refus: { cause: "awakened" } });
    expect(defaireDansLeSac(sac(arme(fine)), "e", "glow", id)).toEqual({ refus: { cause: "not_there" } });
  });
  it("un défaut rend de la place : la capacité employée le compte", () => {
    const { inventaire } = raterLEnchantement(sac(arme({ ...fine, props: [{ key: "might", set: { tier: 1 }, known: true }] })), "e", () => 0, id);
    expect(capaciteEmployee(inventaire.items[0]!.made!, "longsword")).toBeLessThan(3);
  });
  it("une gemme taillée prend une magie que sa pierre contient ; ratée, elle se fêle ; d'une pile, une seule change", () => {
    const pile = sac(ligneDeGemme("g", { kind: "ruby", cut: "cut" }, 2));
    const issue = enchanterDansLeSac(pile, { itemId: "g", key: "strike_fire", set: { tier: 1 } }, id);
    expect(issue).toMatchObject({ inventaire: { items: [{ id: "g", qty: 1, gem: { cut: "cut" } }, { id: "neuf", qty: 1, gem: { prop: { key: "strike_fire" } } }] } });
    if ("refus" in issue) return;
    expect(enchanterDansLeSac(issue.inventaire, { itemId: "neuf", key: "glow" }, id)).toEqual({ refus: { cause: "gem_taken" } });
    expect(defaireDansLeSac(issue.inventaire, "neuf", "strike_fire", id)).toMatchObject({ inventaire: { items: [{ qty: 2, gem: { kind: "ruby" } }] } });
    expect(raterLEnchantement(pile, "g", () => 0, id).inventaire.items).toMatchObject([{ qty: 1 }, { gem: { cut: "cracked" } }]);
    expect(enchanterDansLeSac(sac(ligneDeGemme("g", { kind: "quartz", cut: "cut" })), { itemId: "g", key: "warding", set: { tier: 3 } }, id)).toMatchObject({ refus: { cause: "gem_capacity" } });
    expect(enchanterDansLeSac(sac(ligneDeGemme("g", { kind: "ruby", cut: "rough" })), { itemId: "g", key: "glow" }, id)).toEqual({ refus: { cause: "rough_gem" } });
  });
  it("les matières rares valent la moitié de ce que la magie ajoute", () => {
    const avant = sac(arme(fine));
    const apres = enchanterDansLeSac(avant, { itemId: "e", key: "might", set: { tier: 1 } }, id);
    expect("inventaire" in apres && matieresDEnchanter(avant, apres.inventaire, "e")).toBe(20_000);
  });
});

describe("V4-412 — la recette qu'on tire d'un objet", () => {
  it("une lame ardente donne « Blesser + Feu », quelle que soit sa force", () => {
    for (const set of reglagesPossibles(p("strike_fire").settings)) {
      expect(sortDeLaPropriete({ catalogue: MAGIE_D_ESSAI }, p("strike_fire"), set)).toMatchObject({ nom: "harm + Feu d'essai", sort: { cout: 1, competences: ["i-harm", "e-feu"] } });
    }
  });
  it("un sort enclos rend ce sort ; une magie qui ne se lance pas n'en rend aucun", () => {
    expect(sortDeLaPropriete({ catalogue: MAGIE_D_ESSAI }, p("stored_spell"), { spell: "shield" })).toEqual({ cle: "shield" });
    expect(sortDeLaPropriete({ catalogue: MAGIE_D_ESSAI }, p("might"), { tier: 1 })).toBeNull();
  });
  it("tout le fonds se lit sans erreur, et l'étude suit le poids", () => {
    const tirees = [...TABLES_DU_BUTIN.proprietes.values()].flatMap((x) => reglagesPossibles(x.settings).map((set) => sortDeLaPropriete({ catalogue: MAGIE_D_ESSAI }, x, set)));
    expect(tirees.filter(Boolean).length).toBeGreaterThan(20);
    expect(joursDEtude(3)).toBe(5);
  });
});

describe("V4-412 — la phrase", () => {
  const inv = sac(arme({ ...fine, props: [{ key: "strike_fire", set: { tier: 2 }, known: true }] }));
  const lire = (t: string, i = inv) => lireUnEnchantement(t, i, nomme("Épée longue de braise", "Épée longue"));
  it("chaque bouton se relit comme son geste", () => {
    for (const x of TABLES_DU_BUTIN.proprietes.values()) {
      for (const set of reglagesPossibles(x.settings)) {
        expect(lire(PHRASES_D_ENCHANTEMENT.enchanter("Épée longue de braise", nomDuReglage(x, set)))).toEqual({ kind: "enchanter", itemId: "e", key: x.key, ...(Object.keys(set).length > 0 ? { set } : {}) });
      }
    }
    expect(lire(PHRASES_D_ENCHANTEMENT.desenchanter("Épée longue de braise", "braise"))).toEqual({ kind: "desenchanter", itemId: "e", key: "strike_fire" });
    expect(lire(PHRASES_D_ENCHANTEMENT.etudier_magie("Épée longue de braise", "braise"))).toEqual({ kind: "etudier_magie", itemId: "e", key: "strike_fire" });
  });
  it("ce qui n'en parle pas ne se lit pas", () => {
    for (const t of ["J'étudie l'épée longue", "Je suis enchanté de vous rencontrer", "J'attaque avec l'épée longue de braise", "Je défais mon sac", "J'enchante l'assemblée avec ma voix"]) expect(lire(t)).toBeNull();
  });
});
