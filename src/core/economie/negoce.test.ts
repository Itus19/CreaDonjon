import { describe, expect, it } from "vitest";
import type { Biome } from "../worldgen/biomes";
import type { AbstractWorld, WorldSite } from "../worldgen/world";
import { LOTS_FR } from "@/src/i18n/denreesFr";
import { DENREES_ALTEREES } from "./denreesAlterees";
import { DENREES_NOMMEES } from "./familles";
import { commerceDuMonde } from "./prix";
import {
  DENREES_EN_GROS, FACTEURS_DE_MARCHANDAGE, REPRISE_D_UN_OBJET, REPRISE_EN_GROS, chargeDesBetes, coursDe, coursDeLaVille, demandeLesPrix, denreeEnGros,
  facteurDuJour, issueDuMarchandage, lassitudeParVente, marchandageDansLaPhrase, noterDesVentes, prixDeVente, rumeurDePrix, ventesEncoreSenties,
} from "./negoce";
import type { VentesRecentes } from "./memoire";
import { priceCp, prixMultiplie } from "../rules/priceList";
import { itineraire } from "../voyage/itineraire";
import { kmDuJour } from "../voyage/vitesse";

function ville(id: string, biome: Biome, extra: { alt?: number; cote?: boolean; pop?: number } = {}): WorldSite {
  return {
    id, name: id, stateId: "s-a", cultureId: null, notable: false,
    settlement: { __v: 1, seed: 1, population: extra.pop ?? 3_000, zone: "ville", wealth: "correcte", biome, climate: { coastal: extra.cote ?? false, elevation_m: extra.alt ?? 100 }, peoples: [], trades: [] },
  };
}

/** Des montagnes sans route vers les autres : les mines de sel tirées par le monde (une à trois) y tombent. */
const MINES = Array.from({ length: 12 }, (_, k) => `mine${k}`);
/** Écrit à la main : un port, et une ville de montagne à une douzaine de jours de route. */
const MONDE: AbstractWorld = {
  __v: 1, seed: 43, presentYear: 300, cultures: [],
  states: [{ id: "s-a", name: "s-a", cultureId: null, capitalSiteId: "port" }],
  sites: [ville("port", "grassland", { cote: true }), ville("etape1", "grassland"), ville("etape2", "temperate_deciduous_forest"), ville("mont", "temperate_deciduous_forest", { alt: 2_600 }), ville("ile", "tundra"), ...MINES.map((id) => ville(id, "taiga", { alt: 2_600 }))],
  links: [
    { a: "port", b: "etape1", distanceKm: 160, kind: "road" },
    { a: "etape1", b: "etape2", distanceKm: 160, kind: "road" },
    { a: "etape2", b: "mont", distanceKm: 160, kind: "road" },
  ],
  anchors: [],
};
const COMMERCE = commerceDuMonde(MONDE, undefined);
const SEL = denreeEnGros("sel")!;

describe("les denrées en gros", () => {
  it("ont des clés uniques, un nom français, un poids et une denrée nommée qui existe", () => {
    expect(new Set(DENREES_EN_GROS.map((d) => d.cle)).size).toBe(DENREES_EN_GROS.length);
    expect(Object.keys(LOTS_FR).sort()).toEqual([...DENREES_EN_GROS, ...DENREES_ALTEREES].map((d) => d.cle).sort());
    for (const d of DENREES_EN_GROS) {
      expect(d.poidsLb).toBeGreaterThan(0);
      if (d.nommee) expect(DENREES_NOMMEES.find((n) => n.cle === d.nommee)?.famille).toBe(d.famille);
    }
  });

  it("une ville inconnue n'a pas de cours", () => {
    expect(coursDeLaVille(COMMERCE, "nulle-part")).toEqual([]);
  });
});

