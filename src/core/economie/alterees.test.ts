import { describe, expect, it } from "vitest";
import { LOTS_FR, portionAltereeFr, rumeurDOrigineFr } from "@/src/i18n/denreesFr";
import { empreinteMagique } from "../nature/empreinte";
import { REGLES_DES_PLANTES } from "../nature/reglesDesPlantes";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import type { PriceListOffer } from "../schemas/blocks/priceList";
import { grandMonde } from "../worldgen/history/grandMondeEssai";
import { indexDuJournal } from "../worldgen/history/sim/journal";
import { runSimulation } from "../worldgen/history/sim/pas";
import { sitesWithinKm } from "../worldgen/reveal";
import type { AbstractWorld } from "../worldgen/world";
import { denreesAlterees } from "./alterees";
import { DENREES_ALTEREES, altereesALaCarte, denreeAlteree, ouvrirUnLot, valeurDeLaPortionCp } from "./denreesAlterees";
import type { NiveauDAbondance } from "./familles";
import { coursDe, coursDeLaVille, denreeEnGros, rumeurDePrix } from "./negoce";
import { commerceDuMonde } from "./prix";

const MONDE = grandMonde();
const GRAINES = Array.from({ length: 20 }, (_, k) => k + 1);
const AVEC: AbstractWorld = GRAINES.map((seed) => ({ ...MONDE, seed })).find((w) => denreesAlterees(w).length > 0)!;
const [PRODUCTRICE] = denreesAlterees(AVEC);
const COMMERCE = commerceDuMonde(AVEC, undefined);

describe("V4-103 — où un monde produit ses denrées altérées", () => {
  it("sur vingt graines : au plus quelques villes par monde, toutes en terre fortement marquée, toujours les mêmes", () => {
    const parMonde = GRAINES.map((seed) => {
      const w = { ...MONDE, seed };
      const l = denreesAlterees(w);
      for (const { siteId, cle } of l) {
        expect(empreinteMagique(w, [], siteId, w.presentYear).niveau).toBe("strong");
        expect(denreeAlteree(cle)).not.toBeNull();
      }
      expect(new Set(l.map((x) => x.siteId)).size).toBe(l.length);
      expect(denreesAlterees(w)).toEqual(l);
      return l.length;
    });
    expect(Math.max(...parMonde)).toBeLessThanOrEqual(6);
    expect(parMonde.filter((n) => n > 0).length).toBeGreaterThanOrEqual(10);
  });

  it("abondante chez elle, jamais mieux ailleurs, introuvable au loin et tue sur les cours", () => {
    const denree = denreeEnGros(PRODUCTRICE.cle)!;
    expect(coursDe(COMMERCE, PRODUCTRICE.siteId, denree)!.niveau).toMatch(/abondant$/);
    const pres = new Set(sitesWithinKm(AVEC, PRODUCTRICE.siteId, 600).map((x) => x.siteId));
    const loin = AVEC.sites.filter((s) => !pres.has(s.id) && !denreesAlterees(AVEC).some((a) => a.siteId === s.id));
    expect(loin.length).toBeGreaterThan(0);
    for (const s of loin) {
      expect(["rare", "penurie"]).toContain(coursDe(COMMERCE, s.id, denree)!.niveau);
      if (coursDe(COMMERCE, s.id, denree)!.niveau === "penurie") expect(coursDeLaVille(COMMERCE, s.id).some((c) => c.denree.cle === denree.cle)).toBe(false);
    }
  });

  it("un monde qui n'en produit pas n'en cote aucune", () => {
    const produites = new Set(denreesAlterees(AVEC).map((a) => a.cle));
    const absente = DENREES_ALTEREES.find((d) => !produites.has(d.cle))!;
    expect(coursDe(COMMERCE, PRODUCTRICE.siteId, denreeEnGros(absente.cle)!)).toBeNull();
  });

  it("une guerre née de la denrée porte sa cause au journal : la ville, qui en produit", () => {
    const trouvees = GRAINES.slice(0, 8).flatMap((seed) => {
      const w = { ...MONDE, seed };
      const villes = new Set(denreesAlterees(w).map((a) => a.siteId));
      const { journal } = runSimulation(w, { years: 400 });
      const index = indexDuJournal(journal);
      return journal.flatMap((e) => {
        if (e.cause && "because" in e.cause) for (const id of e.cause.because) expect(index.has(id), id).toBe(true);
        if (e.kind !== "war" || e.cause?.kind !== "convoitise") return [];
        expect(villes.has(e.cause.siteId)).toBe(true);
        return [e];
      });
    });
    expect(trouvees.length).toBeGreaterThan(0);
  });

  it("la rumeur dit d'où elle vient, à portée des nouvelles", () => {
    const voisine = sitesWithinKm(AVEC, PRODUCTRICE.siteId, 200).find((x) => x.siteId !== PRODUCTRICE.siteId)!.siteId;
    const dites = Array.from({ length: 40 }, (_, k) => rumeurDePrix({ world: AVEC, commerce: COMMERCE, siteId: voisine, jour: 1_000 + 20 * k, graine: 7 })).filter((r) => r?.origine);
    expect(dites.length).toBeGreaterThan(0);
    expect(dites.length).toBeLessThan(40);
    const produites = denreesAlterees(AVEC).map((a) => `${a.siteId}:${a.cle}`);
    for (const r of dites) expect(produites).toContain(`${r!.siteId}:${r!.denree}`);
  });
});

