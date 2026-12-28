import { describe, expect, it } from "vitest";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { initialRegime, regimeAt } from "./regime";
import { delaiDeRumeur, distanceEnSauts, rattraperLaVille, rumeursDue, tranchesARattraper, voyageJusqua } from "./cityWeeks";

const capitale: SettlementBlockData = { __v: 1, seed: 77, population: 60_000, zone: "capitale", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [] };

describe("les semaines à rattraper (V3.2-35)", () => {
  it("revenir après trois semaines tire trois semaines", () => {
    expect(tranchesARattraper(10, 13)).toEqual([
      { week: 11, span: 1 },
      { week: 12, span: 1 },
      { week: 13, span: 1 },
    ]);
  });

  it("rien quand la semaine est déjà rattrapée : une seule fois", () => {
    expect(tranchesARattraper(13, 13)).toEqual([]);
    expect(tranchesARattraper(14, 13)).toEqual([]);
  });

  it("au-delà d'un an, par mois ; la dernière année reste à la semaine", () => {
    const t = tranchesARattraper(0, 200);
    const semaines = t.filter((x) => x.span === 1);
    expect(semaines).toHaveLength(52);
    expect(semaines[0]!.week).toBe(149);
    expect(t.filter((x) => x.span === 4).length).toBe(Math.ceil((200 - 52) / 4));
    // Chaque semaine est couverte exactement une fois.
    expect(t.reduce((n, x) => n + x.span, 0)).toBe(200);
  });

  it("une première visite tire les huit dernières semaines", () => {
    expect(tranchesARattraper(null, 30).map((t) => t.week)).toEqual([23, 24, 25, 26, 27, 28, 29, 30]);
  });
});

describe("le rattrapage d'une ville", () => {
  const ville = { seed: 77, population: 60_000, zone: "capitale" as const };

  it("rejouer la même arrivée donne le même résultat", () => {
    const a = rattraperLaVille({ city: ville, settlement: capitale, regime: null, lastWeek: 0, toWeek: 120 });
    const b = rattraperLaVille({ city: ville, settlement: capitale, regime: null, lastWeek: 0, toWeek: 120 });
    expect(a).toEqual(b);
  });

  it("les événements de la semaine déplacent le régime", () => {
    const out = rattraperLaVille({ city: ville, settlement: capitale, regime: null, lastWeek: 0, toWeek: 520 });
    const avecEffets = out.events.filter((e) => ["emeute", "foire", "disette", "incendie", "epidemie", "complot_decouvert", "greve"].includes(e.key));
    expect(avecEffets.length).toBeGreaterThan(0);
    expect(out.regime).not.toBeNull();
    expect(out.regime!.asOfWeek).not.toBeNull();
    expect(regimeAt(out.regime!, out.regime!.asOfWeek!)).not.toEqual(regimeAt(initialRegime(capitale), out.regime!.asOfWeek!));
  });

  it("un an de rattrapage se fait en moins d'une seconde (dix ans aussi)", () => {
    const debut = performance.now();
    rattraperLaVille({ city: ville, settlement: capitale, regime: null, lastWeek: 0, toWeek: 520 });
    expect(performance.now() - debut).toBeLessThan(1000);
  });
});