describe("acheter ici, vendre là-bas", () => {
  it("acheter du sel sur la côte et le revendre loin en montagne laisse un gain, route payée", () => {
    const lots = 10;
    const achat = priceCp(coursDe(COMMERCE, "port", SEL)!.prix);
    const mont = coursDe(COMMERCE, "mont", SEL)!;
    expect(priceCp(mont.prix)).toBeGreaterThan(achat);
    const vente = prixDeVente({ valeurCp: priceCp(mont.prix), reprise: REPRISE_EN_GROS, dejaVendues: 0, pas: lassitudeParVente(3_000) }, lots);
    const route = itineraire(MONDE, "port", "mont", { rythme: "normal", moyen: "charrette", mer: false });
    if (!route.ok) throw new Error("pas de route");
    // Une ration par jour (5 pa) à l'aller, aux prix du SRD.
    const jours = Math.ceil(route.km / kmDuJour("normal", "charrette"));
    expect(vente - achat * lots - jours * 50).toBeGreaterThan(0);
  });

  it("racheter et revendre au même comptoir ne rapporte jamais rien, même au meilleur marchandage", () => {
    for (const s of MONDE.sites) {
      for (const c of coursDeLaVille(COMMERCE, s.id)) {
        const paye = priceCp(prixMultiplie(c.prix, FACTEURS_DE_MARCHANDAGE.achat.belle));
        const rendu = prixDeVente({ valeurCp: priceCp(c.prix), reprise: REPRISE_EN_GROS * FACTEURS_DE_MARCHANDAGE.vente.belle, dejaVendues: 0, pas: 0 }, 1);
        expect(rendu).toBeLessThanOrEqual(paye);
      }
    }
    expect(REPRISE_D_UN_OBJET).toBeLessThan(REPRISE_EN_GROS);
  });

  it("vendre dix fois la même denrée au même endroit fait baisser son prix de vente", () => {
    let ventes: VentesRecentes[] = [];
    const prix: number[] = [];
    for (let i = 0; i < 10; i++) {
      prix.push(prixDeVente({ valeurCp: 1_000, reprise: REPRISE_EN_GROS, dejaVendues: ventesEncoreSenties(ventes, "mont", "gros:sel", 5), pas: lassitudeParVente(3_000) }, 1));
      ventes = noterDesVentes(ventes, { lieu: "mont", cle: "gros:sel", jour: 5, qty: 1 });
    }
    expect(prix[0]).toBe(800);
    for (let i = 1; i < 10; i++) expect(prix[i]).toBeLessThan(prix[i - 1]);
    expect(prix[9]).toBe(656);
    // Dix d'un coup donnent la même somme que dix ventes à la suite.
    expect(prixDeVente({ valeurCp: 1_000, reprise: REPRISE_EN_GROS, dejaVendues: 0, pas: lassitudeParVente(3_000) }, 10)).toBe(prix.reduce((s, n) => s + n, 0));
    // Ailleurs, ou une autre denrée : rien n'a bougé. Dix jours plus tard, le marché a oublié.
    expect(ventesEncoreSenties(ventes, "port", "gros:sel", 5)).toBe(0);
    expect(ventesEncoreSenties(ventes, "mont", "gros:laine", 5)).toBe(0);
    expect(ventesEncoreSenties(ventes, "mont", "gros:sel", 9)).toBe(6);
    expect(ventesEncoreSenties(ventes, "mont", "gros:sel", 15)).toBe(0);
    expect(noterDesVentes(ventes, { lieu: "port", cle: "gros:laine", jour: 15, qty: 1 })).toHaveLength(1);
  });

  it("le prix ne tombe jamais sous la moitié, et un hameau se lasse plus vite qu'une grande ville", () => {
    expect(prixDeVente({ valeurCp: 1_000, reprise: 1, dejaVendues: 500, pas: 0.1 }, 1)).toBe(500);
    expect(lassitudeParVente(200)).toBeGreaterThan(lassitudeParVente(3_000));
    expect(lassitudeParVente(3_000)).toBeGreaterThan(lassitudeParVente(50_000));
  });
});