describe("V4-103 — le catalogue, le sac et la carte", () => {
  const SAC: InventoryBlockData = { __v: 1, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, items: [{ id: "lot", label: "Caisse", qty: 2, trade_good: "vin_frostbloom" }] };

  it("chaque denrée a son nom ; ce qui se consomme a un effet, ce qui ne s'ouvre pas sert à un ouvrage", () => {
    expect(new Set(DENREES_ALTEREES.map((d) => d.cle)).size).toBe(DENREES_ALTEREES.length);
    for (const d of DENREES_ALTEREES) {
      expect(LOTS_FR[d.cle]!.un).not.toMatch(/undefined/);
      const regle = REGLES_DES_PLANTES[d.propriete];
      if (d.portions) expect(regle).not.toEqual({});
      else expect(regle.ouvrage).toBeDefined();
    }
    expect(LOTS_FR.vin_frostbloom!.un).toBe("Caisse de vin de givre");
    expect(LOTS_FR.herbes_better_medicinal!.un).toBe("Botte d'herbes vives");
    expect(portionAltereeFr("ble_frostbloom")).toBe("Pain de givre");
    expect(rumeurDOrigineFr({ ville: "Hornver", cle: "vin_frostbloom", ilYA: 3 })).toBe("On dit au marché que le vin de givre, une denrée changée par la magie de la terre, vient de Hornver (la nouvelle a 3 jours).");
  });

  it("ouvrir un lot rend ses portions, et les ajoute à celles du sac ; la valeur ne change pas", () => {
    const un = ouvrirUnLot(SAC, "lot", { label: "Vin de givre", id: "p1", poidsLb: 0.5 })!;
    expect(un.items.map((i) => [i.id, i.qty])).toEqual([["lot", 1], ["p1", 10]]);
    const deux = ouvrirUnLot(un, "lot", { label: "Vin de givre", id: "p2", poidsLb: 0.5 })!;
    expect(deux.items.map((i) => [i.id, i.qty])).toEqual([["p1", 20]]);
    expect(valeurDeLaPortionCp(denreeAlteree("vin_frostbloom")!) * 10).toBe(20_000);
    expect(ouvrirUnLot({ ...SAC, items: [{ id: "sel", label: "Sel", qty: 1, trade_good: "sel" }] }, "sel", { label: "x", id: "y", poidsLb: 1 })).toBeNull();
  });

  it("à la carte où elle abonde, jamais où elle est rare, ni sans la rubrique", () => {
    const offres = [{ id: "biere", label: "Bière", group: "drinks", price: { amount: 4, coin: "cp" } }] as PriceListOffer[];
    const carte = (niveau: NiveauDAbondance, o = offres) => altereesALaCarte({ offres: o, lieu: "l", semaine: 3, cote: (cle) => (cle === "vin_frostbloom" || cle === "ble_frostbloom" ? { niveau, facteur: 1 } : null), label: portionAltereeFr });
    expect(carte("abondant")).toEqual([{ id: "alteree-vin-frostbloom", label: "Vin de givre", group: "drinks", price: { amount: 25, coin: "gp" }, local: true, wild: { family: "fruits", species: "vin_frostbloom", edible: true, altered: "frostbloom" } }]);
    expect(carte("rare")).toEqual([]);
    expect(carte("abondant", [])).toEqual([]);
  });
});
