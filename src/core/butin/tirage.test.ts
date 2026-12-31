import { describe, expect, it } from "vitest";
import { tableDesAssembles } from "../generators/contenu/butin";
import { npcGear } from "../rules/npcGear";
import { RANGS, type Rang } from "../rules/rangs";
import { zInventoryBlockData } from "../schemas/blocks/inventory";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { BASES } from "./bases";
import { TRAITS_DE_FACTURE } from "./tables";
import { faitsDeLaVille, provenanceDe, type Provenance } from "./provenance";
import { poidsDeMagie } from "./rarete";
import { zObjetFait } from "./recette";
import { refusDeLaRecette } from "./refus";
import { valeurDeGemme } from "./objetAssemble";
import { assemblerLeSac, assemblerLeTresor, recompenseEnObjet } from "./sources";
import { tirerSousLaValeur, tirerUnObjet, type SourceDeButin } from "./tirage";

const ville = (p: Partial<SettlementBlockData> = {}) => zSettlementBlockData.parse({ __v: 1, seed: 1, population: 5_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", ...p });
const provenance = (p: Partial<Provenance> = {}): Provenance => ({ ...provenanceDe(faitsDeLaVille(ville())), ...p });
const magique = provenance({ enchantes: 1000, niveauEnchanteur: 14, niveau: 12 });
const source = (s: Partial<SourceDeButin> = {}): SourceDeButin => ({ bases: ["longsword"], provenance: provenance(), ...s });
const tires = (s: SourceDeButin, n = 1000) => Array.from({ length: n }, (_, i) => tirerUnObjet(s, i * 7919 + 13)!);
const moyenne = (l: readonly number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const mediane = (l: readonly number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)]!;

describe("tirer un objet (V4-404)", () => {
  it("même source, même graine : même objet", () => {
    for (const s of [source(), source({ provenance: magique })]) for (const g of [1, 2, 99]) expect(tirerUnObjet(s, g)).toEqual(tirerUnObjet(s, g));
  });

  it("tout objet tiré est une recette permise, qui se range en base", () => {
    for (const cle of BASES.keys()) {
      for (const o of tires(source({ bases: [cle], provenance: magique }), 12)) {
        expect(zObjetFait.safeParse(o.made).success).toBe(true);
        expect(refusDeLaRecette(o.made, { base: cle, arme: o.base.arme, armure: o.base.armure })).toBeNull();
        expect(o.valeurCp).toBeGreaterThan(0);
        const poids = (o.made.traits ?? []).filter((t) => TRAITS_DE_FACTURE.find((x) => x.key === t)!.weight_mult !== undefined);
        expect(poids.length).toBeLessThan(2);
      }
    }
  });

  it("qui enchante mieux fait des objets plus lourds de magie ; une ville sans magie n'en fait aucun", () => {
    const magie = (niveauEnchanteur: number) => moyenne(tires(source({ provenance: { ...magique, niveauEnchanteur } }), 300).map((o) => poidsDeMagie(o.made)));
    expect(magie(18)).toBeGreaterThan(magie(8));
    expect(magie(8)).toBeGreaterThan(magie(3));
    expect(tires(source({ provenance: provenance({ enchantes: 0 }), niveau: 15, fortune: 3 }), 300).every((o) => !o.made.props && !o.made.flaws)).toBe(true);
  });

  it("un objet enchanté sur sept environ a un défaut ; un objet rare porte un nom", () => {
    const l = tires(source({ provenance: magique }), 700);
    const avecDefaut = l.filter((o) => o.made.flaws).length;
    expect(avecDefaut).toBeGreaterThan(60);
    expect(avecDefaut).toBeLessThan(150);
    expect(l.filter((o) => poidsDeMagie(o.made) >= 6).every((o) => o.made.name)).toBe(true);
  });

  it("l'origine n'est gardée que sur un objet magique, et une base inconnue ne se tire pas", () => {
    expect(tirerUnObjet(source({ origine: "town:7@800", provenance: magique }), 5)!.made.origin).toBe("town:7@800");
    expect(tirerUnObjet(source({ origine: "town:7@800", provenance: provenance({ enchantes: 0 }) }), 5)!.made.origin).toBeUndefined();
    expect(tirerUnObjet(source({ bases: ["torch"] }), 5)).toBeNull();
  });

  it("sous une somme, l'objet ne la dépasse jamais", () => {
    for (let g = 0; g < 200; g++) expect(tirerSousLaValeur(source({ bases: ["longsword", "dagger"] }), 3000, g)?.valeurCp ?? 0).toBeLessThanOrEqual(3000);
    expect(tirerSousLaValeur(source(), 10, 1)).toBeNull();
  });
});

describe("ce que portent les gens", () => {
  const armesDe = (niveau: number, fortune: number) => tires(source({ niveau, fortune })).map((o) => o.valeurCp);

  it("sur mille personnes, la valeur de l'arme suit la fortune et le niveau", () => {
    expect(mediane(armesDe(1, 3))).toBeGreaterThan(mediane(armesDe(1, -2)));
    expect(moyenne(armesDe(1, 1))).toBeGreaterThan(moyenne(armesDe(1, -1)));
    expect(mediane(armesDe(12, 0))).toBeGreaterThan(mediane(armesDe(1, 0)));
    expect(moyenne(armesDe(18, 0))).toBeGreaterThan(moyenne(armesDe(9, 0)));
  });

  it("le sac garde ses lignes ; seules l'arme, l'armure et le bouclier sont assemblés, et la magie reste à reconnaître", () => {
    const sac = npcGear({ archetype: "garde", seed: 11, wealth: "correcte" });
    const fait = assemblerLeSac(sac, { provenance: magique, archetype: "garde", graine: 11 });
    expect(zInventoryBlockData.safeParse(fait).success).toBe(true);
    expect(fait.items.map((i) => i.id)).toEqual(sac.items.map((i) => i.id));
    for (const i of fait.items) {
      expect(i.made !== undefined).toBe("ref" in i && i.ref.kind === "rule" && BASES.has(i.ref.key));
      if (i.made?.props) expect(i.identified).toBe(false);
    }
    expect(assemblerLeSac(sac, { provenance: magique, archetype: "garde", graine: 11 })).toEqual(fait);
    // Un objet déjà tiré ne change plus, quel que soit le réglage ou la ville.
    expect(assemblerLeSac(fait, { provenance: provenance(), archetype: "noble", graine: 3 })).toEqual(fait);
  });
});

describe("le chaton d'un objet tiré", () => {
  it("porte parfois une pierre, sans magie, à la mesure de l'artisan", () => {
    const faits = Array.from({ length: 1500 }, (_, g) => tirerUnObjet({ bases: ["longsword", "amulet"], provenance: magique, niveau: 12 }, g)!.made).filter((m) => m.traits?.includes("socketed"));
    const serties = faits.filter((m) => m.gem);
    expect(serties.length).toBeGreaterThan(0);
    expect(serties.length).toBeLessThan(faits.length / 2);
    for (const m of serties) { expect(m.gem!.prop).toBeUndefined(); expect(["cut", "fine", "perfect"]).toContain(m.gem!.cut); }
  });
});

describe("les trésors et les récompenses", () => {
  it("un trésor assemblé vaut exactement ce que l'histoire a laissé", () => {
    for (const source of ["garrison_pay", "tomb_goods", "power_hoard", "temple_treasure", "unpaid_wages"] as const) {
      const t = { id: `n1-${source}`, source, rang: 3, valeurCp: 123_457 };
      const { objets, gemmes, pieces } = assemblerLeTresor(t, { provenance: magique, graine: 4 });
      if (source === "tomb_goods" || source === "power_hoard") expect(gemmes.length).toBeGreaterThan(0);
      expect(objets.length).toBeGreaterThan(0);
      expect(objets.reduce((s, o) => s + o.valeurCp, 0) + gemmes.reduce((s, g) => s + valeurDeGemme(g), 0) + pieces.gp * 100 + pieces.sp * 10 + pieces.cp).toBe(123_457);
    }
  });

  it("une affiche de rang C donne en moyenne un objet de plus grande valeur qu'une affiche de rang E, sans dépasser la prime", () => {
    const valeurs = (rang: Rang) =>
      Array.from({ length: 200 }, (_, g) => {
        const primePo = RANGS[rang]!.primePo;
        const r = recompenseEnObjet({ rang, primePo, provenance: provenance(), graine: g });
        if (r) {
          expect(r.restePo).toBeGreaterThanOrEqual(primePo / 2 - 1);
          expect(r.restePo * 100 + r.objet.valeurCp).toBeLessThanOrEqual(primePo * 100);
          expect([...(r.objet.made.props ?? []), ...(r.objet.made.flaws ?? [])].every((x) => x.known)).toBe(true);
        }
        return r?.objet.valeurCp ?? 0;
      });
    expect(moyenne(valeurs(2))).toBeGreaterThan(3 * moyenne(valeurs(0)));
    expect(recompenseEnObjet({ rang: 0, primePo: 0, provenance: provenance(), graine: 1 })).toBeNull();
  });
});

describe("l'outil « Butin » du MJ", () => {
  it("propose des objets assemblés à chaque rareté, neufs à chaque graine", () => {
    const t = tableDesAssembles(3);
    for (const tier of ["commun", "peu-commun", "rare", "tres-rare", "legendaire"]) expect(t.entries.filter((e) => e.tier === tier).length, tier).toBe(3);
    expect(tableDesAssembles(3)).toEqual(t);
    expect(tableDesAssembles(4)).not.toEqual(t);
    expect(t.entries.every((e) => / : ./.test(e.text) && !/[${}]|undefined/.test(e.text))).toBe(true);
  });
});