describe("marchander", () => {
  it("se lit dans la phrase, avec son sens et sa compétence", () => {
    expect(marchandageDansLaPhrase("Je marchande le prix du sel")).toEqual({ competence: "persuasion", sens: "achat" });
    expect(marchandageDansLaPhrase("Baisse ton prix, sinon tu le regretteras")).toEqual({ competence: "intimidation", sens: "achat" });
    expect(marchandageDansLaPhrase("Je marchande pour vendre mes sacs de sel")).toEqual({ competence: "persuasion", sens: "vente" });
    expect(marchandageDansLaPhrase("Je négocie le prix")).not.toBeNull();
    // V4-301 : ses propres prix, dans son commerce, ne se marchandent pas.
    expect(marchandageDansLaPhrase("Je baisse les prix de mon commerce.")).toBeNull();
    expect(marchandageDansLaPhrase("Baissez vos prix")).not.toBeNull();
    expect(marchandageDansLaPhrase("Je parle au marchand")).toBeNull();
    expect(marchandageDansLaPhrase("La marchande me sourit")).toBeNull();
    expect(marchandageDansLaPhrase("J'achète le sel")).toBeNull();
  });

  it("l'issue suit la marge du jet, et ne vaut que ce jour, ici, dans ce sens", () => {
    expect(issueDuMarchandage("achat", 6)).toEqual({ issue: "belle", facteur: 0.9 });
    expect(issueDuMarchandage("achat", 0)).toEqual({ issue: "reussite", facteur: 0.95 });
    expect(issueDuMarchandage("vente", -2)).toEqual({ issue: "tenu", facteur: 1 });
    expect(issueDuMarchandage("vente", -5)).toEqual({ issue: "vexe", facteur: 0.9 });
    const m = { lieu: "mont", jour: 5, sens: "achat", facteur: 0.9 } as const;
    expect(facteurDuJour(m, { lieu: "mont", jour: 5, sens: "achat" })).toBe(0.9);
    expect(facteurDuJour(m, { lieu: "mont", jour: 6, sens: "achat" })).toBe(1);
    expect(facteurDuJour(m, { lieu: "port", jour: 5, sens: "achat" })).toBe(1);
    expect(facteurDuJour(m, { lieu: "mont", jour: 5, sens: "vente" })).toBe(1);
    expect(facteurDuJour(undefined, { lieu: "mont", jour: 5, sens: "vente" })).toBe(1);
  });
});

describe("les rumeurs de prix", () => {
  const p = { world: MONDE, commerce: COMMERCE, siteId: "port", graine: 7 };

  it("nomment une ville et une denrée qui y manquait bien, à la date où la nouvelle est partie", () => {
    for (let jour = 1; jour < 200; jour += 3) {
      const r = rumeurDePrix({ ...p, jour });
      if (!r) throw new Error("aucune rumeur");
      expect(r.siteId).not.toBe("port");
      const la = coursDe(COMMERCE, r.siteId, denreeEnGros(r.denree)!)!;
      expect(["penurie", "rare"]).toContain(la.niveau);
      expect(r.niveau).toBe(la.niveau);
      expect(jour - r.jour).toBe(Math.max(1, Math.ceil(r.km / 38.6)));
    }
  });

  it("la même rumeur tourne trois jours, puis une autre peut la remplacer", () => {
    const a = rumeurDePrix({ ...p, jour: 30 })!;
    const b = rumeurDePrix({ ...p, jour: 32 })!;
    expect([b.siteId, b.denree]).toEqual([a.siteId, a.denree]);
    const vues = new Set(Array.from({ length: 30 }, (_, k) => rumeurDePrix({ ...p, jour: k * 3 })).map((r) => `${r!.siteId}:${r!.denree}`));
    expect(vues.size).toBeGreaterThan(1);
  });

  it("se tait plutôt que de parler d'un monde qui a changé depuis", () => {
    expect(rumeurDePrix({ ...p, jour: 100, depuisLeJour: 100 })).toBeNull();
    expect(rumeurDePrix({ ...p, jour: 100, depuisLeJour: 1 })).not.toBeNull();
  });

  it("une ville sans route ou inconnue n'entend rien", () => {
    expect(rumeurDePrix({ ...p, siteId: "ile", jour: 10 })).toBeNull();
    expect(rumeurDePrix({ ...p, siteId: "nulle-part", jour: 10 })).toBeNull();
  });

  it("se demandent dans la phrase", () => {
    expect(demandeLesPrix("Où manque le sel ?")).toBe(true);
    expect(demandeLesPrix("Je lui demande les nouvelles du commerce")).toBe(true);
    expect(demandeLesPrix("Combien vaut la laine ailleurs ?")).toBe(true);
    expect(demandeLesPrix("Je m'assieds au comptoir")).toBe(false);
  });
});

describe("porter la marchandise", () => {
  it("une mule porte 420 lb, une charrette attelée cinq fois plus, son poids ôté", () => {
    expect(chargeDesBetes([{ key: "mule", qty: 1 }])).toEqual({ capaciteLb: 420, vehiculesLb: 0 });
    expect(chargeDesBetes([{ key: "cart", qty: 1 }, { key: "mule", qty: 2 }])).toEqual({ capaciteLb: 420 * 5 - 200 + 420, vehiculesLb: 200 });
  });
  it("une charrette sans bête ne porte rien", () => {
    expect(chargeDesBetes([{ key: "cart", qty: 1 }, { key: "rope", qty: 1 }])).toEqual({ capaciteLb: 0, vehiculesLb: 0 });
  });
});