describe("les nouvelles qui voyagent", () => {
  const edges = [
    { source_entity_id: "port", target_entity_id: "cote" },
    { source_entity_id: "village", target_entity_id: "cote" },
    { source_entity_id: "cote", target_entity_id: "royaume" },
    { source_entity_id: "capitale", target_entity_id: "royaume" },
    { source_entity_id: "taverne", target_entity_id: "port" },
  ];

  it("la distance se compte dans l'arbre des lieux", () => {
    expect(distanceEnSauts("port", "village", edges)).toBe(2);
    expect(distanceEnSauts("port", "capitale", edges)).toBe(3);
    expect(distanceEnSauts("port", "ailleurs", edges)).toBeNull();
  });

  it("plus c'est loin, plus la rumeur met de temps", () => {
    expect(delaiDeRumeur(2)).toBeLessThan(delaiDeRumeur(4));
    expect(delaiDeRumeur(null)).toBeGreaterThanOrEqual(delaiDeRumeur(6));
  });

  it("une émeute dans la capitale arrive comme rumeur, après son délai, une seule fois", () => {
    const sources = [{ cityId: "capitale", name: "Valombre", settlement: capitale, regime: null }];
    let trouvee: { week: number; phrase: string } | null = null;
    for (let w = 1; w < 2000 && !trouvee; w++) {
      const r = rumeursDue({ sources, hereId: "port", edges, fromWeek: w - 1, toWeek: w });
      if (r.length > 0) trouvee = { week: w, phrase: r[0]!.phrase };
    }
    expect(trouvee).not.toBeNull();
    expect(trouvee!.phrase).toContain("Valombre");
    // La même semaine, déjà passée au crible, ne redonne rien.
    expect(rumeursDue({ sources, hereId: "port", edges, fromWeek: trouvee!.week, toWeek: trouvee!.week })).toEqual([]);
  });

  describe("V4-46 : par les routes de la carte", () => {
    const sources = [
      { cityId: "capitale", name: "Valombre", settlement: capitale, regime: null },
      { cityId: "village", name: "Brume", settlement: { ...capitale, seed: 5 }, regime: null },
    ];
    const jusquA = (heures: Record<string, number | null>, annoncees?: ReadonlySet<string>) =>
      Array.from({ length: 1_500 }, (_, i) => rumeursDue({ sources, hereId: "port", edges, fromWeek: i, toWeek: i + 1, delais: { cityId: "port", week: 0, heures }, ...(annoncees ? { annoncees } : {}) })).flat();

    it("aucune nouvelle n'est connue avant son délai de route ; d'une ville que rien ne relie, aucune", () => {
      const heures = 24 * 20;
      const r = jusquA({ capitale: heures, village: null });
      expect(r.length).toBeGreaterThan(5);
      expect(r.every((x) => x.cityId === "capitale")).toBe(true);
      const datees = r.filter((x) => x.day !== undefined);
      expect(datees.length).toBeGreaterThan(5);
      for (const x of datees) expect((x.week + 1) * 7 * 24 - x.day! * 24).toBeGreaterThanOrEqual(heures);
    });

    it("une nouvelle déformée est corrigée ensuite, une seule fois ; une nouvelle fidèle ne l'est pas", () => {
      const r = jusquA({ capitale: 24 * 12, village: 24 * 12 });
      const rang = new Map(r.map((x, i) => [x.id, i]));
      expect(rang.size).toBe(r.length);
      const corrections = r.filter((x) => x.id.startsWith("correction-"));
      expect(corrections.length).toBeGreaterThan(3);
      for (const c of corrections) {
        const premiere = r[rang.get(c.id.replace("correction-", "rumeur-"))!]!;
        expect(premiere.week).toBeLessThan(c.week);
        expect(premiere.key).toBeUndefined();
      }
      const fideles = r.filter((x) => x.id.startsWith("rumeur-") && x.key);
      expect(fideles.length).toBeGreaterThan(corrections.length);
      for (const f of fideles) expect(rang.has(f.id.replace("rumeur-", "correction-"))).toBe(false);
    });

    it("ce que le personnage avait annoncé est confirmé, jamais contredit", () => {
      const avant = jusquA({ capitale: 24 * 12, village: null });
      const id = avant.find((x) => x.id.startsWith("correction-"))!.id.replace("correction-", "");
      const apres = jusquA({ capitale: 24 * 12, village: null }, new Set([id])).filter((x) => x.id.endsWith(id));
      expect(apres).toHaveLength(1);
      expect(apres[0]!.phrase).toContain("confirment");
    });
  });

  it("une foire ne voyage pas jusqu'à l'autre bout du royaume, une émeute si", () => {
    expect(voyageJusqua("foire", 2)).toBe(true);
    expect(voyageJusqua("foire", 4)).toBe(false);
    expect(voyageJusqua("emeute", 4)).toBe(true);
    expect(voyageJusqua("mariage_notable", 1)).toBe(false);
  });
});
