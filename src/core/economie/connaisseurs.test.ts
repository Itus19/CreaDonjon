import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import {
  bourseDuJour, chercheUnConnaisseur, connaisseursDuMonde, ddDeLEstimation, dejaEstime, demandeUneEstimation, depenser, estCessible, estimationDe, goutsDeLObjet, interetPour,
  miseDUnMarchand, moisDuJour, offreDuConnaisseur, passeUneCommande, passerCommande, porteOuverte, prixDUnePiece, retourneChez, vendCeMois,
} from "./connaisseurs";
import type { PieceRare } from "./memoire";

const PO = 100;
const epee = { rarete: "Rare", categorie: "Weapon", consommable: false };
const cape: PieceRare = { cle: "cloak-of-protection", nom: "Cape de protection", rarete: "Uncommon", categorie: "Wondrous Items", consommable: false };

describe("l'estimation des règles (V4-102)", () => {
  it("suit la rareté ; une potion vaut la moitié, l'arme sous la magie s'ajoute", () => {
    expect(estimationDe(epee)).toBe(4_000 * PO);
    expect(estimationDe({ rarete: "Uncommon", categorie: "Potion", consommable: true })).toBe(200 * PO);
    // L'exemple du SRD : une armure de plaque +1 vaut 5 500 po.
    expect(estimationDe({ rarete: "Rare", categorie: "Armor", consommable: false, prixDeBaseCp: 1_500 * PO })).toBe(5_500 * PO);
  });

  it("un parchemin vaut le double de ce qu'il coûte à écrire ; un artefact n'a pas de prix ; sans rareté lisible, on n'invente rien", () => {
    expect(estimationDe({ rarete: "Varies", categorie: "Scroll", consommable: true, niveauDuSort: 3 })).toBe(300 * PO);
    expect(estimationDe({ rarete: "Artifact", categorie: "Wondrous Items", consommable: false })).toBe("inestimable");
    expect(estimationDe({ rarete: "Rarity varies", categorie: "Ring", consommable: false })).toBeNull();
    expect(estimationDe({ rarete: null, categorie: null, consommable: false })).toBeNull();
  });

  it("le DD monte avec la rareté, et l'on n'essaie qu'une fois", () => {
    const dds = ["Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Artifact"].map((rarete) => ddDeLEstimation({ rarete })!);
    expect(dds).toEqual([...dds].sort((a, b) => a - b));
    expect(new Set(dds).size).toBe(6);
    expect(dejaEstime([{ objet: "a", sait: false }], "a")).toBe("ignore");
    expect(dejaEstime([{ objet: "a", sait: true }], "a")).toBe("sait");
    expect(dejaEstime(undefined, "a")).toBeNull();
  });
});

describe("les connaisseurs du monde", () => {
  it("quelques personnes, toujours les mêmes, dans les villes grandes", () => {
    const gens = connaisseursDuMonde(MONDE_ESSAI.sites, 42);
    expect(gens).toEqual(connaisseursDuMonde(MONDE_ESSAI.sites, 42));
    expect(gens.length).toBeGreaterThanOrEqual(2);
    for (const c of gens) expect(["v-hornver", "v-berton", "v-ostral"]).toContain(c.siteId);
    expect(new Set(gens.map((c) => c.cle)).size).toBe(gens.length);
  });

  it("une autre partie, d'autres personnes ; les années qui passent ne les déplacent pas", () => {
    expect(connaisseursDuMonde(MONDE_ESSAI.sites, 43)).not.toEqual(connaisseursDuMonde(MONDE_ESSAI.sites, 42));
    const apres = MONDE_ESSAI.sites.map((s) => ({ ...s, mapPopulation: s.settlement.population, settlement: { ...s.settlement, population: Math.round(s.settlement.population / 3) } }));
    expect(connaisseursDuMonde(apres, 42)).toEqual(connaisseursDuMonde(MONDE_ESSAI.sites, 42));
  });

  it("jamais plus de huit ni plus de trois par ville ; un monde de villages en garde deux, un village seul aucun", () => {
    const ville = (id: string, population: number) => ({ id, settlement: { population, wealth: "reputee" as const } });
    const grand = connaisseursDuMonde(Array.from({ length: 200 }, (_, i) => ville(`v${i}`, 6_000 + i * 100)), 1);
    expect(grand).toHaveLength(8);
    const parVille = Map.groupBy(grand, (c) => c.siteId);
    expect(Math.max(...[...parVille.values()].map((g) => g.length))).toBeLessThanOrEqual(3);
    expect(connaisseursDuMonde([ville("a", 900), ville("b", 500), ville("c", 100)], 1)).toHaveLength(2);
    expect(connaisseursDuMonde([ville("a", 900)], 1)).toEqual([]);
    expect(connaisseursDuMonde([], 1)).toEqual([]);
  });
});

