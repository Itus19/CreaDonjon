import { describe, expect, it } from "vitest";
import { offreDuConnaisseur, goutsDeLObjet } from "../economie/connaisseurs";
import type { DenreeAuMarche, Marche } from "../economie/prix";
import { FAMILLES_DE_DENREES } from "../economie/familles";
import { FACTEURS_DE_MARCHANDAGE } from "../economie/negoce";
import type { InventoryItem } from "../schemas/blocks/inventory";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { BASES } from "./bases";
import { etalDuMois, metierDeLAtelier, prendreALEtal, prixALEtal } from "./etals";
import { valeurDe } from "./objetAssemble";
import { rareteDe } from "./rarete";
import { FACTURES, type ObjetFait } from "./recette";
import { famillesDeBase } from "./tables";

const ville = (seed: number, population: number, plus: Partial<SettlementBlockData> = {}): SettlementBlockData =>
  ({ __v: 1, seed, population, zone: "bourg", wealth: "correcte", biome: "grassland", peoples: [], trades: [], ...plus }) as SettlementBlockData;
const magique = (seed: number, population: number) => ville(seed, population, { wealth: "reputee", history_present: { magic: "everywhere" } as SettlementBlockData["history_present"] });
const ligne = (key: string, made: ObjetFait): InventoryItem => ({ id: "x", qty: 1, ref: { kind: "rule", key }, made }) as InventoryItem;
const marcheOu = (fer: Partial<DenreeAuMarche>): Marche =>
  Object.fromEntries(FAMILLES_DE_DENREES.map((f) => [f, { niveau: "ordinaire", facteur: 1, raison: null, politique: null, ...(f === "iron" ? fer : {}) }])) as unknown as Marche;
const epee = (craft: ObjetFait["craft"] = "common", material = "iron"): InventoryItem => ligne("longsword", { material, craft, seed: 1 });

describe("prixALEtal", () => {
  it("le fer coûte plus cher là où il manque, et la facture se paie", () => {
    const [ici, laBas] = [1, 2].map((cours) => prixALEtal(epee(), 1_500, cours));
    expect(ici).toBe(1_500);
    expect(laBas).toBe(3_000);
    expect(prixALEtal(epee("fine"), 1_500)).toBe(7_500);
  });

  it("acheter à un étal pour revendre à un connaisseur ne rapporte jamais, même en marchandant, même d'une ville à l'autre", () => {
    let vus = 0;
    for (let g = 0; g < 400; g++) {
      for (const { objet: { made, base } } of etalDuMois({ ville: magique(g, 30_000), lieu: "marche", jour: 1 })) {
        const rarete = rareteDe(made);
        if (!rarete) continue;
        vus++;
        const item = ligne(base.key, made);
        for (const cours of [0.5, 1, 3]) {
          const achat = prixALEtal(item, base.prixCp, cours, FACTEURS_DE_MARCHANDAGE.achat.belle);
          const o = offreDuConnaisseur({ estimation: valeurDe(item, base.prixCp), gouts: goutsDeLObjet({ rarete, categorie: "Weapon" }), gout: "arms", bourseCp: 1e12, rivaux: ["arms", "arms", "relics"], facteur: FACTEURS_DE_MARCHANDAGE.vente.belle });
          expect("offreCp" in o ? o.offreCp : 0).toBeLessThanOrEqual(achat);
        }
      }
    }
    expect(vus).toBeGreaterThan(50);
  });
});

describe("etalDuMois", () => {
  it("l'étal d'un hameau n'a pas de facture de maître, sur cent hameaux et une année", () => {
    const riche = { wealth: "reputee", history_present: { society: { institutions: [{ key: "craft_guilds", since: 0 }, { key: "school", since: 0 }] }, traces: [{ key: "new_trades", since: 0 }] } } as unknown as Partial<SettlementBlockData>;
    for (let g = 0; g < 100; g++)
      for (let m = 0; m < 12; m++)
        for (const metier of [undefined, "forge"] as const)
          for (const p of etalDuMois({ ville: ville(g, 300, riche), lieu: "l", jour: m * 30 + 1, ...(metier ? { metier } : {}) })) expect(["master", "masterpiece"]).not.toContain(p.objet.made.craft);
  });

  it("l'atelier d'une personne de haut niveau a de plus belles pièces que celui d'un bourg", () => {
    const moyenne = (population: number) => {
      const crans = Array.from({ length: 60 }, (_, g) => etalDuMois({ ville: ville(g, population), lieu: "f", jour: 1, metier: "forge" })).flat().map((p) => FACTURES.indexOf(p.objet.made.craft));
      return crans.reduce((a, b) => a + b, 0) / crans.length;
    };
    expect(moyenne(40_000)).toBeGreaterThan(moyenne(900) + 0.5);
  });

  it("la forge vend des lames et des armures ; le même mois rend le même étal, le mois suivant un autre", () => {
    const lire = (jour: number) => etalDuMois({ ville: ville(4, 9_000), lieu: "f", jour, metier: "forge" });
    expect(lire(1).length).toBeGreaterThan(2);
    for (const p of lire(1)) expect(["blade", "metal_armor"]).toContain(famillesDeBase(p.objet.base.key)[0]);
    expect(lire(29)).toEqual(lire(1));
    expect(lire(31)).not.toEqual(lire(1));
  });

  it("une pièce prise ne se revend pas ; le mois d'après, l'étal est regarni", () => {
    const v = ville(4, 9_000);
    const avant = etalDuMois({ ville: v, lieu: "m", jour: 3 });
    const entames = prendreALEtal(undefined, { lieu: "m", jour: 3, rang: avant[0]!.rang });
    expect(etalDuMois({ ville: v, lieu: "m", jour: 4, entames })).toEqual(avant.slice(1));
    expect(prendreALEtal(entames, { lieu: "m", jour: 5, rang: 9 })).toEqual([{ lieu: "m", mois: 0, pris: [avant[0]!.rang, 9] }]);
    expect(prendreALEtal(entames, { lieu: "ailleurs", jour: 40, rang: 0 })).toEqual([{ lieu: "ailleurs", mois: 1, pris: [0] }]);
  });

  it("le fer introuvable ou interdit n'est sur aucun étal", () => {
    for (const fer of [{ niveau: "penurie" }, { politique: "ban" }] as Partial<DenreeAuMarche>[])
      for (let g = 0; g < 50; g++) for (const p of etalDuMois({ ville: ville(g, 30_000), lieu: "m", jour: 1, marche: marcheOu(fer) })) expect(p.objet.made.material).not.toBe("iron");
  });

  it("ce qui est enchanté est reconnu : qui le vend sait ce qu'il vend", () => {
    for (let g = 0; g < 50; g++) for (const { objet } of etalDuMois({ ville: magique(g, 30_000), lieu: "m", jour: 1 })) expect((objet.made.props ?? []).every((p) => p.known)).toBe(true);
  });
});

it("le métier d'un atelier se lit sur son enseigne, sinon il se tire", () => {
  expect(metierDeLAtelier("Atelier de l'Enclume", 1)).toBe("forge");
  expect(metierDeLAtelier("Atelier de la Navette", 1)).toBe("etoffe");
  expect(metierDeLAtelier("Tannerie des Oies", 1)).toBe("cuir");
  expect(metierDeLAtelier("Moulin du Gué", 1)).toBeNull();
  expect(metierDeLAtelier("Atelier de Marn", 7)).toBe(metierDeLAtelier("Atelier de Marn", 7));
  expect(BASES.size).toBeGreaterThan(30);
});