describe("vendre", () => {
  const riche = 100_000 * PO;
  const offre = (p: Partial<Parameters<typeof offreDuConnaisseur>[0]> = {}) => offreDuConnaisseur({ estimation: 4_000 * PO, gouts: ["arms"], gout: "arms", bourseCp: riche, rivaux: [], ...p });

  it("près de l'estimation chez un connaisseur, une fraction chez un marchand ordinaire", () => {
    const chezLui = offre();
    expect(chezLui).toEqual({ offreCp: 3_600 * PO, raison: "gout" });
    for (let graine = 0; graine < 60; graine++) {
      const mise = miseDUnMarchand({ estimation: 4_000 * PO, aUneBase: false, graine, objet: "o", lieu: "l" })!;
      expect(mise).toBeGreaterThanOrEqual(200 * PO);
      expect(mise).toBeLessThanOrEqual(600 * PO);
    }
  });

  it("un marchand ne voit parfois qu'une épée, et sa part ne trahit pas l'estimation", () => {
    const mises = Array.from({ length: 60 }, (_, graine) => miseDUnMarchand({ estimation: 4_000 * PO, aUneBase: true, graine, objet: "o", lieu: "l" }));
    expect(mises.filter((m) => m === null).length).toBeGreaterThan(10);
    expect(new Set(mises).size).toBeGreaterThan(20);
  });

  it("deux connaisseurs au goût voisin font monter l'offre ; un goût étranger ne dispute rien", () => {
    const seul = offre() as { offreCp: number };
    const dispute = offre({ rivaux: ["relics"] });
    expect(dispute).toEqual({ offreCp: 4_000 * PO, raison: "rivalite" });
    expect((dispute as { offreCp: number }).offreCp).toBeGreaterThan(seul.offreCp);
    expect(offre({ rivaux: ["fossils"] })).toEqual(offre());
    expect(offre({ rivaux: ["arms", "arms", "arms", "arms"] })).toEqual(offre({ rivaux: ["arms", "arms"] }));
  });

  it("sous un interdit sur la magie, personne n'achète au grand jour", () => {
    expect(offre({ magieInterdite: true })).toEqual({ refus: "interdit" });
    expect(offre({ magieInterdite: true, rivaux: ["arms"], estimation: "inestimable" })).toEqual({ refus: "interdit" });
  });

  it("sa bourse le borne, se vide et se refait en un mois", () => {
    expect(offre({ bourseCp: 1_000 * PO })).toEqual({ offreCp: 1_000 * PO, raison: "bourse" });
    expect(offre({ estimation: "inestimable", bourseCp: 1_000 * PO })).toEqual({ offreCp: 1_000 * PO, raison: "bourse" });
    expect(offre({ bourseCp: 0 })).toEqual({ refus: "bourse_vide" });
    const c = depenser({ bourseCp: 900, depenseCp: 0, jour: 1 }, 900, 10);
    expect(bourseDuJour(c, 10)).toBe(0);
    expect(bourseDuJour(c, 20)).toBe(300);
    expect(bourseDuJour(c, 40)).toBe(900);
    expect(bourseDuJour(depenser(c, 300, 20), 20)).toBe(0);
    expect(bourseDuJour(depenser(c, -500, 10), 10)).toBe(500);
  });

  it("chaque goût a ses pièces : les armes, les curiosités ; une pièce légendaire est aussi une relique", () => {
    expect(goutsDeLObjet(epee)).toEqual(["arms"]);
    expect(goutsDeLObjet(cape)).toEqual(["curiosities"]);
    expect(goutsDeLObjet({ rarete: "Legendary", categorie: "Weapon" })).toEqual(["arms", "relics"]);
    expect(interetPour("fossils", ["arms"])).toBe("faible");
    expect(interetPour("fossils", ["curiosities"])).toBe("certain");
  });
});

describe("acheter et commander", () => {
  it("vend rarement, toujours au-dessus de ce qu'il en donnerait", () => {
    const mois = Array.from({ length: 300 }, (_, m) => vendCeMois(7, m)).filter(Boolean).length;
    expect(mois).toBeGreaterThan(60);
    expect(mois).toBeLessThan(150);
    expect(prixDUnePiece(cape, "reserve")).toBe(480 * PO);
    expect(prixDUnePiece(cape, "commande")).toBe(600 * PO);
    // Racheter pour revendre ne rapporte jamais, même avec les meilleurs marchandages des deux côtés.
    const meilleure = offreDuConnaisseur({ estimation: 4_000 * PO, gouts: ["arms"], gout: "arms", bourseCp: 1e9, rivaux: ["arms", "arms"], facteur: 1.1 }) as { offreCp: number };
    expect(meilleure.offreCp).toBeLessThan(prixDUnePiece({ ...cape, rarete: "Rare" }, "reserve", 0.9)!);
    expect([1, 30, 31].map(moisDuJour)).toEqual([0, 0, 1]);
  });

  it("cherche une pièce sur commande, avec un délai ; ni légendaire ni artefact", () => {
    const c = passerCommande({ piece: cape, graine: 3, jour: 10 })!;
    expect(c.pretLe).toBeGreaterThan(10);
    expect(c).toEqual(passerCommande({ piece: cape, graine: 3, jour: 10 }));
    const trouvees = Array.from({ length: 200 }, (_, graine) => passerCommande({ piece: cape, graine, jour: 1 })!.trouvee).filter(Boolean).length;
    expect(trouvees).toBeGreaterThan(130);
    expect(trouvees).toBeLessThan(190);
    expect(passerCommande({ piece: { ...cape, rarete: "Legendary" }, graine: 3, jour: 10 })).toBeNull();
    expect(estCessible({ rarete: "Artifact" })).toBe(false);
    expect(estCessible(cape)).toBe(true);
  });
});

describe("la porte et la phrase", () => {
  it("une ville qui méprise ou craint le personnage lui ferme la porte", () => {
    expect(porteOuverte(null)).toBe(true);
    expect(porteOuverte({ bande: "connu", humeur: "admire" })).toBe(true);
    expect(porteOuverte({ bande: "on_en_parle", humeur: "meprise" })).toBe(true);
    expect(porteOuverte({ bande: "connu", humeur: "meprise" })).toBe(false);
    expect(porteOuverte({ bande: "celebre", humeur: "craint" })).toBe(false);
  });

  it("reconnaît les demandes, sans prendre une phrase ordinaire pour elles", () => {
    for (const p of ["Je cherche un collectionneur", "Je demande où trouver une antiquaire", "Y a-t-il des connaisseurs ici ?", "Je cherche quelqu'un qui achète des objets magiques", "Qui achète des objets magiques par ici ?"]) expect(chercheUnConnaisseur(p), p).toBe(true);
    for (const p of ["Je cherche la sortie", "Je cherche une auberge", "Je vends mon épée", "Je connais bien la ville"]) expect(chercheUnConnaisseur(p), p).toBe(false);
    for (const p of ["J'estime la valeur de la cape", "Combien vaut cette baguette ?", "J'évalue l'anneau"]) expect(demandeUneEstimation(p), p).toBe(true);
    for (const p of ["Je mets la cape", "J'ai de l'estime pour toi"]) expect(demandeUneEstimation(p), p).toBe(false);
    expect(passeUneCommande("Je lui commande une cape de protection")).toBe(true);
    expect(passeUneCommande("Trouvez-moi une cape de protection")).toBe(true);
    expect(passeUneCommande("Je prends le commandement")).toBe(false);
    const connus = [{ nom: "Maëlis" }, { nom: "Orban" }];
    expect(retourneChez("Je retourne chez Maelis", connus)).toBe(connus[0]);
    expect(retourneChez("Je pense à Orban", connus)).toBeNull();
  });
});
